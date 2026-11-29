'use strict';
// ============================================================
// USERBOT: karta xabarlarini o'qib, to'lovni avtomatik tasdiqlash
//  Sizning shaxsiy Telegram akkauntingiz (karta ulangan) nomidan ishlaydi va faqat
//  CardXabar botidan kelgan YANGI xabarlarni tinglaydi. Boshqa chatlarni o'qimaydi.
//
//  Kerakli env (bo'lmasa userbot o'chiq — to'lovlar skrinshot orqali qo'lda tasdiqlanadi):
//    USERBOT_API_ID, USERBOT_API_HASH  — my.telegram.org → API development tools
//    USERBOT_SESSION                   — `node scripts/userbot-login.js` chiqargan satr (MAXFIY!)
//    CARDXABAR_BOT                     — bot username (standart: CardXabarBot)
//
//  ⚠️ USERBOT_SESSION akkauntingizga to'liq kirish huquqini beradi. Uni hech kimga bermang,
//     git'ga qo'shmang. Telegram → Sozlamalar → Qurilmalar orqali istalgan vaqtda bekor qilasiz.
// ============================================================

async function startUserbot({ onBankMessage, log = console.log }) {
    const apiId = parseInt(process.env.USERBOT_API_ID || '', 10);
    const apiHash = (process.env.USERBOT_API_HASH || '').trim();
    const session = (process.env.USERBOT_SESSION || '').trim();
    if (!apiId || !apiHash || !session) { log("💳 [userbot] o'chiq (USERBOT_API_ID / USERBOT_API_HASH / USERBOT_SESSION yo'q)"); return null; }

    const { TelegramClient } = require('telegram');
    const { StringSession } = require('telegram/sessions');
    const { NewMessage } = require('telegram/events');

    const client = new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 10, autoReconnect: true });
    client.setLogLevel('error');
    await client.connect();
    if (!(await client.checkAuthorization())) { log('❌ [userbot] sessiya yaroqsiz — scripts/userbot-login.js ni qayta ishga tushiring'); return null; }

    const botUsername = (process.env.CARDXABAR_BOT || 'CardXabarBot').replace(/^@/, '');
    const bankBot = await client.getEntity(botUsername);
    const bankBotId = String(bankBot.id);

    client.addEventHandler(async (event) => {
        try {
            const msg = event.message;
            // Faqat CardXabar botining o'zidan kelgan kiruvchi xabar (boshqa chatdan soxta xabar o'tmasin)
            if (!msg || msg.out || String(msg.senderId) !== bankBotId) return;
            const r = await onBankMessage(msg.message || '', `${bankBotId}:${msg.id}`);
            if (r?.paid) log(`💳 [userbot] to'lov tasdiqlandi: ${r.amount} so'm`);
            else if (r?.unmatched) log(`💳 [userbot] mos kelmagan to'lov: ${r.amount} so'm`);
        } catch (e) { log(`❌ [userbot] ${e.message}`); }
    }, new NewMessage({ chats: [bankBot], incoming: true }));

    log(`✅ [userbot] ulandi, @${botUsername} xabarlari tinglanmoqda`);
    return client;
}

module.exports = { startUserbot };
