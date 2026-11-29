'use strict';
// ============================================================
// USERBOT SESSIYASINI OLISH (bir marta, o'z kompyuteringizda)
//   1. my.telegram.org → API development tools → api_id va api_hash oling
//   2. node scripts/userbot-login.js
//   3. Telefon raqam (karta ulangan akkaunt), Telegram yuborgan kod va (bo'lsa) 2FA parolini kiriting
//   4. Chiqqan uzun satrni Render → Environment → USERBOT_SESSION ga qo'ying
//      (USERBOT_API_ID va USERBOT_API_HASH ham kerak)
// ⚠️ Sessiya satri akkauntingizga to'liq kirish huquqini beradi — hech kimga bermang.
// ============================================================

const readline = require('readline');
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((r) => rl.question(q, (a) => r(a.trim())));

(async () => {
    const apiId = parseInt(process.env.USERBOT_API_ID || (await ask('api_id: ')), 10);
    const apiHash = process.env.USERBOT_API_HASH || (await ask('api_hash: '));
    const client = new TelegramClient(new StringSession(''), apiId, apiHash, { connectionRetries: 5 });
    await client.start({
        phoneNumber: () => ask('Telefon raqam (+998...): '),
        phoneCode: () => ask('Telegram yuborgan kod: '),
        password: () => ask('2FA parol (bo\'lmasa Enter): '),
        onError: (e) => console.error(e.message),
    });
    console.log('\n✅ Tayyor. USERBOT_SESSION qiymati (maxfiy saqlang):\n');
    console.log(client.session.save());
    await client.disconnect();
    rl.close();
    process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
