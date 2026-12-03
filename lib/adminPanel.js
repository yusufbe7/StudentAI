'use strict';
// ============================================================
// ADMIN PANEL — himoyalangan API (/api/panel/*) + bot bilan umumiy amallar
//
// Kirish: botda /panel → bir martalik havola (10 daqiqa) → panel uni sessiya
// tokeniga almashtiradi (30 kun). Har bir so'rov: Authorization: Bearer <token>.
// Adminlar: ADMIN_ID va ixtiyoriy ADMIN_IDS="id1,id2" (env).
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const parser = require('./questionParser');
const { mergeImport, previewImport } = require('./importMerge');
const ai = require('./ai');

const DAY = 86400000;
const now = () => Date.now();
const rid = (n = 8) => crypto.randomBytes(n).toString('hex');
const monthKey = (ts) => new Date(ts + 5 * 3600 * 1000).toISOString().slice(0, 7);

module.exports = function createAdminPanel(d) {
    const {
        bot, Markup, ADMIN_ID, DATA_DIR, PATHS, escapeHTML: esc,
        getDb, saveDb, getConfig, saveConfig, getSettings, saveSettings, botSettings,
        getBlocked, saveBlocked, getVipUsers, setVipUsers, saveVip, getPaidMode, setPaidMode,
        getSubjects, getRequiredChannels, saveRequiredChannels, parseChannelInput,
        getWebUsers, saveWebUsers, getWebScores, saveWebScores,
        userTests, stats, readJSON, writeJSON, payments, onboarding, library, leaderboard, userbot, bank, aiQueue,
    } = d;

    const ADMIN_IDS = new Set([String(ADMIN_ID), ...String(process.env.ADMIN_IDS || '').split(',').map((s) => s.trim()).filter(Boolean)]);
    const isPanelAdmin = (id) => ADMIN_IDS.has(String(id));

    // ─── Kichik JSON omborlar ─────────────────────────────────
    const file = (name) => path.join(DATA_DIR, name);
    const store = (name, def) => ({ get: () => readJSON(file(name), def), set: (v) => writeJSON(file(name), v) });
    const paymentsDb = store('payments.json', []);
    const reportsDb = store('reports.json', []);
    const auditDb = store('audit_log.json', []);
    const broadcastsDb = store('broadcasts.json', []);
    const sessionsDb = store('admin_sessions.json', {});

    function audit(who, action, target, type = 'other') {
        const log = auditDb.get();
        log.unshift({ who, action, target: String(target ?? ''), type, at: now() });
        auditDb.set(log.slice(0, 1000));
    }
    const adminName = (id) => getDb().users[id]?.name || (String(id) === String(ADMIN_ID) ? 'Admin' : `Admin ${id}`);

    // ─── Foydalanuvchi yordamchilari ──────────────────────────
    const isVip = (id, u = getDb().users[id]) => {
        if (getVipUsers().some((v) => String(v) === String(id))) return true;
        return !!(u?.isVip && (!u.vipEnd || u.vipEnd > now()));
    };
    const isBlocked = (id) => getBlocked().some((b) => String(b) === String(id));
    const fmtDate = (ts) => new Date(ts).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const send = (id, text, extra = {}) => bot.telegram.sendMessage(id, text, { parse_mode: 'HTML', ...extra });

    async function giveVip(id, days = 30, { notify = true, text } = {}) {
        id = parseInt(id);
        const db = getDb();
        const start = now();
        const u = db.users[id];
        // Muddati tugamagan VIP bo'lsa — ustiga qo'shiladi
        const base = u?.isVip && u.vipEnd > start ? u.vipEnd : start;
        const end = base + days * DAY;
        if (u) { u.isVip = true; u.vipStart = u.vipStart && u.vipEnd > start ? u.vipStart : start; u.vipEnd = end; saveDb(db); }
        const list = getVipUsers();
        if (!list.includes(id)) { list.push(id); saveVip(); }
        const wu = getWebUsers();
        let wuChanged = false;
        for (const w of Object.values(wu)) if (w.tgId === String(id)) { w.isVip = true; w.vipStart = start; w.vipEnd = end; wuChanged = true; }
        if (wuChanged) saveWebUsers(wu);
        if (notify) await send(id, text || `🎉 <b>VIP a'zolik berildi!</b>\n\n📅 Boshlanish: <b>${fmtDate(start)}</b>\n⏳ Tugaydi: <b>${fmtDate(end)}</b>`).catch(() => {});
        return { vipEnd: end, name: u?.name || "Noma'lum" };
    }

    async function removeVip(id, { notify = true } = {}) {
        id = parseInt(id);
        const db = getDb();
        if (db.users[id]) { db.users[id].isVip = false; db.users[id].vipEnd = null; db.users[id].vipStart = null; saveDb(db); }
        setVipUsers(getVipUsers().filter((v) => String(v) !== String(id)));
        saveVip();
        const wu = getWebUsers();
        let ch = false;
        for (const w of Object.values(wu)) if (w.tgId === String(id)) { w.isVip = false; w.vipEnd = null; w.vipStart = null; ch = true; }
        if (ch) saveWebUsers(wu);
        if (notify) await send(id, "⚠️ <b>VIP a'zoligingiz admin tomonidan bekor qilindi.</b>").catch(() => {});
    }

    async function setBlock(id, on, { notify = true } = {}) {
        id = parseInt(id);
        let list = getBlocked();
        if (on && !isBlocked(id)) list.push(id);
        if (!on) list = list.filter((b) => String(b) !== String(id));
        saveBlocked(list);
        if (notify) {
            await send(id, on
                ? "🚫 <b>Siz botdan bloklandingiz.</b>\n\nSavollar bo'lsa admin bilan bog'laning."
                : "✅ <b>Blokdan chiqarildingiz!</b>\n\nEndi botdan yana foydalanishingiz mumkin.").catch(() => {});
        }
    }

    // ─── To'lovlar (chek) ─────────────────────────────────────
    function recordPayment({ userId, name, username, fileId, amount, plan = 'VIP · 30 kun' }) {
        const list = paymentsDb.get();
        const p = { id: rid(5), userId: String(userId), name, username, fileId, amount, plan, status: 'pending', createdAt: now() };
        list.unshift(p);
        paymentsDb.set(list.slice(0, 5000));
        return p;
    }

    async function decidePayment({ paymentId, userId, approve, reason, fake = true, by = ADMIN_ID }) {
        const list = paymentsDb.get();
        const p = paymentId
            ? list.find((x) => x.id === paymentId)
            : list.find((x) => x.userId === String(userId) && x.status === 'pending');
        if (p && p.status !== 'pending') return { already: true, payment: p };
        const uid = parseInt(p?.userId || userId);
        if (p) { p.status = approve ? 'approved' : 'rejected'; p.decidedAt = now(); p.reason = reason || null; p.by = String(by); paymentsDb.set(list); }

        if (approve) {
            const r = await giveVip(uid, 30, { text: null });
            audit(adminName(by), "To'lovni tasdiqladi (VIP)", `${r.name} · ${p?.amount || ''} so'm`, 'vip');
            return { payment: p, vipEnd: r.vipEnd };
        }
        // Rad etish: soxta chek bo'lsa hisoblagich (3 marta → avtomatik blok)
        const db = getDb();
        const u = db.users[uid] || (db.users[uid] = {});
        let autoBlocked = false;
        if (fake) {
            u.fakeCheckCount = (u.fakeCheckCount || 0) + 1;
            saveDb(db);
            if (u.fakeCheckCount >= 3) { await setBlock(uid, true, { notify: false }); autoBlocked = true; }
        }
        const left = 3 - (u.fakeCheckCount || 0);
        const msg = autoBlocked
            ? "🚫 <b>Siz botdan bloklangansiz!</b>\n\n❌ Chekingiz rad etildi. Ko'p marta soxta chek yuborganingiz sababli bloklandingiz."
            : `❌ <b>Chekingiz tasdiqlanmadi.</b>${reason ? `\n\n📝 Sabab: ${esc(reason)}` : ''}${fake ? `\n\n⚠️ Yana <b>${left} ta</b> imkoniyat qoldi. Soxta chek yuborsangiz bloklanasiz.` : ''}`;
        await send(uid, msg).catch(() => {});
        audit(adminName(by), "To'lovni rad etdi", `${u.name || uid}${reason ? ` · ${reason}` : ''}`, 'vip');
        return { payment: p, autoBlocked, fakeCount: u.fakeCheckCount || 0 };
    }

    // ─── Shikoyatlar ──────────────────────────────────────────
    function recordReport({ userId, userName, subject, q, a, options }) {
        const list = reportsDb.get();
        const r = { id: rid(5), userId: String(userId), userName, subject, q, a, options: options || [], status: 'open', createdAt: now() };
        list.unshift(r);
        reportsDb.set(list.slice(0, 2000));
        return r;
    }
    function closeReportsOf(userId, status) {
        const list = reportsDb.get();
        const r = list.find((x) => x.userId === String(userId) && x.status === 'open');
        if (r) { r.status = status; r.closedAt = now(); reportsDb.set(list); }
        return r;
    }

    // ─── Savollarni saqlash (restartda yo'qolmasligi uchun custom_questions.json) ──
    function persistSubject(key) {
        const SUBJECTS = getSubjects();
        writeJSON(PATHS.subjects, SUBJECTS);
        const custom = readJSON(PATHS.customQ, {}) || {};
        if (SUBJECTS[key]) custom[key] = SUBJECTS[key]; else delete custom[key];
        writeJSON(PATHS.customQ, custom);
    }

    // ─── AI xarajatlari ───────────────────────────────────────
    const aiUsage = () => readJSON(file('ai_usage.json'), []) || [];
    let monthCostCache = { at: 0, value: 0 };
    function aiCostThisMonth() {
        if (now() - monthCostCache.at < 60000) return monthCostCache.value;
        const m = monthKey(now());
        const value = aiUsage().filter((e) => monthKey(e.ts) === m).reduce((s, e) => s + (e.costUsd || 0), 0);
        monthCostCache = { at: now(), value };
        return value;
    }
    const aiSettings = () => getSettings().ai || {};
    // Oylik AI budjet ($). Cheksiz rejim yo'q: o'rnatilmagan yoki 0 bo'lsa — standart $20 (env AI_MONTHLY_BUDGET_USD)
    const DEFAULT_AI_BUDGET = Number(process.env.AI_MONTHLY_BUDGET_USD) > 0 ? Number(process.env.AI_MONTHLY_BUDGET_USD) : 20;
    const monthlyBudget = () => (Number(aiSettings().monthlyBudgetUsd) > 0 ? Number(aiSettings().monthlyBudgetUsd) : DEFAULT_AI_BUDGET);
    ai.setModelResolver((task) => aiSettings().models?.[task] || null);
    // Foydalanuvchining bugungi (Toshkent sanasi) AI xarajati, $
    const tashDay = (ts) => new Date(ts + 5 * 3600 * 1000).toISOString().slice(0, 10);
    function aiCostOf(userId, { day = tashDay(now()), month = null } = {}) {
        const id = String(userId);
        return aiUsage().filter((e) => String(e.userId) === id && (month ? monthKey(e.ts) === month : tashDay(e.ts) === day)).reduce((s, e) => s + (e.costUsd || 0), 0);
    }
    ai.setBudgetGuard(({ userId } = {}) => {
        if (aiCostThisMonth() >= monthlyBudget()) return 'budget';
        // Bitta talaba umumiy budjetni yeb qo'ymasin: kunlik shaxsiy chegara (admin — cheklanmaydi)
        if (userId && !isPanelAdmin(Number(userId)) && d.LIMITS) {
            const prem = payments ? payments.isPremium(userId) : isVip(userId);
            const capUsd = (prem ? d.LIMITS.aiDailyCentsPremium : d.LIMITS.aiDailyCentsFree) / 100;
            if (capUsd >= 0 && aiCostOf(userId) >= capUsd) return 'user';
        }
        return true;
    });

    // ─── Xabar tarqatish ──────────────────────────────────────
    function segmentIds(seg, univ) {
        const db = getDb();
        const ids = Object.keys(db.users).filter((id) => /^\d+$/.test(id) && !isBlocked(id));
        const weekAgo = now() - 7 * DAY;
        const prem = (id) => (payments ? payments.isPremium(id) : isVip(id, db.users[id]));
        switch (seg) {
            case 'vip': return ids.filter((id) => prem(id));
            case 'nonvip': return ids.filter((id) => !prem(id));
            case 'inactive': return ids.filter((id) => (stats.lastSeen(id) || 0) < weekAgo);
            // Premium'i 3 kun ichida tugaydiganlar (muddatsiz VIP'lar kirmaydi)
            case 'expiring': return ids.filter((id) => { const end = db.users[id].vipEnd; return end && end > now() && end - now() <= 3 * DAY; });
            // Ro'yxatdan o'tgan, lekin hali birorta test ishlamaganlar
            case 'notests': return ids.filter((id) => db.users[id].isRegistered && !(db.users[id].totalTests > 0) && !(db.users[id].score > 0));
            case 'univ': return ids.filter((id) => (db.users[id].univ || db.users[id].universityRaw) === univ);
            // Havola (/start manbasi) bo'yicha: "u_tatu", "ref_..." yoki "direct"
            case 'source': return ids.filter((id) => (db.users[id].source || 'direct') === univ);
            default: return ids;
        }
    }
    const segmentLabel = (seg, univ) => ({ all: 'Hammaga', vip: "Premium'lar", nonvip: 'Premium emaslar', inactive: '7 kun faol emaslar', expiring: "Premium'i 3 kunda tugaydi", notests: 'Hali test ishlamaganlar', univ: univ || 'Universitet', source: `Havola: ${univ || ''}` }[seg] || seg);

    let broadcasting = false;
    async function runBroadcast(id) {
        if (broadcasting) return;
        broadcasting = true;
        try {
            let list = broadcastsDb.get();
            const b = list.find((x) => x.id === id);
            if (!b) return;
            const ids = segmentIds(b.segment, b.univ);
            Object.assign(b, { status: 'sending', total: ids.length, sent: 0, failed: 0, startedAt: now() });
            broadcastsDb.set(list);
            for (let i = 0; i < ids.length; i++) {
                try {
                    await bot.telegram.sendMessage(ids[i], b.text, { parse_mode: 'HTML' })
                        .catch((e) => (e?.response?.error_code === 400 && /parse/i.test(e.response.description) ? bot.telegram.sendMessage(ids[i], b.text) : Promise.reject(e)));
                    b.sent++;
                } catch { b.failed++; }
                if (i % 20 === 19) { await new Promise((r) => setTimeout(r, 1100)); list = broadcastsDb.get(); const cur = list.find((x) => x.id === id); if (cur) Object.assign(cur, { sent: b.sent, failed: b.failed }); broadcastsDb.set(list); }
            }
            list = broadcastsDb.get();
            const cur = list.find((x) => x.id === id);
            if (cur) { Object.assign(cur, { status: 'sent', sent: b.sent, failed: b.failed, at: now() }); broadcastsDb.set(list); }
        } finally {
            broadcasting = false;
            const next = broadcastsDb.get().find((x) => x.status === 'queued' || (x.status === 'scheduled' && x.at <= now()));
            if (next) setImmediate(() => runBroadcast(next.id));
        }
    }
    // Restartda uzilib qolganlarni belgilash, rejalashtirilganlarni tekshirish
    (() => {
        const list = broadcastsDb.get();
        let ch = false;
        for (const b of list) if (b.status === 'sending') { b.status = 'interrupted'; ch = true; }
        if (ch) broadcastsDb.set(list);
    })();
    const schedTimer = setInterval(() => {
        const due = broadcastsDb.get().find((x) => (x.status === 'scheduled' && x.at <= now()) || x.status === 'queued');
        if (due) runBroadcast(due.id);
    }, 30000);
    schedTimer.unref?.();

    // ─── Eski server (Railway) ma'lumotlarini birlashtirish ─────
    const IMPORT_SRC = 'import/railway/';
    async function importPreview() {
        const pg = global.__pgSync;
        if (!pg) return { available: false, reason: "Postgres sinxron yoqilmagan (SYNC_DATABASE_URL yo'q)" };
        const files = await pg.readPrefix(IMPORT_SRC);
        if (!files.length) return { available: true, ready: false };
        return { available: true, ready: true, ...previewImport({ files, dataDir: DATA_DIR }) };
    }
    async function importMerge(by) {
        const pg = global.__pgSync;
        if (!pg) throw new Error("Postgres sinxron yoqilmagan");
        const files = await pg.readPrefix(IMPORT_SRC);
        if (!files.length) throw new Error("Import qilinadigan ma'lumot topilmadi. Avval Railway'da SYNC_MODE=export bilan ishga tushiring.");
        const report = mergeImport({ files, dataDir: DATA_DIR, semesterForKurs: d.semesterForKurs });
        // Xotiradagi nusxalarni yangilash
        setVipUsers(readJSON(PATHS.vip, []) || []);
        const custom = readJSON(PATHS.customQ, {}) || {};
        const S = getSubjects();
        for (const [k, v] of Object.entries(custom)) if (!S[k]) S[k] = v;
        await pg.sync();
        audit(adminName(by), "Railway ma'lumotlarini birlashtirdi", `+${report.usersAdded} yangi, ${report.usersMerged} birlashtirildi, jami ${report.usersTotal}`, 'settings');
        return report;
    }
    const importText = (p) => p.ready
        ? `📦 <b>Railway ma'lumotlari topildi</b>\n\n👥 Railway'da: <b>${p.oldUsers}</b> ta foydalanuvchi (VIP: ${p.oldVip})\n➕ Yangi qo'shiladi: <b>${p.newUsers}</b>\n🔁 Ikkala joyda bor (birlashtiriladi): <b>${p.bothUsers}</b>\n📊 Hozir botda: <b>${p.currentUsers}</b>\n\nHech kim o'chirilmaydi. Ball va testlar — kattasi, VIP — uzoqrog'i saqlanadi.`
        : "📦 Railway ma'lumotlari hali Neon'ga yuklanmagan.\n\nRailway'da servisga <code>SYNC_DATABASE_URL</code> va <code>SYNC_MODE=export</code> qo'shib, qayta deploy qiling.";
    bot.command('import_railway', async (ctx) => {
        if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.reply('❌ Faqat bosh admin uchun.');
        const p = await importPreview().catch((e) => ({ available: false, reason: e.message }));
        if (!p.available) return ctx.reply(`⚠️ ${p.reason}`);
        return ctx.replyWithHTML(importText(p), p.ready ? Markup.inlineKeyboard([[Markup.button.callback('✅ Birlashtirish', 'imp_merge')]]) : undefined);
    });
    bot.action('imp_merge', async (ctx) => {
        if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.answerCbQuery("Ruxsat yo'q!");
        await ctx.answerCbQuery('⏳ Birlashtirilmoqda...');
        try {
            const r = await importMerge(ctx.from.id);
            return ctx.editMessageText(`✅ <b>Tayyor!</b>\n\n➕ Yangi: <b>${r.usersAdded}</b>\n🔁 Birlashtirildi: <b>${r.usersMerged}</b>\n👥 Jami foydalanuvchilar: <b>${r.usersTotal}</b>\n\n${r.files.map((f) => `• ${esc(f)}`).join('\n').slice(0, 2500)}`, { parse_mode: 'HTML' });
        } catch (e) { return ctx.reply(`❌ ${e.message}`); }
    });

    // ─── Kirish (login) ───────────────────────────────────────
    const loginTokens = new Map(); // token → { adminId, exp }

    // Login/parol: avval <DATA_DIR>/admin_credentials.json (botda /parol bilan o'rnatiladi),
    // bo'lmasa env ADMIN_USERNAME + ADMIN_PASSWORD. Parol faqat scrypt hash ko'rinishida saqlanadi.
    const credsDb = store('admin_credentials.json', null);
    const hashPw = (pw, salt = rid(16)) => ({ salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') });
    const sameHash = (a, b) => { const x = Buffer.from(a, 'hex'); const y = Buffer.from(b, 'hex'); return x.length === y.length && crypto.timingSafeEqual(x, y); };
    function checkCredentials(username, password) {
        const u = String(username || '').trim().toLowerCase();
        const saved = credsDb.get();
        if (saved?.username && saved?.hash) {
            return u === saved.username && sameHash(hashPw(password, saved.salt).hash, saved.hash);
        }
        // Render/Railway'da qiymat oxirida tasodifiy bo'sh joy qolib ketishi mumkin — olib tashlanadi
        const envUser = String(process.env.ADMIN_USERNAME || '').trim().toLowerCase();
        const envPass = String(process.env.ADMIN_PASSWORD || '').trim();
        if (!envUser || !envPass) return false;
        const salt = 'env';
        return u === envUser && sameHash(hashPw(String(password || '').trim(), salt).hash, hashPw(envPass, salt).hash);
    }
    const loginConfigured = () => !!(credsDb.get()?.hash || (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD));

    // Noto'g'ri urinishlar: IP bo'yicha 5 ta / 15 daqiqa, umumiy 30 ta / 15 daqiqa
    const fails = new Map(); // ip → [ts...]
    let globalFails = [];
    const WINDOW = 15 * 60 * 1000;
    const clientIp = (req) => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '?';
    function isLocked(ip) {
        const t = now() - WINDOW;
        globalFails = globalFails.filter((x) => x > t);
        const list = (fails.get(ip) || []).filter((x) => x > t);
        fails.set(ip, list);
        return list.length >= 5 || globalFails.length >= 30;
    }
    function registerFail(ip, username) {
        const list = fails.get(ip) || []; list.push(now()); fails.set(ip, list); globalFails.push(now());
        if (list.length === 5 || globalFails.length === 30) {
            send(ADMIN_ID, `⚠️ <b>Admin panelga kirishga shubhali urinish</b>\n\n🌐 IP: <code>${esc(ip)}</code>\n👤 Login: <code>${esc(String(username || '').slice(0, 40))}</code>\n🔒 15 daqiqaga bloklandi.`).catch(() => {});
        }
    }

    // Botda: /parol login yangiParol — xabar darhol o'chiriladi
    bot.command('parol', async (ctx) => {
        if (String(ctx.from.id) !== String(ADMIN_ID)) return ctx.reply("❌ Faqat bosh admin uchun.");
        const parts = (ctx.message.text || '').trim().split(/\s+/).slice(1);
        await ctx.deleteMessage().catch(() => {});
        if (parts.length !== 2) {
            return ctx.replyWithHTML("🔐 <b>Admin panel login/parolini o'rnatish</b>\n\nYozing: <code>/parol login YangiParol</code>\n\n• Login: 3–32 belgi (lotin harf, raqam, _ .)\n• Parol: kamida 8 belgi\n• Xabaringiz xavfsizlik uchun darhol o'chiriladi.");
        }
        const [username, password] = parts;
        if (!/^[a-zA-Z0-9_.]{3,32}$/.test(username)) return ctx.reply("❌ Login 3–32 belgi: lotin harf, raqam, _ yoki .");
        if (password.length < 8) return ctx.reply("❌ Parol kamida 8 belgidan iborat bo'lsin.");
        credsDb.set({ username: username.toLowerCase(), ...hashPw(password), updatedAt: now() });
        // Eski sessiyalar bekor qilinadi
        sessionsDb.set({});
        audit(adminName(ctx.from.id), "Panel parolini o'zgartirdi", username.toLowerCase(), 'auth');
        return ctx.replyWithHTML(`✅ <b>Login va parol saqlandi.</b>\n\n👤 Login: <code>${esc(username.toLowerCase())}</code>\n🔑 Parol: yashirin (xabaringiz o'chirildi)\n\nBarcha eski sessiyalardan chiqildi.`);
    });
    const publicApiUrl = () => {
        const raw = process.env.PUBLIC_URL || process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL
            || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '')
            || process.env.RAILWAY_STATIC_URL || '';
        if (!raw) return '';
        return (raw.startsWith('http') ? raw : `https://${raw}`).replace(/\/$/, '');
    };

    bot.command('panel', async (ctx) => {
        if (!isPanelAdmin(ctx.from.id)) return ctx.reply("❌ Ruxsat yo'q!");
        const token = rid(16);
        loginTokens.set(token, { adminId: String(ctx.from.id), exp: now() + 10 * 60 * 1000 });
        const panelUrl = (process.env.PANEL_URL || '').replace(/\/$/, '');
        const api = publicApiUrl();
        if (panelUrl.startsWith('https://')) {
            const url = `${panelUrl}/#/login?t=${token}${api ? `&api=${encodeURIComponent(api)}` : ''}`;
            return ctx.replyWithHTML('🖥 <b>Admin panelga kirish</b>\n\nHavola 10 daqiqa amal qiladi va bir marta ishlaydi.', Markup.inlineKeyboard([[Markup.button.url('🔐 Panelni ochish', url)]]));
        }
        return ctx.replyWithHTML(`🖥 <b>Admin panelga kirish kodi</b> (10 daqiqa):\n\n<code>${token}</code>\n\n${api ? `API manzili: <code>${esc(api)}</code>\n\n` : ''}ℹ️ Tugma bilan ochilishi uchun Railway'da <code>PANEL_URL</code> (panel manzili, https://...) ni o'rnating.`);
    });

    // ─── Router ───────────────────────────────────────────────
    const r = express.Router();
    r.use((req, res, next) => {
        // Bearer token ishlatiladi (cookie yo'q) — istalgan origin'ga ruxsat xavfsiz
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        if (req.method === 'OPTIONS') return res.sendStatus(204);
        next();
    });
    const h = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((e) => { console.error('[panel]', req.method, req.path, e); res.status(500).json({ error: e.message || 'server_error' }); });

    r.get('/login-info', (req, res) => res.json({ passwordLogin: loginConfigured() }));

    r.post('/login', h((req, res) => {
        const ip = clientIp(req);
        if (isLocked(ip)) return res.status(429).json({ error: "Juda ko'p noto'g'ri urinish. 15 daqiqadan keyin qayta urinib ko'ring." });
        if (!loginConfigured()) return res.status(400).json({ error: "Login/parol hali o'rnatilmagan. Botda /parol login YangiParol yozing." });
        const { username, password } = req.body || {};
        if (!checkCredentials(username, password)) {
            registerFail(ip, username);
            return res.status(401).json({ error: "Login yoki parol noto'g'ri" });
        }
        fails.delete(ip);
        const session = rid(24);
        const sessions = sessionsDb.get();
        for (const [k, v] of Object.entries(sessions)) if (v.exp < now()) delete sessions[k];
        sessions[session] = { adminId: String(ADMIN_ID), exp: now() + 7 * DAY, createdAt: now(), ip, via: 'password' };
        sessionsDb.set(sessions);
        audit(adminName(ADMIN_ID), 'Panelga kirdi (parol)', ip, 'auth');
        const ua = String(req.headers['user-agent'] || '').slice(0, 80);
        send(ADMIN_ID, `🔐 <b>Admin panelga kirildi</b>\n\n🌐 IP: <code>${esc(ip)}</code>\n💻 ${esc(ua)}\n\nSiz bo'lmasangiz: botda /parol bilan parolni darhol almashtiring.`).catch(() => {});
        res.json({ session, admin: { id: String(ADMIN_ID), name: adminName(ADMIN_ID) } });
    }));

    r.post('/auth', h((req, res) => {
        const t = loginTokens.get(String(req.body?.token || '').trim());
        if (!t || t.exp < now()) return res.status(401).json({ error: "Kod noto'g'ri yoki muddati o'tgan. Botda /panel ni qayta yozing." });
        loginTokens.delete(req.body.token);
        const session = rid(24);
        const sessions = sessionsDb.get();
        for (const [k, v] of Object.entries(sessions)) if (v.exp < now()) delete sessions[k];
        sessions[session] = { adminId: t.adminId, exp: now() + 30 * DAY, createdAt: now() };
        sessionsDb.set(sessions);
        audit(adminName(t.adminId), 'Panelga kirdi', '', 'auth');
        res.json({ session, admin: { id: t.adminId, name: adminName(t.adminId) } });
    }));

    // Auth middleware
    r.use((req, res, next) => {
        const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
        const s = token && sessionsDb.get()[token];
        if (!s || s.exp < now() || !isPanelAdmin(s.adminId)) return res.status(401).json({ error: 'unauthorized' });
        req.admin = { id: s.adminId, name: adminName(s.adminId), token };
        next();
    });

    r.get('/me', (req, res) => res.json({ admin: req.admin, ai: ai.isEnabled() }));
    r.post('/logout', (req, res) => { const s = sessionsDb.get(); delete s[req.admin.token]; sessionsDb.set(s); res.json({ ok: true }); });

    // ── To'lovlar: eski VIP cheklar (approved) + yangi Premium (paid) — bitta ro'yxat ──
    const isPrem = (id, u) => (payments ? payments.isPremium(id) : isVip(id, u));
    function allPayments() {
        const db = getDb();
        const old = paymentsDb.get().filter((p) => p.status !== 'pending').map((p) => ({
            id: `old_${p.id}`, userId: String(p.userId), name: p.name || db.users[p.userId]?.name || '', plan: p.plan || 'VIP', amount: p.amount || 0,
            at: p.decidedAt || p.createdAt, status: p.status === 'approved' ? 'paid' : 'rejected', source: 'old',
        }));
        const prem = (payments ? payments.getPays() : []).filter((p) => ['paid', 'rejected'].includes(p.status)).map((p) => ({
            id: p.id, userId: p.userId, name: db.users[p.userId]?.name || '', plan: p.plan === 'week' ? '1 hafta' : p.plan === 'month' ? '1 oy' : p.plan,
            amount: p.uniqueAmount, at: p.paidAt || p.decidedAt || p.createdAt, status: p.status, source: p.by === 'auto' ? 'auto' : 'manual',
        }));
        return [...old, ...prem].sort((a, b) => b.at - a.at);
    }
    const revenueOf = (list, mk) => list.filter((p) => p.status === 'paid' && monthKey(p.at) === mk).reduce((s, p) => s + p.amount, 0);

    // ── Dashboard ────────────────────────────────────────────
    r.get('/dashboard', h((req, res) => {
        const db = getDb();
        const users = Object.entries(db.users).filter(([id]) => /^\d+$/.test(id));
        const m = monthKey(now());
        const all = allPayments();
        const monthRevenue = revenueOf(all, m);
        const prevRevenue = revenueOf(all, monthKey(now() - 30 * DAY));
        const byUniv = {};
        users.forEach(([, u]) => { const k = u.univ || u.universityRaw || "Ko'rsatilmagan"; byUniv[k] = (byUniv[k] || 0) + 1; });
        const series = stats.series(14);
        const pst = payments ? payments.stats() : { manualReview: 0, unmatched: 0, pending: 0 };
        // Kutilayotganlar: chek skrinshoti (manual_review) va mos kelmagan bank to'lovlari
        const pays = payments ? payments.getPays() : [];
        const pending = [
            ...pays.filter((p) => p.status === 'manual_review').map((p) => ({ id: p.id, kind: 'review', name: db.users[p.userId]?.name || p.userId, plan: p.plan, amount: p.uniqueAmount, at: p.reviewAt || p.createdAt })),
            ...(payments ? payments.getUnmatched() : []).filter((x) => !x.resolved).map((x) => ({ id: x.id, kind: 'unmatched', name: "Noma'lum to'lovchi", plan: '', amount: x.amount, at: x.createdAt })),
        ].sort((a, b) => b.at - a.at).slice(0, 6);
        // Bugungi to'lovlar (Toshkent sanasi)
        const today = new Date(now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
        const todayPaid = all.filter((p) => p.status === 'paid' && new Date(p.at + 5 * 3600 * 1000).toISOString().slice(0, 10) === today);
        // Voronka: /start → ism → telefon → universitet → birinchi test → to'lov
        const paidIds = new Set(all.filter((p) => p.status === 'paid').map((p) => p.userId));
        const funnel = [
            { step: '/start bosdi', value: users.length },
            { step: 'Ism kiritdi', value: users.filter(([, u]) => u.name).length },
            { step: 'Telefon yubordi', value: users.filter(([, u]) => u.phone).length },
            { step: 'Universitet tanladi', value: users.filter(([, u]) => u.isRegistered).length },
            { step: 'Test ishladi', value: users.filter(([, u]) => (u.totalTests || 0) > 0 || (u.score || 0) > 0).length },
            { step: "To'lov qildi", value: users.filter(([id]) => paidIds.has(id)).length },
        ];
        const ub = userbot ? userbot.status() : null;
        res.json({
            totalUsers: users.length,
            registered: users.filter(([, u]) => u.isRegistered).length,
            activeToday: stats.activeOn(),
            vipCount: users.filter(([id, u]) => isPrem(id, u)).length,
            todayTests: series.at(-1).tests,
            monthRevenue, prevRevenue,
            todayPaid: { count: todayPaid.length, sum: todayPaid.reduce((s, p) => s + p.amount, 0) },
            aiCostMonth: aiCostThisMonth(),
            aiBudget: monthlyBudget(),
            pendingPayments: pst.manualReview + pst.unmatched,
            univRequests: onboarding ? onboarding.listUniversityRequests().length : 0,
            openReports: bank ? bank.reported().filter((q) => !q.resolved).length : 0,
            uploadsCount: library ? library.allTests().filter((t) => !t.builtin).length : 0,
            byUniv: Object.entries(byUniv).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
            top: users.map(([id, u]) => ({ id, name: u.name || 'Foydalanuvchi', univ: u.univ || '', score: Number(u.score) || 0, isVip: isPrem(id, u) })).sort((a, b) => b.score - a.score).slice(0, 5),
            pending, funnel,
            userbot: ub ? { state: ub.state, account: ub.account?.name || null, lastMsgAt: ub.lastMsgAt, hasApi: ub.hasApi } : null,
            activity: series,
            isMaintenance: !!db.settings?.isMaintenance,
            isPaidMode: getPaidMode(),
        });
    }));

    // ── Foydalanuvchilar ─────────────────────────────────────
    r.get('/users', h((req, res) => {
        const db = getDb();
        const q = String(req.query.q || '').toLowerCase().trim();
        const tab = req.query.tab || 'all';
        const univ = req.query.univ || '';
        const page = Math.max(0, parseInt(req.query.page) || 0);
        const per = Math.min(100, parseInt(req.query.per) || 20);
        const all = Object.entries(db.users).filter(([id]) => /^\d+$/.test(id)).map(([id, u]) => ({
            id, name: u.name || '', username: u.username || '', univ: u.univ || u.universityRaw || '', phone: u.phone || '', source: u.source || '',
            score: Number(u.score) || 0, totalTests: u.totalTests || 0, totalCorrect: u.totalCorrect || 0, totalWrong: u.totalWrong || 0,
            isVip: isPrem(id, u), vipEnd: u.vipEnd || null, isBlocked: isBlocked(id), isRegistered: !!u.isRegistered,
            lastSeen: stats.lastSeen(id), uploadsUsed: u.uploadsUsed || 0, referralCount: u.referralCount || 0, fakeCheckCount: u.fakeCheckCount || 0,
        }));
        const counts = { all: all.length, vip: all.filter((u) => u.isVip).length, blocked: all.filter((u) => u.isBlocked).length };
        let list = all.filter((u) => (tab === 'vip' ? u.isVip : tab === 'blocked' ? u.isBlocked : true));
        if (univ) list = list.filter((u) => u.univ === univ);
        if (q) list = list.filter((u) => u.name.toLowerCase().includes(q) || u.id.includes(q) || u.username.toLowerCase().includes(q.replace('@', '')) || u.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '') || '~'));
        list.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0) || b.score - a.score);
        res.json({ total: list.length, counts, page, per, users: list.slice(page * per, page * per + per), universities: [...new Set(all.map((u) => u.univ).filter(Boolean))].sort() });
    }));

    // 👤 Foydalanuvchi kartasi: profil, Premium, to'lovlar, yuklagan va kabinetdagi testlar
    r.get('/users/:id', h((req, res) => {
        const id = String(req.params.id);
        const u = getDb().users[id];
        if (!u) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
        const pu = payments ? payments.premiumUntil(id) : null;
        const s = payments ? payments.settings() : { freeUploads: 1 };
        const pays = [
            ...(payments ? payments.getPays() : []).filter((p) => p.userId === id).map((p) => ({ id: p.id, plan: p.plan, amount: p.uniqueAmount, status: p.status, at: p.paidAt || p.createdAt, by: p.by || null })),
            ...paymentsDb.get().filter((p) => String(p.userId) === id).map((p) => ({ id: p.id, plan: p.plan || 'VIP', amount: p.amount, status: p.status === 'approved' ? 'paid' : p.status, at: p.decidedAt || p.createdAt, by: 'eski chek' })),
        ].sort((a, b) => b.at - a.at);
        const tests = library ? library.linksOf(id).map((l) => { const t = library.getTest(l.testId); return t && { id: t.id, title: l.customName || t.title, own: t.ownerId === id, isPrivate: t.isPrivate, builtin: !!t.builtin, questions: t.hashes.length, addedAt: l.addedAt }; }).filter(Boolean) : [];
        const uploaded = library ? library.allTests().filter((t) => t.ownerId === id).map((t) => ({ id: t.id, title: t.title, isPrivate: t.isPrivate, questions: t.hashes.length, users: library.usersCount(t.id), at: t.createdAt })) : [];
        res.json({
            user: {
                id, name: u.name || '', username: u.username || '', phone: u.phone || '', univ: u.univ || u.universityRaw || '', univStatus: u.univStatus || null, source: u.source || '',
                lang: u.lang || 'uz', isRegistered: !!u.isRegistered, registeredAt: u.registeredAt || u.createdAt || null, lastSeen: stats.lastSeen(id),
                score: Number(u.score) || 0, totalTests: u.totalTests || 0, referralCount: u.referralCount || 0, isBlocked: isBlocked(id),
                premiumUntil: pu === Infinity ? 'forever' : pu, uploadsUsed: u.uploadsUsed || 0, freeUploads: s.freeUploads,
                freeUploadsLeft: Math.max(0, (s.freeUploads || 0) - (u.uploadsUsed || 0)), hideFromLeaderboard: !!u.hideFromLeaderboard,
                aiToday: aiCostOf(id), aiMonth: aiCostOf(id, { month: monthKey(now()) }),
                aiDailyCap: d.LIMITS ? (isPrem(id, u) ? d.LIMITS.aiDailyCentsPremium : d.LIMITS.aiDailyCentsFree) / 100 : null,
            },
            payments: pays, tests, uploaded,
        });
    }));
    r.post('/users/:id/vip', h(async (req, res) => {
        const { id } = req.params;
        if (req.body.on) {
            const r2 = await giveVip(id, parseInt(req.body.days) || 30);
            audit(req.admin.name, 'VIP berdi', `${r2.name} (${id})`, 'vip');
            return res.json({ ok: true, vipEnd: r2.vipEnd });
        }
        await removeVip(id);
        audit(req.admin.name, 'VIP ni oldi', id, 'vip');
        res.json({ ok: true });
    }));
    r.post('/users/:id/block', h(async (req, res) => {
        await setBlock(req.params.id, !!req.body.on);
        audit(req.admin.name, req.body.on ? 'Blokladi' : 'Blokdan chiqardi', `${getDb().users[req.params.id]?.name || ''} (${req.params.id})`, 'block');
        res.json({ ok: true });
    }));
    r.post('/users/:id/score', h((req, res) => {
        const db = getDb();
        const u = db.users[req.params.id];
        if (!u) return res.status(404).json({ error: 'topilmadi' });
        const delta = Number(req.body.delta) || 0;
        u.score = Math.max(0, (Number(u.score) || 0) + delta);
        saveDb(db);
        audit(req.admin.name, delta >= 0 ? "Ball qo'shdi" : 'Ball ayirdi', `${u.name} · ${delta > 0 ? '+' : ''}${delta}`, 'score');
        res.json({ ok: true, score: u.score });
    }));
    r.post('/users/:id/message', h(async (req, res) => {
        const text = String(req.body.text || '').trim();
        if (!text) return res.status(400).json({ error: "Xabar bo'sh" });
        await send(req.params.id, `📩 <b>Admin xabari:</b>\n\n${esc(text)}`);
        audit(req.admin.name, 'Shaxsiy xabar yubordi', req.params.id, 'broadcast');
        res.json({ ok: true });
    }));
    r.delete('/users/:id', h(async (req, res) => {
        const db = getDb();
        const name = db.users[req.params.id]?.name;
        if (!db.users[req.params.id]) return res.status(404).json({ error: 'topilmadi' });
        delete db.users[req.params.id];
        saveDb(db);
        setVipUsers(getVipUsers().filter((v) => String(v) !== String(req.params.id))); saveVip();
        audit(req.admin.name, "Foydalanuvchini o'chirdi", `${name} (${req.params.id})`, 'block');
        res.json({ ok: true });
    }));

    // ── To'lovlar ────────────────────────────────────────────
    r.get('/payments', h((req, res) => {
        const status = req.query.status || 'all';
        const list = paymentsDb.get();
        const counts = { pending: list.filter((p) => p.status === 'pending').length, approved: list.filter((p) => p.status === 'approved').length, rejected: list.filter((p) => p.status === 'rejected').length, all: list.length };
        const db = getDb();
        const vips = Object.entries(db.users).filter(([id, u]) => /^\d+$/.test(id) && isVip(id, u)).map(([id, u]) => ({ id, name: u.name || '', vipEnd: u.vipEnd || null })).sort((a, b) => (a.vipEnd || Infinity) - (b.vipEnd || Infinity));
        res.json({ counts, payments: list.filter((p) => status === 'all' || p.status === status).slice(0, 200), vips, vipPrice: getConfig().vipPrice || 10000 });
    }));
    r.get('/payments/:id/receipt', h(async (req, res) => {
        const p = paymentsDb.get().find((x) => x.id === req.params.id);
        if (!p?.fileId) return res.status(404).end();
        const link = await bot.telegram.getFileLink(p.fileId);
        const f = await fetch(link.href);
        res.setHeader('Content-Type', f.headers.get('content-type') || 'image/jpeg');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.send(Buffer.from(await f.arrayBuffer()));
    }));
    r.post('/payments/:id/decide', h(async (req, res) => {
        const out = await decidePayment({ paymentId: req.params.id, approve: !!req.body.approve, reason: req.body.reason, fake: req.body.fake !== false, by: req.admin.id });
        if (out.already) return res.status(409).json({ error: "Bu to'lov allaqachon ko'rib chiqilgan" });
        res.json({ ok: true, ...out });
    }));
    // ── ⭐ Premium (yangi to'lov tizimi: noyob summa + userbot) ──
    const userBrief = (id) => { const u = getDb().users[id] || {}; return { name: u.name || '', username: u.username || '', phone: u.phone || '' }; };
    r.get('/premium/payments', h((req, res) => {
        const { status = 'all', from, to } = req.query;
        const f = from ? Date.parse(from) : 0;
        const t = to ? Date.parse(to) + 24 * 3600 * 1000 : Infinity;
        const all = payments.getPays();
        const counts = {};
        for (const p of all) counts[p.status] = (counts[p.status] || 0) + 1;
        counts.all = all.length;
        const list = all.filter((p) => (status === 'all' || p.status === status) && p.createdAt >= f && p.createdAt < t)
            .sort((a, b) => b.createdAt - a.createdAt).slice(0, 300).map((p) => ({ ...p, ...userBrief(p.userId) }));
        res.json({ counts, payments: list });
    }));
    r.get('/premium/payments/:id/screenshot', h(async (req, res) => {
        const p = payments.getPays().find((x) => x.id === req.params.id);
        if (!p?.screenshotFileId) return res.status(404).end();
        const link = await bot.telegram.getFileLink(p.screenshotFileId);
        const f = await fetch(link.href);
        res.setHeader('Content-Type', f.headers.get('content-type') || 'image/jpeg');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.send(Buffer.from(await f.arrayBuffer()));
    }));
    r.post('/premium/payments/:id/decide', h(async (req, res) => {
        const out = await payments.decideManual(req.params.id, !!req.body.approve, req.admin.id);
        if (out.already) return res.status(409).json({ error: "Bu to'lov allaqachon ko'rib chiqilgan" });
        audit(req.admin.name, req.body.approve ? "Chekni tasdiqladi" : 'Chekni rad etdi', req.params.id, 'payment');
        res.json({ ok: true, ...out });
    }));
    r.get('/premium/unmatched', h((req, res) => {
        const showAll = req.query.all === '1';
        const pays = payments.getPays();
        const list = payments.getUnmatched().filter((x) => showAll || !x.resolved).sort((a, b) => b.createdAt - a.createdAt).slice(0, 300)
            .map((x) => ({ ...x, candidates: pays.filter((p) => p.uniqueAmount === x.amount && p.status !== 'paid').slice(-3).map((p) => ({ id: p.id, userId: p.userId, plan: p.plan, status: p.status, ...userBrief(p.userId) })) }));
        res.json({ unmatched: list });
    }));
    r.post('/premium/unmatched/:id/link', h(async (req, res) => {
        const { userId, plan, paymentId } = req.body || {};
        const out = await payments.linkUnmatched(req.params.id, { userId, plan, paymentId, by: req.admin.id });
        if (out.error) return res.status(400).json({ error: out.error === 'notfound' ? "Topilmadi yoki allaqachon hal qilingan" : "Foydalanuvchi ID va tarif (week/month) kerak" });
        audit(req.admin.name, "Mos kelmagan to'lovni uladi", `${req.params.id} → ${out.userId}`, 'payment');
        res.json({ ok: true, ...out });
    }));
    r.post('/premium/unmatched/:id/ignore', h((req, res) => {
        payments.ignoreUnmatched(req.params.id, req.admin.id);
        audit(req.admin.name, "Mos kelmagan to'lovni e'tiborsiz qoldirdi", req.params.id, 'payment');
        res.json({ ok: true });
    }));
    r.post('/premium/give', h(async (req, res) => {
        const id = String(req.body.userId || '').trim();
        const days = parseInt(req.body.days, 10);
        if (!/^\d+$/.test(id) || !getDb().users[id]) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
        if (!(days > 0 && days <= 3650)) return res.status(400).json({ error: 'Kunlar soni 1–3650' });
        const r2 = await giveVip(id, days, { notify: true, text: `⭐ <b>Sizga ${days} kunlik Premium berildi!</b>` });
        audit(req.admin.name, 'Premium berdi', `${id}: +${days} kun`, 'payment');
        res.json({ ok: true, until: r2.vipEnd });
    }));
    r.get('/premium/settings', h((req, res) => res.json({ settings: payments.settings() })));
    r.put('/premium/settings', h((req, res) => {
        const s = payments.updateSettings(req.body || {});
        audit(req.admin.name, "Premium sozlamalarini o'zgartirdi", '', 'settings');
        res.json({ ok: true, settings: s });
    }));
    r.get('/premium/stats', h((req, res) => res.json(payments.stats())));
    // Bank xabarlari jurnali (userbot va forward): matn, summa, natija
    r.get('/premium/notices', h((req, res) => res.json({ notices: payments.recentNotices(200) })));
    // 💳 Userbot (CardXabar) holati va boshqaruvi. QR kod admin Telegram'iga yuboriladi
    r.get('/premium/userbot', h((req, res) => res.json(userbot ? userbot.status() : { state: 'off', hasApi: false })));
    r.post('/premium/userbot/:act', h(async (req, res) => {
        if (!userbot) return res.status(400).json({ error: "Userbot yo'q" });
        const act = req.params.act;
        if (act === 'qr') {
            if (!userbot.status().hasApi) return res.status(400).json({ error: "USERBOT_API_ID va USERBOT_API_HASH env qo'yilmagan" });
            userbot.startLogin().catch(() => {});
            audit(req.admin.name, 'Userbot: QR yubordi', '', 'settings');
            return res.json({ ok: true });
        }
        if (act === 'restart') { await userbot.start(); return res.json({ ok: true, ...userbot.status() }); }
        if (act === 'check') { const r = await userbot.check(); if (r.error) return res.status(400).json({ error: r.error }); return res.json({ ok: true, ...r }); }
        if (act === 'off') { await userbot.logout(); audit(req.admin.name, 'Userbot: uzdi', '', 'settings'); return res.json({ ok: true }); }
        res.status(400).json({ error: "Noma'lum amal" });
    }));

    // ── 🎓 Universitetlar: ro'yxatdan o'tish tugmalari, "Boshqa" so'rovlari, statistika, havolalar ──
    const DAY_MS = 24 * 3600 * 1000;
    r.get('/universities', h((req, res) => {
        const db = getDb();
        const users = Object.entries(db.users || {}).filter(([id, u]) => /^\d+$/.test(id) && u?.isRegistered);
        const weekly = leaderboard ? leaderboard.totalsFor('weekly') : {};
        const tests = library ? library.allTests().filter((t) => !t.builtin && !t.isPrivate) : [];
        const paidUsers = new Set((payments ? payments.getPays() : []).filter((p) => p.status === 'paid').map((p) => String(p.userId)));
        // Universitet bo'yicha statistika
        const byKey = {};
        for (const [id, u] of users) {
            const key = onboarding.univKeyOf(u) || 'none';
            const g = (byKey[key] ||= { key, name: u.univ || u.universityRaw || "Ko'rsatilmagan", pending: u.univStatus === 'pending', users: 0, new7d: 0, active7d: 0, premium: 0, payers: 0, tests: 0 });
            g.users++;
            if ((u.registeredAt || u.createdAt || 0) > now() - 7 * DAY_MS) g.new7d++;
            if ((weekly[id] || 0) > 0) g.active7d++;
            if (isVip(id, u)) g.premium++;
            if (paidUsers.has(id)) g.payers++;
        }
        for (const t of tests) if (byKey[t.univKey]) byKey[t.univKey].tests++;
        // Havola/reklama manbalari
        const bySource = {};
        for (const [id, u] of users) {
            const src = u.source || "to'g'ridan-to'g'ri";
            const g = (bySource[src] ||= { source: src, users: 0, payers: 0 });
            g.users++;
            if (paidUsers.has(id)) g.payers++;
        }
        const bot = d.bot?.botInfo?.username || '';
        const buttons = onboarding.univButtons().map((b) => ({ ...b, users: byKey[`id:${b.id}`]?.users || 0, tests: byKey[`id:${b.id}`]?.tests || 0, link: bot ? `https://t.me/${bot}?start=u_${b.id}` : `?start=u_${b.id}` }));
        res.json({
            buttons, requests: onboarding.listUniversityRequests(),
            stats: Object.values(byKey).sort((a, b) => b.users - a.users),
            sources: Object.values(bySource).sort((a, b) => b.users - a.users),
            known: onboarding.allUniversities().map((x) => ({ id: x.id, name: x.name })),
            totalUsers: users.length, botUsername: bot,
        });
    }));
    // Tugmalar ro'yxatini saqlash: [{ id, label }] — id bo'lmasa yangi universitet yaratiladi
    r.put('/universities/buttons', h((req, res) => {
        const list = Array.isArray(req.body?.buttons) ? req.body.buttons : null;
        if (!list || !list.length || list.length > 12) return res.status(400).json({ error: "1 tadan 12 tagacha tugma bo'lsin" });
        const cfg = getConfig();
        const known = new Set(onboarding.allUniversities().map((x) => x.id));
        const out = [];
        for (const b of list) {
            const label = String(b.label || '').trim().slice(0, 40);
            if (!label) return res.status(400).json({ error: "Tugma nomi bo'sh bo'lmasin" });
            let id = String(b.id || '').trim();
            if (!id || !known.has(id)) {
                id = id && /^[a-z0-9_]{2,30}$/.test(id) ? id : `c_${crypto.createHash('sha1').update(label.toLowerCase()).digest('hex').slice(0, 8)}`;
                cfg.customUniversities ||= [];
                if (!cfg.customUniversities.some((x) => x.id === id)) cfg.customUniversities.push({ id, name: label, region: null, alias: label.toLowerCase() });
            }
            if (!out.some((x) => x.id === id)) out.push({ id, label });
        }
        cfg.univButtons = out;
        saveConfig(cfg);
        audit(req.admin.name, "Universitet tugmalarini o'zgartirdi", out.map((x) => x.label).join(', '), 'settings');
        res.json({ ok: true, buttons: out });
    }));
    // "Boshqa" so'rovini hal qilish: merge (univId) | new (label, addButton) | ignore
    r.post('/universities/requests/resolve', h((req, res) => {
        const { key, action, univId, label, addButton } = req.body || {};
        if (!key || !['merge', 'new', 'ignore'].includes(action)) return res.status(400).json({ error: "Noto'g'ri so'rov" });
        const out = onboarding.resolveUniversityRequest(String(key), { action, univId, label, addButton: !!addButton });
        if (!out) return res.status(404).json({ error: 'Universitet topilmadi' });
        audit(req.admin.name, { merge: 'Universitetni birlashtirdi', new: "Universitet qo'shdi", ignore: "So'rovni e'tiborsiz qoldirdi" }[action], `${key}${out.target ? ` → ${out.target.name}` : ''} (${out.users} talaba)`, 'settings');
        res.json({ ok: true, ...out });
    }));

    r.post('/vip-price', h((req, res) => {
        const price = parseInt(req.body.price);
        if (!(price >= 1000)) return res.status(400).json({ error: "Narx kamida 1000 so'm" });
        const cfg = getConfig(); const old = cfg.vipPrice; cfg.vipPrice = price; saveConfig(cfg);
        audit(req.admin.name, "VIP narxini o'zgartirdi", `${old} → ${price} so'm`, 'settings');
        res.json({ ok: true });
    }));

    // ── 💵 Anthropic balansi (Console'dagi API hisob) ─────────
    // Anthropic balansni oddiy API kalit orqali bermaydi, shuning uchun: admin to'ldirganini yozadi,
    // bot esa har bir AI so'rovning taxminiy narxini (ai_spent.json) ayiradi. "Tenglashtirish" — Console'dagi
    // haqiqiy qoldiqni kiritib, hisobni to'g'rilash.
    const balPath = file('ai_balance.json');
    const spentTotal = () => Number(readJSON(file('ai_spent.json'), { totalUsd: 0 })?.totalUsd) || 0;
    function aiBalance() {
        const entries = readJSON(balPath, []) || [];
        if (!entries.length) return { configured: false, entries: [], remainingUsd: null };
        let baseIdx = -1;
        entries.forEach((e, i) => { if (e.type === 'set') baseIdx = i; });
        const base = baseIdx >= 0 ? entries[baseIdx] : { amountUsd: 0, spentAt: entries[0].spentAt };
        const added = entries.slice(baseIdx + 1).filter((e) => e.type === 'topup').reduce((s, e) => s + e.amountUsd, 0);
        const spentSince = Math.max(0, spentTotal() - (base.spentAt || 0));
        const remainingUsd = base.amountUsd + added - spentSince;
        // Oxirgi 7 kundagi o'rtacha kunlik sarf → taxminan necha kunga yetadi
        const weekAgo = now() - 7 * DAY;
        const week = aiUsage().filter((e) => e.ts > weekAgo).reduce((s, e) => s + (e.costUsd || 0), 0);
        const perDay = week / 7;
        const lastTopup = [...entries].reverse().find((e) => e.type === 'topup') || null;
        return {
            configured: true, remainingUsd, spentSinceUsd: spentSince, perDayUsd: perDay, daysLeft: perDay > 0 ? Math.max(0, remainingUsd) / perDay : null,
            totalTopupsUsd: entries.filter((e) => e.type === 'topup').reduce((s, e) => s + e.amountUsd, 0),
            lastTopup, entries: [...entries].reverse().slice(0, 30),
        };
    }
    r.get('/ai-balance', h((req, res) => res.json(aiBalance())));
    r.post('/ai-balance', h((req, res) => {
        const type = req.body?.type === 'set' ? 'set' : 'topup';
        const amountUsd = Math.round(Number(req.body?.amountUsd) * 100) / 100;
        if (!(amountUsd >= 0) || amountUsd > 10000 || (type === 'topup' && amountUsd <= 0)) return res.status(400).json({ error: "Summani to'g'ri kiriting ($)" });
        const at = req.body?.date ? new Date(req.body.date).getTime() || now() : now();
        const entries = readJSON(balPath, []) || [];
        entries.push({ id: rid(5), type, amountUsd, at, note: String(req.body?.note || '').slice(0, 100), spentAt: spentTotal(), by: req.admin.name });
        entries.sort((a, b) => a.at - b.at);
        writeJSON(balPath, entries);
        lowBalanceWarned = false;
        audit(req.admin.name, type === 'set' ? "Anthropic balansini tenglashtirdi" : "Anthropic balansini to'ldirdi", `$${amountUsd}`, 'settings');
        res.json({ ok: true, ...aiBalance() });
    }));
    r.delete('/ai-balance/:id', h((req, res) => {
        const entries = (readJSON(balPath, []) || []).filter((e) => e.id !== req.params.id);
        writeJSON(balPath, entries);
        res.json({ ok: true, ...aiBalance() });
    }));
    // Balans $1 dan kam qolsa — adminga bir marta Telegram xabari
    let lowBalanceWarned = false;
    setInterval(() => {
        try {
            const b = aiBalance();
            if (!b.configured || lowBalanceWarned || b.remainingUsd >= 1) return;
            lowBalanceWarned = true;
            send(ADMIN_ID, `⚠️ <b>Anthropic balansi kam qoldi:</b> ~$${Math.max(0, b.remainingUsd).toFixed(2)}\n\nconsole.anthropic.com → Billing'da to'ldiring, keyin admin panel → Moliya va AI → "To'ldirdim" ni bosing. Balans tugasa AI to'xtaydi (testlar ishlayveradi).`).catch(() => {});
        } catch { /* ignore */ }
    }, 30 * 60 * 1000).unref?.();

    // ── Moliya va AI ─────────────────────────────────────────
    r.get('/finance', h((req, res) => {
        const all = allPayments();
        const usage = aiUsage();
        const months = [];
        for (let i = 11; i >= 0; i--) {
            const dt = new Date(); dt.setDate(1); dt.setMonth(dt.getMonth() - i);
            months.push(dt.toISOString().slice(0, 7));
        }
        const names = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
        const series = months.map((m) => ({
            month: names[parseInt(m.slice(5, 7)) - 1],
            key: m,
            revenue: revenueOf(all, m),
            aiCostUsd: usage.filter((e) => monthKey(e.ts) === m).reduce((s, e) => s + (e.costUsd || 0), 0),
        }));
        const m = monthKey(now());
        const byTask = {};
        usage.filter((e) => monthKey(e.ts) === m).forEach((e) => {
            const k = `${e.task}|${e.model}`;
            byTask[k] ||= { task: e.task, model: e.model, requests: 0, costUsd: 0 };
            byTask[k].requests++; byTask[k].costUsd += e.costUsd || 0;
        });
        res.json({
            series,
            aiByTask: Object.values(byTask).sort((a, b) => b.costUsd - a.costUsd),
            aiCostMonth: aiCostThisMonth(),
            aiBudget: monthlyBudget(),
            aiEnabled: ai.isEnabled(),
            recentPayments: all.slice(0, 15),
            activeVips: Object.entries(getDb().users).filter(([id, u]) => /^\d+$/.test(id) && isPrem(id, u)).length,
            prices: payments ? { week: payments.settings().priceWeek, month: payments.settings().priceMonth } : null,
        });
    }));

    // ── 📚 Test kutubxonasi ─────────────────────────────────
    const testRow = (t, db = getDb()) => {
        const qs = t.hashes.map((h2) => bank.toQuestion(h2)).filter(Boolean);
        const owner = t.ownerId ? db.users[t.ownerId] : null;
        return {
            id: t.id, title: t.title, builtin: !!t.builtin, isPrivate: !!t.isPrivate, hiddenTest: !!t.hiddenTest, ownerId: t.ownerId, ownerName: owner?.name || (t.builtin ? 'Admin' : ''),
            univ: owner ? (owner.univ || owner.universityRaw || '') : '', questions: qs.length, unanswered: qs.filter((q) => !q.a).length, ai: qs.filter((q) => q.source === 'ai').length,
            hidden: qs.filter((q) => q.hidden).length, users: library.usersCount(t.id), createdAt: t.createdAt, updatedAt: t.updatedAt,
        };
    };
    r.get('/library', h((req, res) => {
        const q = String(req.query.q || '').toLowerCase().trim();
        const db = getDb();
        let list = library.allTests().map((t) => testRow(t, db));
        const counts = { all: list.length, public: list.filter((t) => !t.isPrivate).length, private: list.filter((t) => t.isPrivate).length, unanswered: list.filter((t) => t.unanswered > 0).length };
        const tab = req.query.tab || 'all';
        if (tab === 'public') list = list.filter((t) => !t.isPrivate);
        if (tab === 'private') list = list.filter((t) => t.isPrivate);
        if (tab === 'unanswered') list = list.filter((t) => t.unanswered > 0);
        if (q) list = list.filter((t) => t.title.toLowerCase().includes(q) || t.ownerName.toLowerCase().includes(q) || t.univ.toLowerCase().includes(q) || t.id === q);
        list.sort((a, b) => Number(b.builtin) - Number(a.builtin) || b.createdAt - a.createdAt);
        res.json({ tests: list.slice(0, 300), counts, bank: bank.stats() });
    }));
    r.get('/library/:id', h((req, res) => {
        const t = library.getTest(req.params.id);
        if (!t) return res.status(404).json({ error: 'Test topilmadi' });
        const page = Math.max(0, parseInt(req.query.page) || 0), per = 30;
        const q = String(req.query.q || '').toLowerCase().trim();
        const filter = req.query.filter || 'all';
        let qs = t.hashes.map((h2) => { const x = bank.toQuestion(h2); const e = bank.get(h2); return x && { ...x, reports: e?.reports || 0 }; }).filter(Boolean);
        if (filter === 'unanswered') qs = qs.filter((x) => !x.a);
        if (filter === 'ai') qs = qs.filter((x) => x.source === 'ai');
        if (filter === 'hidden') qs = qs.filter((x) => x.hidden);
        if (q) qs = qs.filter((x) => x.q.toLowerCase().includes(q));
        res.json({ test: testRow(t), total: qs.length, page, per, questions: qs.slice(page * per, page * per + per).map((x) => ({ hash: x._id, q: x.q, options: x.options, correctIndex: x.a ? x.options.indexOf(x.a) : null, source: x.source, hidden: x.hidden, reports: x.reports })) });
    }));
    r.put('/library/:id', h((req, res) => {
        const t = library.getTest(req.params.id);
        if (!t) return res.status(404).json({ error: 'Test topilmadi' });
        const patch = {};
        if (typeof req.body.title === 'string' && req.body.title.trim()) patch.title = req.body.title.trim().slice(0, 80);
        if (typeof req.body.isPrivate === 'boolean') patch.isPrivate = req.body.isPrivate;
        // hiddenTest: kutubxonada boshqalarga moslashtirilmaydi (findMatch) — kabinetdagilar ishlatishda davom etadi
        if (typeof req.body.hiddenTest === 'boolean') patch.hiddenTest = req.body.hiddenTest;
        library.updateTest(t.id, patch);
        audit(req.admin.name, 'Testni tahrirladi', `${t.title} → ${JSON.stringify(patch)}`, 'content');
        res.json({ ok: true, test: testRow(library.getTest(t.id)) });
    }));
    r.delete('/library/:id', h((req, res) => {
        const t = library.getTest(req.params.id);
        if (!t) return res.status(404).json({ error: 'Test topilmadi' });
        if (t.builtin) return res.status(400).json({ error: "Tayyor (admin) fanni o'chirib bo'lmaydi" });
        library.deleteTest(t.id);
        audit(req.admin.name, "Testni o'chirdi", `${t.title} (${t.hashes.length} savol)`, 'content');
        res.json({ ok: true });
    }));
    r.post('/library/:id/remove-question', h((req, res) => {
        const t = library.getTest(req.params.id);
        if (!t) return res.status(404).json({ error: 'Test topilmadi' });
        library.updateTest(t.id, { hashes: t.hashes.filter((x) => x !== req.body.hash) });
        audit(req.admin.name, 'Testdan savolni olib tashladi', t.title, 'content');
        res.json({ ok: true });
    }));
    // ── Savollar banki: tahrirlash, shikoyatlar ─────────────
    r.put('/questions/:hash', h((req, res) => {
        const { q, options, correctIndex } = req.body || {};
        const out = bank.edit(req.params.hash, { q, options, correctIndex: correctIndex === null ? null : Number.isInteger(correctIndex) ? correctIndex : undefined });
        if (!out) return res.status(404).json({ error: 'Savol topilmadi' });
        bank.flush?.();
        audit(req.admin.name, 'Savolni tahrirladi', out.q.slice(0, 80), 'content');
        res.json({ ok: true, question: out });
    }));
    r.post('/questions/:hash/hidden', h((req, res) => {
        if (!bank.setHidden(req.params.hash, !!req.body.hidden)) return res.status(404).json({ error: 'Savol topilmadi' });
        audit(req.admin.name, req.body.hidden ? 'Savolni yashirdi' : 'Savolni qaytardi', req.params.hash.slice(0, 10), 'content');
        res.json({ ok: true });
    }));
    r.get('/questions/reported', h((req, res) => {
        const titles = Object.fromEntries(library.allTests().map((t) => [t.id, t.title]));
        const list = bank.reported().map((x) => ({ hash: x._id, q: x.q, options: x.options, correctIndex: x.a ? x.options.indexOf(x.a) : null, source: x.source, reports: x.reports, hidden: x.hidden, resolved: x.resolved, tests: x.tests.map((id) => titles[id]).filter(Boolean).slice(0, 3) }));
        res.json({ open: list.filter((x) => !x.resolved), resolved: list.filter((x) => x.resolved).slice(0, 50) });
    }));
    r.post('/questions/:hash/resolve', h((req, res) => {
        const { correctIndex, hidden } = req.body || {};
        if (Number.isInteger(correctIndex)) bank.edit(req.params.hash, { correctIndex });
        if (!bank.resolveReport(req.params.hash, { hidden: typeof hidden === 'boolean' ? hidden : undefined })) return res.status(404).json({ error: 'Savol topilmadi' });
        bank.flush?.();
        audit(req.admin.name, "Shikoyatni ko'rib chiqdi", `${req.params.hash.slice(0, 10)}${Number.isInteger(correctIndex) ? ' · javob tuzatildi' : ''}${hidden === false ? ' · qaytarildi' : hidden === true ? ' · yashirildi' : ''}`, 'content');
        res.json({ ok: true });
    }));
    // ── 🤖 AI navbati ────────────────────────────────────────
    r.get('/ai-queue', h((req, res) => {
        const st = aiQueue ? aiQueue.status() : { jobs: [], questions: 0 };
        res.json({ ...st, aiCostMonth: aiCostThisMonth(), aiBudget: monthlyBudget() });
    }));
    r.post('/ai-queue/run', h((req, res) => {
        if (!aiQueue) return res.status(400).json({ error: "Navbat yo'q" });
        if (!ai.isEnabled()) return res.status(400).json({ error: "AI o'chiq (ANTHROPIC_API_KEY yo'q)" });
        aiQueue.run();
        audit(req.admin.name, 'AI navbatini ishga tushirdi', '', 'settings');
        res.json({ ok: true });
    }));

    // ── Xabar tarqatish ──────────────────────────────────────
    r.get('/broadcasts', h((req, res) => {
        const db = getDb();
        const univs = [...new Set(Object.values(db.users).map((u) => u.univ).filter(Boolean))].sort();
        const segments = ['all', 'vip', 'nonvip', 'expiring', 'notests', 'inactive'].map((id) => ({ id, label: segmentLabel(id), count: segmentIds(id).length }));
        const allUnivs = [...new Set([...univs, ...Object.values(db.users).map((u) => u.universityRaw).filter(Boolean)])].sort();
        const sources = [...new Set(Object.entries(db.users).filter(([id]) => /^\d+$/.test(id)).map(([, u]) => u.source || 'direct'))].sort();
        res.json({ broadcasts: broadcastsDb.get().slice(0, 50), segments, universities: allUnivs.map((u) => ({ name: u, count: segmentIds('univ', u).length })), sources: sources.map((s) => ({ name: s, count: segmentIds('source', s).length })) });
    }));
    r.post('/broadcasts', h((req, res) => {
        const text = String(req.body.text || '').trim();
        if (!text) return res.status(400).json({ error: "Xabar bo'sh" });
        if (text.length > 4000) return res.status(400).json({ error: 'Xabar 4000 belgidan oshmasin' });
        const at = req.body.scheduleAt ? new Date(req.body.scheduleAt).getTime() : null;
        const b = { id: rid(5), text, segment: req.body.segment || 'all', univ: req.body.univ || null, label: segmentLabel(req.body.segment, req.body.univ), status: at && at > now() ? 'scheduled' : 'queued', at: at || now(), createdAt: now(), by: req.admin.name };
        const list = broadcastsDb.get(); list.unshift(b); broadcastsDb.set(list.slice(0, 200));
        audit(req.admin.name, b.status === 'scheduled' ? 'Xabarni rejalashtirdi' : 'Xabar tarqatdi', `${b.label} · ${segmentIds(b.segment, b.univ).length} kishi`, 'broadcast');
        if (b.status === 'queued') setImmediate(() => runBroadcast(b.id));
        res.json({ ok: true, broadcast: b });
    }));
    r.delete('/broadcasts/:id', h((req, res) => {
        const list = broadcastsDb.get();
        const b = list.find((x) => x.id === req.params.id);
        if (!b || b.status !== 'scheduled') return res.status(400).json({ error: 'Faqat rejalashtirilganni bekor qilish mumkin' });
        b.status = 'cancelled'; broadcastsDb.set(list);
        res.json({ ok: true });
    }));

    // ── Majburiy kanallar ────────────────────────────────────
    r.get('/channels', h(async (req, res) => {
        const list = getRequiredChannels();
        const out = await Promise.all(list.map(async (c, i) => {
            let members = null;
            if (c.id && String(c.id).match(/^(@|-?\d)/)) members = await bot.telegram.getChatMembersCount(c.id).catch(() => null);
            return { ...c, idx: i, members };
        }));
        res.json({ channels: out });
    }));
    r.post('/channels', h(async (req, res) => {
        const parsed = parseChannelInput(req.body.input);
        if (!parsed) return res.status(400).json({ error: "Kanal havolasi yoki @username noto'g'ri" });
        const type = req.body.type === 'link' ? 'link' : 'verify';
        let name = String(req.body.name || '').trim() || parsed.name;
        let link = parsed.link;
        let warning = null;
        if (parsed.id) {
            try { const chat = await bot.telegram.getChat(parsed.id); if (!req.body.name && chat?.title) name = chat.title; if (chat?.username) link = `https://t.me/${chat.username}`; }
            catch { if (type === 'verify') warning = "Bot kanalga ulana olmadi. Tekshiruv ishlashi uchun botni kanalga admin qiling."; }
        }
        if (type === 'verify' && !parsed.id) return res.status(400).json({ error: "Maxfiy havolali kanalni tekshirib bo'lmaydi — @username yoki -100... ID kiriting yoki 'faqat link' turini tanlang" });
        const chs = getRequiredChannels();
        chs.push({ id: parsed.id || link, name: name || 'Kanal', link: link || (parsed.id ? `https://t.me/${String(parsed.id).replace('@', '')}` : ''), type });
        saveRequiredChannels(chs);
        audit(req.admin.name, "Kanal qo'shdi", `${name} (${type === 'link' ? 'faqat link' : 'tekshiriladi'})`, 'channel');
        res.json({ ok: true, warning });
    }));
    r.delete('/channels/:idx', h((req, res) => {
        const chs = getRequiredChannels();
        const i = parseInt(req.params.idx);
        if (!chs[i]) return res.status(404).json({ error: 'topilmadi' });
        const [removed] = chs.splice(i, 1);
        saveRequiredChannels(chs);
        audit(req.admin.name, "Kanalni o'chirdi", removed.name, 'channel');
        res.json({ ok: true });
    }));

    // ── Railway importi ──────────────────────────────────────
    r.get('/import', h(async (req, res) => res.json(await importPreview())));
    r.post('/import/merge', h(async (req, res) => {
        if (String(req.admin.id) !== String(ADMIN_ID)) return res.status(403).json({ error: 'Faqat bosh admin' });
        res.json({ ok: true, report: await importMerge(req.admin.id) });
    }));

    // ── Faoliyat logi ────────────────────────────────────────
    r.get('/activity', h((req, res) => res.json({ log: auditDb.get().slice(0, 300) })));

    // ── Sozlamalar ───────────────────────────────────────────
    r.get('/settings', h((req, res) => {
        const db = getDb();
        const s = aiSettings();
        res.json({
            isMaintenance: !!db.settings?.isMaintenance, isPaidMode: getPaidMode(), turboMode: !!db.settings?.turboMode,
            timeLimit: botSettings.timeLimit || 30, vipPrice: getConfig().vipPrice || 10000,
            ai: {
                enabled: ai.isEnabled(),
                models: { extract: ai.modelFor('extract'), solve: ai.modelFor('solve'), explain: ai.modelFor('explain') },
                limits: Object.fromEntries(d.LIMIT_KEYS.map((k) => [k, d.LIMITS[k]])),
                monthlyBudgetUsd: monthlyBudget(),
                costMonth: aiCostThisMonth(),
            },
            admins: [...ADMIN_IDS],
        });
    }));
    const MODEL_IDS = new Set(Object.keys(ai.PRICES));
    r.put('/settings', h((req, res) => {
        const b = req.body || {};
        const db = getDb(); db.settings ||= {};
        const changes = [];
        if (typeof b.isMaintenance === 'boolean' && b.isMaintenance !== !!db.settings.isMaintenance) { db.settings.isMaintenance = b.isMaintenance; changes.push(b.isMaintenance ? "Botni to'xtatdi" : 'Botni yoqdi'); }
        if (typeof b.turboMode === 'boolean' && b.turboMode !== !!db.settings.turboMode) { db.settings.turboMode = b.turboMode; changes.push(`Turbo: ${b.turboMode ? 'yoqildi' : "o'chirildi"}`); }
        saveDb(db);
        const st = getSettings();
        if (typeof b.isPaidMode === 'boolean' && b.isPaidMode !== getPaidMode()) { setPaidMode(b.isPaidMode); st.isPaidMode = b.isPaidMode; changes.push(b.isPaidMode ? 'Pullik rejim' : 'Bepul rejim'); }
        if (b.timeLimit !== undefined) { const t = parseInt(b.timeLimit); if (t >= 5 && t <= 300 && t !== botSettings.timeLimit) { botSettings.timeLimit = t; st.timeLimit = t; changes.push(`Savol vaqti: ${t}s`); } }
        if (b.ai) {
            st.ai ||= {};
            if (b.ai.models) { st.ai.models ||= {}; for (const [k, v] of Object.entries(b.ai.models)) if (['extract', 'solve', 'explain'].includes(k) && MODEL_IDS.has(v)) st.ai.models[k] = v; changes.push('AI modellari'); }
            if (b.ai.limits) { st.ai.limits ||= {}; for (const [k, v] of Object.entries(b.ai.limits)) if (d.LIMIT_KEYS.includes(k) && Number(v) >= 0) st.ai.limits[k] = Number(v); changes.push('AI limitlari'); }
            if (b.ai.monthlyBudgetUsd !== undefined && Number(b.ai.monthlyBudgetUsd) > 0) { st.ai.monthlyBudgetUsd = Number(b.ai.monthlyBudgetUsd); changes.push(`AI budjet: $${st.ai.monthlyBudgetUsd}`); }
        }
        saveSettings(st);
        Object.assign(botSettings, st); // xotiradagi nusxa ham yangilansin
        if (changes.length) audit(req.admin.name, "Sozlamalarni o'zgartirdi", changes.join(', '), 'settings');
        res.json({ ok: true, changes });
    }));
    r.post('/danger/:action', h(async (req, res) => {
        const action = req.params.action;
        const db = getDb();
        if (action === 'clear-rating') {
            Object.values(db.users).forEach((u) => { u.score = 0; u.totalTests = 0; u.totalCorrect = 0; u.totalWrong = 0; u.subjects = {}; });
            saveDb(db);
            const wu = getWebUsers(); Object.values(wu).forEach((u) => { u.score = 0; u.totalTests = 0; u.totalCorrect = 0; u.totalWrong = 0; u.subjects = {}; }); saveWebUsers(wu);
            const ws = getWebScores(); Object.values(ws).forEach((u) => { u.score = 0; u.totalTests = 0; u.totalCorrect = 0; u.totalWrong = 0; }); saveWebScores(ws);
            audit(req.admin.name, 'Reytingni tozaladi', '', 'settings');
            return res.json({ ok: true, message: 'Reyting tozalandi' });
        }
        if (action === 'clear-expired-vip') {
            let n = 0;
            const keep = [];
            for (const [id, u] of Object.entries(db.users)) if (u.isVip && u.vipEnd && u.vipEnd < now()) { u.isVip = false; n++; } else if (isVip(id, u)) keep.push(Number(id));
            saveDb(db);
            const before = getVipUsers().length;
            setVipUsers(getVipUsers().filter((v) => { const u = db.users[v]; return !(u?.vipEnd && u.vipEnd < now()); }));
            saveVip();
            audit(req.admin.name, "Muddati o'tgan VIP'larni tozaladi", `${n + Math.max(0, before - getVipUsers().length)} ta`, 'vip');
            return res.json({ ok: true, message: `${n} ta muddati o'tgan VIP tozalandi` });
        }
        res.status(400).json({ error: "Noma'lum amal" });
    }));

    // Boshqa API'lar uchun: Bearer token → admin id (yoki null)
    function sessionAdmin(token) {
        const s = token && sessionsDb.get()[token];
        if (!s || s.exp < now() || !isPanelAdmin(s.adminId)) return null;
        return s.adminId;
    }

    return { router: r, sessionAdmin, recordPayment, decidePayment, recordReport, closeReportsOf, persistSubject, giveVip, removeVip, setBlock, audit, isPanelAdmin };
};
