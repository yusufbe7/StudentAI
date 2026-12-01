'use strict';
// ============================================================
// 💳 USERBOT: CardXabar xabarlaridan to'lovni avtomatik tasdiqlash
//
//  Ulash (bir marta): admin botga /userbot yuboradi → bot QR kod yuboradi →
//  telefonda Telegram → Sozlamalar → Qurilmalar → "Qurilmani ulash" bilan skanerlanadi.
//  2 bosqichli parol bo'lsa, bot uni so'raydi (xabar darhol o'chiriladi).
//  Shundan so'ng userbot faqat CardXabar botidan kelgan YANGI xabarlarni o'qiydi:
//    🟢 Perevod na kartu / ➕ 7 012.00 UZS / 💳 ***4625 ...
//  va summa bo'yicha kutilayotgan to'lovni topib, Premium'ni yoqadi.
//
//  Env:
//    USERBOT_API_ID, USERBOT_API_HASH — my.telegram.org → API development tools (majburiy)
//    CARDXABAR_BOT                     — standart: CardXabarBot
//    USERBOT_SESSION                   — ixtiyoriy; bo'lmasa /userbot orqali olingan sessiya ishlatiladi
//
//  Sessiya <DATA_DIR>/userbot/session.json da saqlanadi (Postgres zaxirasiga ham tushadi —
//  qayta ishga tushganda qayta skanerlash shart emas). ⚠️ Sessiya akkauntga kirish huquqini beradi:
//  Telegram → Sozlamalar → Qurilmalar orqali istalgan vaqtda bekor qilasiz yoki /userbot → "Uzish".
// ============================================================

const fs = require('fs');
const path = require('path');
const { Markup } = require('telegraf');

const QR_TTL_MS = 3 * 60 * 1000;

function createUserbot({ bot, ADMIN_ID, DATA_DIR, onBankMessage, esc = (s) => String(s), log = console.log }) {
    const dir = path.join(DATA_DIR, 'userbot');
    const file = path.join(dir, 'session.json');
    const apiId = () => parseInt(process.env.USERBOT_API_ID || '', 10);
    const apiHash = () => (process.env.USERBOT_API_HASH || '').trim();
    const bankBotName = () => (process.env.CARDXABAR_BOT || 'CardXabarBot').replace(/^@/, '');

    const readSaved = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
    function writeSaved(data) {
        fs.mkdirSync(dir, { recursive: true });
        const tmp = `${file}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
        fs.renameSync(tmp, file);
    }
    const sessionString = () => (process.env.USERBOT_SESSION || '').trim() || readSaved()?.session || '';

    const st = { client: null, state: 'off', account: null, error: null, startedAt: null, lastMsgAt: null, lastPaidAt: null, msgCount: 0, paidCount: 0 };
    let login = null; // { client, msgId, timer, pwResolve, pwReject }

    const lib = () => ({ ...require('telegram'), ...require('telegram/sessions'), ...require('telegram/events') });

    // ─── Tinglash ─────────────────────────────────────────────
    async function start() {
        await stop();
        if (!apiId() || !apiHash()) { st.state = 'no_api'; log("💳 [userbot] o'chiq: USERBOT_API_ID / USERBOT_API_HASH yo'q"); return false; }
        const session = sessionString();
        if (!session) { st.state = 'off'; log("💳 [userbot] ulanmagan — admin botga /userbot yuborib QR orqali ulaydi"); return false; }
        const { TelegramClient, StringSession, NewMessage } = lib();
        const client = new TelegramClient(new StringSession(session), apiId(), apiHash(), { connectionRetries: 10, autoReconnect: true });
        client.setLogLevel('error');
        try {
            await client.connect();
            if (!(await client.checkAuthorization())) throw new Error("sessiya yaroqsiz (qurilma o'chirilgan bo'lishi mumkin) — /userbot bilan qayta ulang");
            const me = await client.getMe();
            const bankBot = await client.getEntity(bankBotName());
            const bankBotId = String(bankBot.id);
            client.addEventHandler(async (event) => {
                try {
                    const msg = event.message;
                    // Faqat CardXabar botining o'zidan kelgan kiruvchi xabar (boshqa chatdan soxta xabar o'tmasin)
                    if (!msg || msg.out || String(msg.senderId) !== bankBotId) return;
                    st.lastMsgAt = Date.now(); st.msgCount++;
                    const r = await onBankMessage(msg.message || '', `${bankBotId}:${msg.id}`);
                    if (r?.paid) { st.lastPaidAt = Date.now(); st.paidCount++; log(`💳 [userbot] to'lov tasdiqlandi: ${r.amount} so'm`); }
                    else if (r?.unmatched) log(`💳 [userbot] mos kelmagan to'lov: ${r.amount} so'm`);
                } catch (e) { log(`❌ [userbot] ${e.message}`); }
            }, new NewMessage({ chats: [bankBot], incoming: true }));
            Object.assign(st, { client, state: 'connected', error: null, startedAt: Date.now(), account: { id: String(me.id), name: [me.firstName, me.lastName].filter(Boolean).join(' '), username: me.username || null } });
            log(`✅ [userbot] ulandi (${st.account.name}), @${bankBotName()} xabarlari tinglanmoqda`);
            return true;
        } catch (e) {
            Object.assign(st, { state: 'error', error: e.errorMessage || e.message });
            log(`❌ [userbot] ${st.error}`);
            try { await client.disconnect(); } catch {}
            return false;
        }
    }
    async function stop() {
        const c = st.client;
        st.client = null;
        if (c) { try { await c.disconnect(); } catch {} try { await c.destroy?.(); } catch {} }
        if (st.state === 'connected') st.state = 'off';
    }

    // ─── Holat ────────────────────────────────────────────────
    const fmt = (ts) => (ts ? new Date(ts + 5 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') : '—');
    function status() {
        return {
            state: st.state, error: st.error, account: st.account, bankBot: bankBotName(), hasApi: !!(apiId() && apiHash()),
            startedAt: st.startedAt, lastMsgAt: st.lastMsgAt, lastPaidAt: st.lastPaidAt, msgCount: st.msgCount, paidCount: st.paidCount,
            loginInProgress: !!login, fromEnv: !!(process.env.USERBOT_SESSION || '').trim(),
        };
    }
    function statusText() {
        const s = status();
        if (!s.hasApi) {
            return "💳 <b>Avto-to'lov (userbot)</b>\n\n❌ <b>USERBOT_API_ID</b> va <b>USERBOT_API_HASH</b> qo'yilmagan.\n\n"
                + "1) my.telegram.org → <i>API development tools</i> → ilova yarating\n"
                + "2) api_id va api_hash'ni Render → Environment'ga qo'shing\n3) Qayta deploy bo'lgach /userbot yuboring";
        }
        const head = "💳 <b>Avto-to'lov (userbot)</b>\n\n";
        if (s.state === 'connected') {
            return `${head}✅ Ulangan: <b>${esc(s.account.name)}</b>${s.account.username ? ` (@${esc(s.account.username)})` : ''}\n`
                + `🤖 Tinglanmoqda: @${esc(s.bankBot)}\n📨 Bank xabarlari: <b>${s.msgCount}</b> (oxirgisi: ${fmt(s.lastMsgAt)})\n`
                + `✅ Avto-tasdiqlangan: <b>${s.paidCount}</b> (oxirgisi: ${fmt(s.lastPaidAt)})\n🕒 Ishga tushgan: ${fmt(s.startedAt)}`
                + (s.fromEnv ? '\n\nℹ️ Sessiya USERBOT_SESSION env\'dan olingan.' : '');
        }
        return `${head}${s.state === 'error' ? `⚠️ Xato: <code>${esc(s.error || '')}</code>\n\n` : "⚪️ Ulanmagan.\n\n"}`
            + "Karta ulangan Telegram akkauntingizni ulang: <b>🔗 QR orqali ulash</b> tugmasini bosing.";
    }
    const statusKb = () => {
        const s = status();
        if (!s.hasApi) return undefined;
        const rows = s.state === 'connected'
            ? [[Markup.button.callback('🔄 Qayta ulash', 'ub:restart'), Markup.button.callback('⛔ Uzish', 'ub:off')], [Markup.button.callback('🔗 Boshqa akkaunt (QR)', 'ub:qr')]]
            : [[Markup.button.callback('🔗 QR orqali ulash', 'ub:qr')]];
        return Markup.inlineKeyboard(rows);
    };

    // ─── QR orqali ulash ──────────────────────────────────────
    async function cancelLogin(reason) {
        const l = login;
        if (!l) return;
        login = null;
        clearTimeout(l.timer);
        l.pwReject?.(new Error('cancelled'));
        try { await l.client.disconnect(); } catch {}
        try { await l.client.destroy?.(); } catch {}
        if (l.msgId) await bot.telegram.deleteMessage(ADMIN_ID, l.msgId).catch(() => {});
        if (reason) await bot.telegram.sendMessage(ADMIN_ID, reason, { parse_mode: 'HTML' }).catch(() => {});
    }

    async function startLogin() {
        if (!apiId() || !apiHash()) return bot.telegram.sendMessage(ADMIN_ID, statusText(), { parse_mode: 'HTML' });
        await cancelLogin();
        const QRCode = require('qrcode');
        const { TelegramClient, StringSession } = lib();
        const client = new TelegramClient(new StringSession(''), apiId(), apiHash(), { connectionRetries: 5 });
        client.setLogLevel('error');
        const l = (login = { client, msgId: null, timer: null, pwResolve: null, pwReject: null });
        l.timer = setTimeout(() => {
            if (login === l) cancelLogin("⌛ QR kod muddati tugadi. Qaytadan /userbot yuboring.").catch(() => {});
        }, QR_TTL_MS);
        const caption = "📷 <b>Userbot'ni ulash</b>\n\nTelefoningizda (karta ulangan akkaunt):\n"
            + "Telegram → <b>Sozlamalar</b> → <b>Qurilmalar</b> → <b>Qurilmani ulash</b> → shu QR kodni skanerlang.\n\n"
            + "⏳ QR har 30 soniyada yangilanadi, 3 daqiqa amal qiladi.";
        try {
            await client.connect();
            const user = await client.signInUserWithQrCode({ apiId: apiId(), apiHash: apiHash() }, {
                qrCode: async ({ token }) => {
                    if (login !== l) throw new Error('cancelled');
                    const url = `tg://login?token=${Buffer.from(token).toString('base64url')}`;
                    const png = await QRCode.toBuffer(url, { width: 512, margin: 2 });
                    const kb = Markup.inlineKeyboard([[Markup.button.callback('❌ Bekor qilish', 'ub:cancel')]]);
                    if (!l.msgId) {
                        const m = await bot.telegram.sendPhoto(ADMIN_ID, { source: png }, { caption, parse_mode: 'HTML', ...kb });
                        l.msgId = m.message_id;
                    } else {
                        await bot.telegram.editMessageMedia(ADMIN_ID, l.msgId, undefined, { type: 'photo', media: { source: png }, caption, parse_mode: 'HTML' }, kb).catch(() => {});
                    }
                },
                password: async (hint) => {
                    if (login !== l) throw new Error('cancelled');
                    await bot.telegram.sendMessage(ADMIN_ID, `🔐 Akkauntda 2 bosqichli parol bor${hint ? ` (eslatma: <i>${esc(hint)}</i>)` : ''}.\n\nParolni shu yerga yozing — xabaringiz darhol o'chiriladi.`, { parse_mode: 'HTML' }).catch(() => {});
                    return new Promise((resolve, reject) => { l.pwResolve = resolve; l.pwReject = reject; });
                },
                onError: async (e) => {
                    if (e?.errorMessage === 'PASSWORD_HASH_INVALID') {
                        await bot.telegram.sendMessage(ADMIN_ID, "❌ Parol noto'g'ri. Qaytadan yozing:").catch(() => {});
                        return false; // qayta so'raydi
                    }
                    return true; // to'xtatish
                },
            });
            if (login !== l) return;
            const session = client.session.save();
            writeSaved({ session, account: { id: String(user.id), name: [user.firstName, user.lastName].filter(Boolean).join(' '), username: user.username || null }, at: Date.now() });
            clearTimeout(l.timer);
            login = null;
            if (l.msgId) await bot.telegram.deleteMessage(ADMIN_ID, l.msgId).catch(() => {});
            try { await client.disconnect(); } catch {}
            try { await client.destroy?.(); } catch {}
            const ok = await start();
            await bot.telegram.sendMessage(ADMIN_ID, ok ? `✅ Akkaunt ulandi!\n\n${statusText()}` : statusText(), { parse_mode: 'HTML', ...(statusKb() || {}) }).catch(() => {});
        } catch (e) {
            if (login !== l) return; // bekor qilingan / muddati tugagan
            await cancelLogin(`❌ Ulanmadi: <code>${esc(e.errorMessage || e.message)}</code>\nQaytadan /userbot yuboring.`);
        }
    }

    async function logout() {
        await cancelLogin();
        const c = st.client;
        if (c) { try { await c.invoke(new (lib().Api.auth.LogOut)()); } catch {} }
        await stop();
        try { fs.unlinkSync(file); } catch {}
        Object.assign(st, { state: 'off', account: null, error: null });
    }

    // ─── Bot buyruqlari (faqat admin) ─────────────────────────
    const isAdm = (ctx) => ctx.from?.id === ADMIN_ID && ctx.chat?.type === 'private';
    bot.command(['userbot', 'userbot_status'], async (ctx, next) => {
        if (!isAdm(ctx)) return next();
        const kb = statusKb();
        return ctx.replyWithHTML(statusText(), kb || {});
    });
    bot.action(/^ub:(\w+)$/, async (ctx) => {
        if (!isAdm(ctx)) return ctx.answerCbQuery("Ruxsat yo'q").catch(() => {});
        const act = ctx.match[1];
        await ctx.answerCbQuery().catch(() => {});
        if (act === 'qr') { startLogin().catch((e) => log(`❌ [userbot] login: ${e.message}`)); return; }
        if (act === 'cancel') return cancelLogin('❌ Ulash bekor qilindi.');
        if (act === 'restart') { await start(); return ctx.replyWithHTML(statusText(), statusKb() || {}); }
        if (act === 'off') { await logout(); return ctx.replyWithHTML("⛔ Userbot uzildi va sessiya o'chirildi. Avto-to'lov o'chiq — to'lovlar chek skrinshoti orqali tasdiqlanadi.", statusKb() || {}); }
    });
    // 2 bosqichli parol: faqat login jarayonida, faqat admin'dan
    bot.on('text', async (ctx, next) => {
        if (!login?.pwResolve || !isAdm(ctx) || (ctx.message.text || '').startsWith('/')) return next();
        const pw = ctx.message.text;
        await ctx.deleteMessage().catch(() => {});
        const r = login.pwResolve; login.pwResolve = null; login.pwReject = null;
        await ctx.reply('⏳ Tekshirilmoqda...').catch(() => {});
        r(pw);
    });

    return { start, stop, status, startLogin, logout };
}

module.exports = { createUserbot };
