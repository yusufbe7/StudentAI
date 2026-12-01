'use strict';
// ============================================================
// ⭐ PREMIUM VA TO'LOVLAR
//  • Tariflar: hafta / oy. Narx, karta, egasi, bepul limitlar — settings.json → premium (admin paneldan)
//  • Noyob summa: base + suffix (suffix_min..suffix_max). Pending yoki oxirgi 24 soatda ishlatilgan summa berilmaydi.
//    Bitta jarayonda sinxron tanlanadi va darhol yoziladi — bir summa ikki kishiga tushmaydi
//    (Postgres'da buni uniq_pending_amount indeksi ta'minlaydi, docs/schema.sql).
//  • Bitta foydalanuvchida bitta faol to'lov: qayta "Premium" bosilsa mavjudi ko'rsatiladi
//  • Tasdiq: userbot (CardXabar xabari) → summa bo'yicha avtomatik. Kelmasa → chek skrinshoti → admin
//  • Fon vazifalari (5 daqiqa): muddati o'tganlar expired; premium tugashiga 1 kun qolganda eslatma
//  • pending_test_id: paywall'da ko'rilgan test to'lovdan keyin avtomatik kabinetga qo'shiladi
// Ma'lumot: <DATA_DIR>/premium_payments.json, unmatched_payments.json
// ============================================================

const path = require('path');
const crypto = require('crypto');
const cron = require('node-cron');
const { Markup } = require('telegraf');
const i18n = require('./i18n');

const DAY = 24 * 3600 * 1000;
const DEFAULTS = {
    cardNumber: '', cardOwner: '', priceWeek: 10000, priceMonth: 30000, freeQuestions: 100, freeUploads: 1,
    suffixMin: 11, suffixMax: 99, ttlMin: 30, maxQuestionsPerFile: 1000, dailyUploadCap: 20,
    // Universitetida birinchi bo'lib umumiy test yuklaganga bepul Premium (kun) va testdagi minimal savollar soni
    firstUploadPremiumDays: 7, firstUploadMinQuestions: 20,
};
const PLAN_DAYS = { week: 7, month: 30 };
// CardXabar: "Perevod na kartu ... ➕ 10 056.00 UZS"
// Kirim belgisi: ➕ (ba'zan U+FE0F bilan) yoki "+"; summa bo'shliqlar bilan: "8 097.00 UZS"
const AMOUNT_RE = /(?:➕\uFE0F?|\+)\s*(\d[\d\s]*)(?:[.,]\d{1,2})?\s*(?:UZS|so['ʻ’]?m|сум)/i;
const MSG_KEYWORD = process.env.CARD_MSG_KEYWORD || 'Perevod na kartu';

i18n.add({
    uz: {
        prem_title: "⭐ <b>Premium</b>\n• Barcha savollar ochiq\n• Cheksiz test yuklash{status}",
        prem_status_on: '\n\n✅ Premium faol: <b>{date}</b> gacha. Uzaytirish mumkin:',
        btn_week: '📅 1 hafta — {price} so\'m', btn_month: '🗓 1 oy — {price} so\'m',
        pay_card: "💳 Karta: <code>{card}</code>\n👤 Egasi: {owner}\n\n💰 Summa: <code>{amount}</code> so'm\n⚠️ Aynan <b>{amountFmt} so'm</b> o'tkazing — shu summa orqali to'lovingiz avtomatik topiladi.\n⏳ {min} daqiqa ichida ({until} gacha)\n\n👆 Karta raqami yoki summa ustiga bossangiz, nusxalanadi. To'lov kelishi bilan Premium avtomatik yoqiladi.",
        pay_existing: "ℹ️ Sizda faol to'lov bor — yangi summa yaratilmadi.\n\n",
        btn_paid: "✅ To'ladim", btn_pay_cancel: '❌ Bekor qilish',
        pay_not_configured: "⚠️ To'lov hozircha sozlanmagan. Birozdan keyin urinib ko'ring.",
        pay_checking: "⏳ Tekshirilmoqda... To'lov odatda 2–3 daqiqada tasdiqlanadi.",
        pay_ask_receipt: "🧾 To'lov hali tasdiqlanmadi. Chek <b>skrinshotini</b> yuboring — admin qo'lda tekshiradi.",
        pay_receipt_ok: '✅ Chek qabul qilindi. Admin tekshirgach xabar beramiz.',
        pay_done: "✅ To'lov qabul qilindi! Premium <b>{date}</b> gacha faol. 🎉",
        pay_test_linked: "📚 Test kabinetingizga qo'shildi! Barcha savollar ochiq.",
        pay_rejected: "❌ To'lov tasdiqlanmadi. Savollar bo'lsa admin bilan bog'laning.",
        pay_cancelled: "❌ To'lov bekor qilindi.",
        pay_expired: "⌛ To'lov muddati tugadi. Qaytadan ⭐ Premium tugmasini bosing.",
        prem_ending: '⏰ Premiumingiz ertaga tugaydi.', btn_extend: '🔄 Uzaytirish',
    },
    ru: {
        prem_title: '⭐ <b>Премиум</b>\n• Все вопросы открыты\n• Безлимитная загрузка тестов{status}',
        prem_status_on: '\n\n✅ Премиум активен до <b>{date}</b>. Можно продлить:',
        btn_week: '📅 1 неделя — {price} сум', btn_month: '🗓 1 месяц — {price} сум',
        pay_card: '💳 Карта: <code>{card}</code>\n👤 Владелец: {owner}\n\n💰 Сумма: <code>{amount}</code> сум\n⚠️ Переведите ровно <b>{amountFmt} сум</b> — по этой сумме оплата находится автоматически.\n⏳ В течение {min} минут (до {until})\n\n👆 Нажмите на номер карты или сумму — они скопируются. Премиум включится автоматически.',
        pay_existing: 'ℹ️ У вас уже есть активная оплата — новая сумма не создана.\n\n',
        btn_paid: '✅ Я оплатил', btn_pay_cancel: '❌ Отмена',
        pay_not_configured: '⚠️ Оплата пока не настроена. Попробуйте позже.',
        pay_checking: '⏳ Проверяем... Обычно оплата подтверждается за 2–3 минуты.',
        pay_ask_receipt: '🧾 Оплата ещё не подтверждена. Отправьте <b>скриншот</b> чека — админ проверит вручную.',
        pay_receipt_ok: '✅ Чек получен. Сообщим после проверки.',
        pay_done: '✅ Оплата получена! Премиум активен до <b>{date}</b>. 🎉',
        pay_test_linked: '📚 Тест добавлен в кабинет! Все вопросы открыты.',
        pay_rejected: '❌ Оплата не подтверждена. По вопросам обратитесь к админу.',
        pay_cancelled: '❌ Оплата отменена.',
        pay_expired: '⌛ Время оплаты истекло. Нажмите ⭐ Премиум ещё раз.',
        prem_ending: '⏰ Ваш премиум заканчивается завтра.', btn_extend: '🔄 Продлить',
    },
});

const fmtSum = (n) => Number(n).toLocaleString('ru-RU').replace(/,/g, ' ').replace(/ /g, ' ');
const fmtDate = (ts) => (ts === Infinity ? '∞' : new Date(ts + 5 * 3600 * 1000).toISOString().slice(0, 10).split('-').reverse().join('.'));
const fmtTime = (ts) => new Date(ts + 5 * 3600 * 1000).toISOString().slice(11, 16);

module.exports = function createPayments(bot, deps) {
    const { DATA_DIR, getDb, saveDb, getSettings, saveSettings, readJSON, writeJSON, ADMIN_ID, esc, giveVip, getVipUsers, library, onTestLinked = () => {} } = deps;
    const L = (u) => u?.lang || 'uz';
    const T = (u, k, v) => i18n.t(L(u), k, v);
    const userOf = (id) => getDb().users[id];
    const tgFor = (u) => (u?.lang === 'uzc' ? i18n.wrapTelegram(bot.telegram) : bot.telegram);
    const sendTo = (uid, text, extra = {}) => tgFor(userOf(uid)).sendMessage(uid, text, { parse_mode: 'HTML', ...extra }).catch(() => {});

    // ─── Sozlamalar ────────────────────────────────────────────
    const settings = () => ({ ...DEFAULTS, ...(getSettings().premium || {}) });
    // Eski standart qo'shimcha (1–999) → yangi 11–99 (masalan 7 000 → 7 011 … 7 099)
    { const st = getSettings(); if (st.premium?.suffixMin === 1 && st.premium?.suffixMax === 999) { st.premium.suffixMin = 11; st.premium.suffixMax = 99; saveSettings(st); } }
    function updateSettings(patch) {
        const st = getSettings();
        const cur = { ...DEFAULTS, ...(st.premium || {}) };
        for (const k of Object.keys(DEFAULTS)) {
            if (patch[k] === undefined) continue;
            cur[k] = typeof DEFAULTS[k] === 'number' ? Math.max(0, Math.round(Number(patch[k]) || 0)) : String(patch[k]).trim();
        }
        if (cur.suffixMax <= cur.suffixMin) cur.suffixMax = cur.suffixMin + 1;
        st.premium = cur;
        saveSettings(st);
        return cur;
    }

    // ─── Premium holati: premium_until = vipEnd ────────────────
    function premiumUntil(uid) {
        const u = userOf(uid);
        if (u?.vipEnd && u.vipEnd > Date.now()) return u.vipEnd;
        // Eski (muddatsiz) VIP'lar
        if ((u?.isVip && !u.vipEnd) || getVipUsers().map(String).includes(String(uid))) return u?.vipEnd && u.vipEnd <= Date.now() ? null : Infinity;
        return null;
    }
    const isPremium = (uid) => !!premiumUntil(uid);
    async function extendPremium(uid, plan) {
        const days = PLAN_DAYS[plan] || 30;
        await giveVip(uid, days, { notify: false });
        return userOf(uid)?.vipEnd || Date.now() + days * DAY;
    }

    // ─── To'lovlar ombori ──────────────────────────────────────
    const payPath = path.join(DATA_DIR, 'premium_payments.json');
    const umPath = path.join(DATA_DIR, 'unmatched_payments.json');
    const getPays = () => readJSON(payPath, []);
    const savePays = (p) => writeJSON(payPath, p.slice(-20000));
    const getUnmatched = () => readJSON(umPath, []);
    const saveUnmatched = (p) => writeJSON(umPath, p.slice(-5000));

    const activeOf = (uid, pays = getPays()) => pays.find((p) => p.userId === String(uid) && p.status === 'pending' && p.expiresAt > Date.now()) || null;

    function pickAmount(base, pays) {
        const s = settings();
        const since = Date.now() - DAY;
        const busy = new Set(pays.filter((p) => p.status === 'pending' || p.status === 'manual_review' || p.createdAt > since).map((p) => p.uniqueAmount));
        const free = [];
        for (let x = s.suffixMin; x <= s.suffixMax; x++) if (!busy.has(base + x)) free.push(base + x);
        if (!free.length) return null;
        return free[crypto.randomInt(free.length)];
    }

    // Yangi to'lov yoki mavjud faol to'lov
    function createPayment(uid, plan, { pendingTestId = null } = {}) {
        const s = settings();
        if (!s.cardNumber) return { error: 'not_configured' };
        const pays = getPays();
        const existing = activeOf(uid, pays);
        if (existing) {
            if (pendingTestId && !existing.pendingTestId) { existing.pendingTestId = pendingTestId; savePays(pays); }
            return { payment: existing, existing: true };
        }
        const base = plan === 'week' ? s.priceWeek : s.priceMonth;
        const amount = pickAmount(base, pays);
        if (!amount) return { error: 'no_amount' };
        const p = {
            id: crypto.randomBytes(4).toString('hex'), userId: String(uid), plan, baseAmount: base, uniqueAmount: amount, status: 'pending',
            createdAt: Date.now(), expiresAt: Date.now() + s.ttlMin * 60 * 1000, paidAt: null, tgMessageId: null, rawMessage: null,
            screenshotFileId: null, pendingTestId: pendingTestId || null,
        };
        pays.push(p);
        savePays(pays);
        return { payment: p, existing: false };
    }

    async function markPaid(payId, { tgMessageId = null, rawMessage = null, by = 'auto' } = {}) {
        const pays = getPays();
        const p = pays.find((x) => x.id === payId);
        if (!p || p.status === 'paid') return null;
        p.status = 'paid'; p.paidAt = Date.now(); p.tgMessageId = tgMessageId; p.rawMessage = rawMessage; p.by = String(by);
        savePays(pays);
        const until = await extendPremium(p.userId, p.plan);
        const u = userOf(p.userId);
        await sendTo(p.userId, T(u, 'pay_done', { date: fmtDate(until) }));
        if (p.pendingTestId && library.getTest(p.pendingTestId)) {
            const r = library.link(p.userId, p.pendingTestId, { freeCount: settings().freeQuestions });
            if (r.linked) {
                onTestLinked(p.userId, p.pendingTestId);
                await sendTo(p.userId, T(u, 'pay_test_linked'), Markup.inlineKeyboard([[Markup.button.callback('⚡ Blitz (25)', `st:b:lt_${p.pendingTestId}`)]]));
            }
        }
        const db = getDb(); if (db.users[p.userId]) { delete db.users[p.userId].pendingTestId; delete db.users[p.userId].awaitReceiptFor; saveDb(db); }
        return { payment: p, until };
    }

    // ─── Userbot'dan kelgan bank xabari ────────────────────────
    async function handleBankMessage(text, tgMessageId) {
        if (!text) return { skipped: 'empty' };
        const m = text.match(AMOUNT_RE);
        if (!m) {
            // Kirim emas (chiqim ➖, balans, reklama). Kalit so'z bo'lsa-yu summa topilmasa — adminga
            if (text.includes(MSG_KEYWORD)) await bot.telegram.sendMessage(ADMIN_ID, `⚠️ <b>Bank xabari formati tanilmadi</b>\n\n<pre>${esc(text.slice(0, 1500))}</pre>`, { parse_mode: 'HTML' }).catch(() => {});
            return { skipped: 'no_income' };
        }
        const amount = parseInt(m[1].replace(/\D/g, ''), 10);
        // Boshqa kartaga kelgan pul hisoblanmasin: xabardagi "***4625" sozlamadagi karta oxiri bilan mos bo'lsin
        const last4 = String(settings().cardNumber || '').replace(/\D/g, '').slice(-4);
        const cm = text.match(/\*{2,}\s*(\d{4})/);
        if (last4.length === 4 && cm && cm[1] !== last4) return { otherCard: cm[1], amount };
        const id = tgMessageId ? String(tgMessageId) : null;
        // Bitta xabar ikki marta hisoblanmasin
        if (id && (getPays().some((p) => p.tgMessageId === id) || getUnmatched().some((x) => x.tgMessageId === id))) return { duplicate: true };
        const pays = getPays();
        const now = Date.now();
        // Noyob summa 24 soat davomida boshqa to'lovga berilmaydi (pickAmount) — shuning uchun muddati o'tgan
        // yoki bekor qilingan, lekin keyin to'langan to'lov ham xavfsiz topiladi
        const p = pays.filter((x) => x.uniqueAmount === amount && ['pending', 'expired', 'cancelled', 'manual_review'].includes(x.status) && x.createdAt > now - DAY)
            .sort((a, b) => b.createdAt - a.createdAt)[0];
        if (p) {
            await markPaid(p.id, { tgMessageId: id, rawMessage: text });
            return { paid: p.id, amount };
        }
        // Premium narxlariga yaqin bo'lmagan kirimlar (shaxsiy o'tkazmalar) admin'ni bezovta qilmasin
        const st = settings();
        if (amount < Math.min(st.priceWeek, st.priceMonth) || amount > Math.max(st.priceWeek, st.priceMonth) + st.suffixMax + 1000) return { ignored: 'range', amount };
        const um = { id: crypto.randomBytes(4).toString('hex'), amount, tgMessageId: id, rawMessage: text, createdAt: now, resolved: false };
        const list = getUnmatched(); list.push(um); saveUnmatched(list);
        // Kechikkan to'lov: shu summa bilan yaqinda muddati o'tgan to'lovlar — admin bir bosishda ulaydi
        const cands = pays.filter((x) => x.uniqueAmount === amount && ['expired', 'cancelled'].includes(x.status) && x.createdAt > now - 2 * DAY).slice(-3);
        const rows = cands.map((c) => [Markup.button.callback(`👤 ${userOf(c.userId)?.name || c.userId} · ${c.plan}`.slice(0, 60), `pm:ulp:${um.id}:${c.id}`)]);
        rows.push([Markup.button.callback("🗑 E'tiborsiz qoldirish", `pm:ig:${um.id}`)]);
        await bot.telegram.sendMessage(ADMIN_ID, `❓ <b>Mos kelmagan to'lov: ${fmtSum(amount)} so'm</b>\n\n<pre>${esc(text.slice(0, 1200))}</pre>\n\nQo'lda ulash: <code>/ulash ${um.id} USER_ID week|month</code>`, { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) }).catch(() => {});
        return { unmatched: um.id, amount };
    }

    async function linkUnmatched(umId, { userId, plan, paymentId, by }) {
        const list = getUnmatched();
        const um = list.find((x) => x.id === umId);
        if (!um || um.resolved) return { error: 'notfound' };
        let p;
        const pays = getPays();
        if (paymentId) p = pays.find((x) => x.id === paymentId);
        if (!p) {
            if (!userId || !PLAN_DAYS[plan]) return { error: 'bad_args' };
            p = { id: crypto.randomBytes(4).toString('hex'), userId: String(userId), plan, baseAmount: um.amount, uniqueAmount: um.amount, status: 'manual_review', createdAt: Date.now(), expiresAt: Date.now(), pendingTestId: userOf(userId)?.pendingTestId || null };
            pays.push(p); savePays(pays);
        }
        um.resolved = true; um.resolvedAt = Date.now(); um.paymentId = p.id; um.by = String(by || '');
        saveUnmatched(list);
        p.status = 'manual_review'; savePays(pays.map((x) => (x.id === p.id ? p : x)));
        const r = await markPaid(p.id, { tgMessageId: um.tgMessageId, rawMessage: um.rawMessage, by });
        return r ? { ok: true, until: r.until, userId: p.userId } : { error: 'already' };
    }
    function ignoreUnmatched(umId, by) {
        const list = getUnmatched(); const um = list.find((x) => x.id === umId);
        if (um) { um.resolved = true; um.ignored = true; um.by = String(by || ''); saveUnmatched(list); }
        return !!um;
    }
    async function decideManual(payId, approve, by) {
        const pays = getPays();
        const p = pays.find((x) => x.id === payId);
        if (!p || ['paid', 'rejected'].includes(p.status)) return { already: true, payment: p };
        if (approve) { const r = await markPaid(payId, { by }); return { ok: true, until: r?.until }; }
        p.status = 'rejected'; p.decidedAt = Date.now(); p.by = String(by || '');
        savePays(pays);
        await sendTo(p.userId, T(userOf(p.userId), 'pay_rejected'));
        return { ok: true };
    }

    // ─── Foydalanuvchi oynalari ────────────────────────────────
    function planButtons(u) {
        const s = settings();
        return [
            [Markup.button.callback(T(u, 'btn_week', { price: fmtSum(s.priceWeek) }), 'pm:plan:week')],
            [Markup.button.callback(T(u, 'btn_month', { price: fmtSum(s.priceMonth) }), 'pm:plan:month')],
        ];
    }
    async function showPremium(ctx, { header = '', pendingTestId } = {}) {
        const uid = ctx.from.id;
        const db = getDb();
        const u = db.users[uid];
        if (pendingTestId !== undefined && u) { u.pendingTestId = pendingTestId; saveDb(db); }
        const pu = premiumUntil(uid);
        const text = `${header}${T(u, 'prem_title', { status: pu ? T(u, 'prem_status_on', { date: fmtDate(pu) }) : '' })}`;
        return ctx.replyWithHTML(text, Markup.inlineKeyboard(planButtons(u)));
    }
    function cardText(u, p, existing) {
        const s = settings();
        return (existing ? T(u, 'pay_existing') : '') + T(u, 'pay_card', { card: esc(s.cardNumber.replace(/\s+/g, '')), owner: esc(s.cardOwner || '—'), amount: p.uniqueAmount, amountFmt: fmtSum(p.uniqueAmount), min: Math.max(1, Math.round((p.expiresAt - Date.now()) / 60000)), until: fmtTime(p.expiresAt) });
    }
    const cardButtons = (u, p) => Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_paid'), `pm:paid:${p.id}`), Markup.button.callback(T(u, 'btn_pay_cancel'), `pm:cancel:${p.id}`)]]);

    const checkTimers = new Map();
    bot.action(/^pm:(\w+)(?::([^:]+))?(?::(.+))?$/, async (ctx) => {
        const [, act, arg, arg2] = ctx.match;
        const uid = ctx.from.id;
        const db = getDb();
        const u = db.users[uid];
        const ack = (t, alert) => ctx.answerCbQuery(t, alert ? { show_alert: true } : undefined).catch(() => {});

        // Admin amallari
        if (['ok', 'no', 'ulp', 'ig'].includes(act)) {
            if (uid !== ADMIN_ID) return ack("Ruxsat yo'q");
            if (act === 'ok' || act === 'no') {
                const r = await decideManual(arg, act === 'ok', uid);
                await ack(r.already ? "Allaqachon ko'rib chiqilgan" : act === 'ok' ? '✅ Tasdiqlandi' : '❌ Rad etildi');
                const note = r.already ? "ℹ️ Allaqachon ko'rib chiqilgan" : act === 'ok' ? `✅ Tasdiqlandi — ${fmtDate(r.until)} gacha` : '❌ Rad etildi';
                return ctx.editMessageCaption(note).catch(() => ctx.editMessageText(note).catch(() => {}));
            }
            if (act === 'ulp') {
                const r = await linkUnmatched(arg, { paymentId: arg2, by: uid });
                await ack(r.ok ? '✅ Ulandi' : '⚠️ Bajarilmadi');
                return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
            }
            ignoreUnmatched(arg, uid); await ack('🗑');
            return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        }
        if (!u?.isRegistered) return ack('/start');

        switch (act) {
            case 'open': await ack(); return showPremium(ctx);
            case 'plan': {
                await ack();
                if (!PLAN_DAYS[arg]) return;
                const r = createPayment(uid, arg, { pendingTestId: u.pendingTestId || null });
                if (r.error) return ctx.replyWithHTML(T(u, 'pay_not_configured'));
                return ctx.replyWithHTML(cardText(u, r.payment, r.existing), cardButtons(u, r.payment));
            }
            case 'paid': {
                const p = getPays().find((x) => x.id === arg && x.userId === String(uid));
                if (!p) return ack('⚠️');
                if (p.status === 'paid') return ack('✅');
                if (p.status !== 'pending') { await ack(); return ctx.reply(T(u, 'pay_expired')); }
                await ack();
                await ctx.reply(T(u, 'pay_checking'));
                if (!checkTimers.has(p.id)) {
                    checkTimers.set(p.id, setTimeout(async () => {
                        checkTimers.delete(p.id);
                        const cur = getPays().find((x) => x.id === p.id);
                        if (cur?.status !== 'pending') return;
                        const d = getDb(); if (d.users[uid]) { d.users[uid].awaitReceiptFor = p.id; saveDb(d); }
                        await sendTo(uid, T(u, 'pay_ask_receipt'));
                    }, Number(process.env.PAY_RECEIPT_DELAY_MS) || 150000));
                }
                return;
            }
            case 'cancel': {
                const pays = getPays();
                const p = pays.find((x) => x.id === arg && x.userId === String(uid));
                if (p?.status === 'pending') { p.status = 'cancelled'; savePays(pays); }
                await ack();
                return ctx.editMessageText(T(u, 'pay_cancelled')).catch(() => {});
            }
            default: return ack();
        }
    });

    // Chek skrinshoti (To'ladim → 2–3 daqiqada tasdiq kelmasa)
    bot.on('photo', async (ctx, next) => {
        const db = getDb();
        const u = db.users[ctx.from.id];
        if (!u?.awaitReceiptFor) return next();
        const pays = getPays();
        const p = pays.find((x) => x.id === u.awaitReceiptFor);
        delete u.awaitReceiptFor; saveDb(db);
        if (!p || !['pending', 'expired'].includes(p.status)) return next();
        const fileId = ctx.message.photo[ctx.message.photo.length - 1].file_id;
        p.status = 'manual_review'; p.screenshotFileId = fileId; p.reviewAt = Date.now();
        savePays(pays);
        await ctx.reply(T(u, 'pay_receipt_ok'));
        await bot.telegram.sendPhoto(ADMIN_ID, fileId, {
            caption: `🧾 <b>Chek (qo'lda tekshirish)</b>\n👤 ${esc(u.name || '')} (<code>${ctx.from.id}</code>)\n📱 ${esc(u.phone || '—')}\n💰 ${fmtSum(p.uniqueAmount)} so'm · ${p.plan}\n🕒 ${fmtTime(p.createdAt)}`,
            parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback('✅ Tasdiqlash', `pm:ok:${p.id}`), Markup.button.callback('❌ Rad etish', `pm:no:${p.id}`)]]),
        }).catch(() => {});
    });

    // Admin buyruqlari
    bot.command('ulash', async (ctx) => {
        if (ctx.from.id !== ADMIN_ID) return;
        const [, umId, userId, plan] = (ctx.message.text || '').trim().split(/\s+/);
        const r = await linkUnmatched(umId, { userId, plan, by: ctx.from.id });
        return ctx.reply(r.ok ? `✅ Ulandi: ${r.userId}, ${fmtDate(r.until)} gacha` : `⚠️ ${r.error}. Format: /ulash UNMATCHED_ID USER_ID week|month`);
    });
    bot.command('premium', async (ctx) => {
        if (ctx.from.id !== ADMIN_ID) return;
        const [, userId, days] = (ctx.message.text || '').trim().split(/\s+/);
        const d = parseInt(days, 10);
        if (!/^\d+$/.test(userId || '') || !(d > 0)) return ctx.reply('Format: /premium USER_ID KUNLAR');
        await giveVip(userId, d, { notify: false });
        await sendTo(userId, T(userOf(userId), 'pay_done', { date: fmtDate(userOf(userId)?.vipEnd || Date.now()) }));
        return ctx.reply(`✅ ${userId}: +${d} kun`);
    });

    // ─── Fon vazifalari (har 5 daqiqada) ───────────────────────
    async function backgroundTick() {
        const pays = getPays();
        const now = Date.now();
        let changed = false;
        for (const p of pays) if (p.status === 'pending' && p.expiresAt <= now) { p.status = 'expired'; changed = true; }
        if (changed) savePays(pays);
        // Premium tugashiga 1 kun qolganda eslatma (bir marta)
        const db = getDb();
        let dbChanged = false;
        for (const [id, u] of Object.entries(db.users || {})) {
            if (!u?.vipEnd || u.vipEnd <= now || u.vipEnd - now > DAY || u.premiumRemindedFor === u.vipEnd) continue;
            u.premiumRemindedFor = u.vipEnd; dbChanged = true;
            await sendTo(id, T(u, 'prem_ending'), Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_extend'), 'pm:open')]]));
        }
        if (dbChanged) saveDb(db);
    }
    cron.schedule('*/5 * * * *', () => backgroundTick().catch((e) => console.error('[payments] tick', e.message)));

    // Admin panel statistikasi
    function stats() {
        const pays = getPays();
        const paid = pays.filter((p) => p.status === 'paid');
        const byDay = {};
        for (const p of paid) { const d = new Date(p.paidAt + 5 * 3600 * 1000).toISOString().slice(0, 10); byDay[d] = (byDay[d] || 0) + p.uniqueAmount; }
        const users = Object.entries(getDb().users || {}).filter(([id]) => /^\d+$/.test(id));
        const activePremium = users.filter(([id]) => isPremium(id)).length;
        const payers = new Set(paid.map((p) => p.userId)).size;
        return {
            revenueByDay: Object.entries(byDay).sort().slice(-30).map(([date, sum]) => ({ date, sum })),
            revenueTotal: paid.reduce((s, p) => s + p.uniqueAmount, 0), paidCount: paid.length, activePremium,
            conversion: users.length ? +(payers / users.length * 100).toFixed(2) : 0, users: users.length, payers,
            pending: pays.filter((p) => p.status === 'pending').length, manualReview: pays.filter((p) => p.status === 'manual_review').length,
            unmatched: getUnmatched().filter((x) => !x.resolved).length,
        };
    }

    return {
        settings, updateSettings, premiumUntil, isPremium, extendPremium, createPayment, markPaid, handleBankMessage, linkUnmatched,
        ignoreUnmatched, decideManual, showPremium, getPays, getUnmatched, stats, backgroundTick, planButtons, fmtSum, AMOUNT_RE, PLAN_DAYS,
    };
};
