'use strict';
// ============================================================
// 📤 TEST YUKLASH
// Holatlar: UPLOAD_WAIT_FILE → UPLOAD_PROCESSING → UPLOAD_CONFIRM → UPLOAD_NAME → UPLOAD_PRIVACY → UPLOAD_DONE
//  1. Ko'rsatma (.docx .pdf .txt yoki rasm, 20 MB gacha — Telegram Bot API cheklovi)
//  2. Fayl turi/hajmi; fayl hashi — aynan shu fayl oldin yuklangan bo'lsa tahlil o'tkazib yuboriladi
//  3. Avval parser (bepul), topilmasa yoki shubhali bo'lsa — AI (Haiku). Rasm / skaner PDF — AI orqali
//  4. Natija + namuna: [✅ To'g'ri, davom etish] [❌ Bekor qilish]
//  5. Nom (fayl nomidan tavsiya) — test faqat yuklagan talabaning o'zi uchun
//  6. Kutubxona bilan solishtirish: ≥80% → mavjud testga ulanish; aks holda yangi test (bankdagi javoblar qayta ishlatiladi)
//  7. AI faqat Premium uchun: tartibsiz fayl / rasmni o'qish va javobsiz savollarga javob topish.
//     Bepul talaba → Premium taklifi; to'lovdan keyin bot "▶️ Davom ettirish" tugmasini o'zi yuboradi.
//     Premium: AI avval javoblarni topadi (progress bilan), KEYIN nom so'raladi va test qo'shiladi.
//     Bazada bor savollar (boshqa talaba yuklagan) — javob bankdan, AI chaqirilmaydi.
//  8. Yakun: [⚡ Blitz (25)] [📝 To'liq test] [🏠 Menyu]
// Limitlar: bepul — 1 ta yuklash (kutubxonadagi testga ulanish ham), faylda ≤1000 savol
// "💡 Tushuntirish" ham shu modulda (AI izohlar keshi bilan).
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Markup } = require('telegraf');
const parser = require('./questionParser');
const ai = require('./ai');
const i18n = require('./i18n');
const { createStore } = require('./userTests');

const num = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v !== undefined && v !== null ? Number(v) : d);
const DEFAULT_LIMITS = {
    freeAiExtractChars: num(process.env.FREE_AI_EXTRACT_CHARS, 30000), // bepul AI o'qishda matn chegarasi
    freeExplainDaily: num(process.env.FREE_EXPLAIN_DAILY, 3),
    vipExplainDaily: num(process.env.VIP_EXPLAIN_DAILY, 100),
    maxFileMb: Math.min(20, num(process.env.MAX_UPLOAD_MB, 20)), // Telegram Bot API botga 20 MB dan kattasini bermaydi
    // Bitta foydalanuvchiga kuniga AI xarajati chegarasi (sent, ya'ni $0.01). Bitta talaba umumiy budjetni yeb qo'ymasligi uchun
    aiDailyCentsFree: num(process.env.AI_DAILY_CENTS_FREE, 3),
    aiDailyCentsPremium: num(process.env.AI_DAILY_CENTS_PREMIUM, 15),
};
const LIMIT_KEYS = Object.keys(DEFAULT_LIMITS);
const TEXT_EXT = ['.doc', '.docx', '.pdf', '.txt', '.xlsx', '.xls', '.csv', '.tsv', '.ods'];
const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.webp'];
const LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

i18n.add({
    uz: {
        up_intro: "📎 <b>Test faylini yuboring.</b>\nQo'llab-quvvatlanadi: .docx, .pdf, .txt yoki rasm\nHajmi: 20 MB gacha\n💡 To'g'ri javob <code>#</code> yoki <code>+</code> bilan belgilangan bo'lsa, eng aniq natija chiqadi.{quota}",
        up_quota_free: "\n\n🎁 Sizda <b>1 ta bepul</b> yuklash bor.",
        up_quota_used: "\n\n🔒 Bepul yuklash limitingiz tugagan. Faylni baribir yuborishingiz mumkin: kutubxonada bo'lsa, ko'rsataman va Premium bilan darhol ochasiz.",
        up_bad_format: "❗ Bu format qo'llab-quvvatlanmaydi. .docx, .pdf, .txt yoki rasm yuboring.",
        up_too_big: '❗ Fayl juda katta. Maksimal hajm: 20 MB.',
        up_reading: "⏳ Fayl o'qilmoqda...",
        up_ai_reading: '🤖 Fayl tartibsiz ekan — AI o\'qimoqda...',
        up_progress: '⏳ AI o\'qimoqda: {done}/{total} qism · <b>{n}</b> ta savol...',
        up_cached_file: '⚡ Bu fayl oldin yuklangan — tahlil o\'tkazib yuborildi.',
        up_no_text: "❌ Fayldan matn o'qib bo'lmadi. Aniqroq rasm yoki matnli fayl yuboring.",
        up_none: "❌ Fayldan test savollari topilmadi. To'g'ri javob <code>#</code>, <code>+</code> yoki <code>*</code> bilan belgilanganini tekshiring.",
        up_busy: "⏳ Oldingi fayl hali o'qilmoqda, biroz kuting.",
        up_daily_cap: '⏳ Bugungi yuklash limiti tugadi. Ertaga davom eting.',
        up_ai_off: "⚠️ <b>Bu faylni o'qish uchun AI kerak, lekin AI hozircha ishlamayapti</b> (API kalit hali ulanmagan yoki hisobdagi mablag' tugagan).\n\nIltimos, adminga murojaat qiling. Yoki to'g'ri javoblari <code>#</code> bilan belgilangan .docx / .txt fayl yuboring — uni AI'siz o'qiyman.",
        btn_contact_admin: '✉️ Adminga murojaat qilish',
        up_found: "✅ <b>{n} ta savol topildi</b>{trimmed}\n• {answered} tasida to'g'ri javob bor{bank}\n{missing}{assumed}\n<b>Namuna:</b>\n{sample}",
        up_trimmed: ' (faylda {n} ta edi, maksimal 1000)',
        up_assumed_first: "\nℹ️ Faylda to'g'ri javob alohida belgilanmagan — har savolda <b>birinchi variant</b> to'g'ri deb olindi (test bazalarida odatda shunday). Namunani tekshiring: noto'g'ri bo'lsa ❌ Bekor qiling va to'g'ri javobni <code>#</code> bilan belgilab yuboring.\n",
        up_from_bank: ' (♻️ {n} tasi kutubxonadan)',
        up_missing: "• {n} tasida javob yo'q, AI topib beradi 🤖\n",
        up_missing_premium: "• {n} tasida javob yo'q — AI topishi uchun ⭐ Premium kerak\n",
        up_need_ai_extract: "🤖 <b>Bu faylni o'qish uchun AI kerak</b> (fayl tartibsiz, rasm yoki skaner).\n\nAI bilan ishlash ⭐ <b>Premium</b> foydalanuvchilar uchun. To'lovdan keyin shu faylni qayta yuborish shart emas — bot o'zi davom ettiradi.\n\n",
        up_need_ai_solve: "🤖 <b>Testingizdagi {n} ta savolda to'g'ri javob belgilanmagan.</b>\nUlarga AI javob topishi uchun ⭐ <b>Premium</b> kerak. To'lovdan keyin bot o'zi davom ettiradi — faylni qayta yuborish shart emas.\n\n",
        btn_up_noai: '➡️ Faqat javobi borlar bilan ({n} ta)',
        up_resume: "✅ Premium faol! Yuklagan testingizni davom ettiramizmi?",
        btn_up_resume: '▶️ Testni davom ettirish',
        up_solving: '🤖 AI javob topmoqda: <b>{done}/{total}</b>...',
        up_solved: '✅ AI <b>{n} ta</b> savolga javob topdi.',
        up_solve_partial: "\n⏳ Qolgan {n} ta savol keyinroq (AI limiti) — tayyor bo'lgach xabar beraman.",
        up_missing_off: "• {n} tasida javob yo'q (testga kirmaydi)\n",
        btn_up_ok: "✅ To'g'ri, davom etish", btn_up_cancel: '❌ Bekor qilish',
        up_cancelled: '❌ Bekor qilindi.',
        up_ask_name: '📝 <b>Testga nom bering:</b>\nPastdagi tavsiyani bosing yoki o\'zingiz yozing.',
        up_bad_name: "⚠️ Nom 2–80 belgidan iborat bo'lsin.",
        up_ask_privacy: 'Testni boshqa talabalar bilan ulashasizmi?',
        btn_public: '🌐 Umumiy', btn_private: '🔒 Faqat men uchun',
        up_already: '📚 Bu test kabinetingizda allaqachon bor.',
        up_match: "🎉 <b>Bu test kutubxonada allaqachon bor!</b> {users} ta talaba ishlatmoqda.\nBarcha javoblar tayyor, darhol boshlashingiz mumkin.{added}\n\n🔓 {open} ta savol ochiq{locked}",
        up_match_added: '\n➕ Yangi {n} ta savolingiz umumiy testga qo\'shildi.',
        up_locked: ' · 🔒 {n} ta yopiq',
        up_paywall_preview: "✅ <b>\"{name}\"</b> kutubxonada topildi!\n📚 {total} ta savol · ✅ javoblar tayyor · 👥 {users} talaba ishlatmoqda\n\nBepul yuklash limitingiz tugagan. Premium bilan darhol oching 👇\n\n",
        up_paywall: "🔒 Bepul yuklash limitingiz tugagan. Premium bilan cheksiz yuklang 👇\n\nTo'lovdan keyin shu yerdagi <b>✅ To'g'ri, davom etish</b> tugmasini qayta bosing — faylni qayta yuklash shart emas.\n\n",
        up_done: '✅ <b>"{name}"</b> kabinetingizga qo\'shildi!{ai}{locked}',
        up_done_ai: "\n🤖 {n} ta javobsiz savol AI navbatiga qo'shildi — tayyor bo'lgach xabar beraman. Hozircha javobi borlari bilan test ishlang.",
        btn_learn_start: '⚡ Blitz (25)', btn_view_q: "📝 To'liq test", btn_unlock_all: '⭐ Hammasini ochish',
        up_ai_done: '🤖 <b>{name}</b>: {n} ta savolga javob topildi. Ular "AI taxmini" deb belgilangan, xato ko\'rsangiz ⚠️ tugmasini bosing.',
        up_expired_draft: "⌛ Bu yuklash eskirgan. Faylni qaytadan yuboring.",
    },
    ru: {
        up_intro: '📎 <b>Отправьте файл теста.</b>\nПоддерживается: .docx, .pdf, .txt или фото\nРазмер: до 20 МБ\n💡 Точнее всего, если правильный ответ отмечен <code>#</code> или <code>+</code>.{quota}',
        up_quota_free: '\n\n🎁 У вас <b>1 бесплатная</b> загрузка.',
        up_quota_used: '\n\n🔒 Бесплатная загрузка использована. Файл всё равно можно отправить: если он есть в библиотеке, покажу и откроете его с Премиум.',
        up_bad_format: '❗ Этот формат не поддерживается. Отправьте .docx, .pdf, .txt или фото.',
        up_too_big: '❗ Файл слишком большой. Максимум: 20 МБ.',
        up_reading: '⏳ Читаю файл...',
        up_ai_reading: '🤖 Файл неструктурированный — читает ИИ...',
        up_progress: '⏳ ИИ читает: часть {done}/{total} · <b>{n}</b> вопросов...',
        up_cached_file: '⚡ Этот файл уже загружали — анализ пропущен.',
        up_no_text: '❌ Не удалось прочитать текст. Отправьте более чёткое фото или текстовый файл.',
        up_none: '❌ В файле не найдены тестовые вопросы. Проверьте, что правильный ответ отмечен <code>#</code>, <code>+</code> или <code>*</code>.',
        up_busy: '⏳ Предыдущий файл ещё читается, подождите.',
        up_daily_cap: '⏳ Дневной лимит загрузок исчерпан. Продолжите завтра.',
        up_ai_off: '⚠️ <b>Для этого файла нужен ИИ, но он пока не работает</b> (API-ключ не подключён или закончились средства).\n\nПожалуйста, обратитесь к админу. Или отправьте .docx / .txt, где правильные ответы отмечены <code>#</code> — его прочитаю без ИИ.',
        btn_contact_admin: '✉️ Написать админу',
        up_found: '✅ <b>Найдено вопросов: {n}</b>{trimmed}\n• С правильным ответом: {answered}{bank}\n{missing}{assumed}\n<b>Пример:</b>\n{sample}',
        up_trimmed: ' (в файле было {n}, максимум 1000)',
        up_assumed_first: '\nℹ️ Правильный ответ в файле не отмечен — правильным считается <b>первый вариант</b> (так обычно в базах тестов). Проверьте пример: если неверно — отмените и отметьте ответ <code>#</code>.\n',
        up_from_bank: ' (♻️ {n} из библиотеки)',
        up_missing: '• Без ответа: {n}, ИИ найдёт 🤖\n',
        up_missing_premium: '• Без ответа: {n} — чтобы ИИ нашёл ответы, нужен ⭐ Премиум\n',
        up_need_ai_extract: '🤖 <b>Для этого файла нужен ИИ</b> (неструктурированный файл, фото или скан).\n\nИИ доступен в ⭐ <b>Премиум</b>. После оплаты файл заново отправлять не нужно — бот продолжит сам.\n\n',
        up_need_ai_solve: '🤖 <b>В тесте {n} вопросов без отмеченного ответа.</b>\nЧтобы ИИ нашёл ответы, нужен ⭐ <b>Премиум</b>. После оплаты бот продолжит сам — файл заново не нужен.\n\n',
        btn_up_noai: '➡️ Только с ответами ({n})',
        up_resume: '✅ Премиум активен! Продолжим ваш загруженный тест?',
        btn_up_resume: '▶️ Продолжить тест',
        up_solving: '🤖 ИИ ищет ответы: <b>{done}/{total}</b>...',
        up_solved: '✅ ИИ нашёл ответы на <b>{n}</b> вопросов.',
        up_solve_partial: '\n⏳ Остальные {n} вопросов позже (лимит ИИ) — сообщу, когда будут готовы.',
        up_missing_off: '• Без ответа: {n} (не войдут в тест)\n',
        btn_up_ok: '✅ Верно, продолжить', btn_up_cancel: '❌ Отмена',
        up_cancelled: '❌ Отменено.',
        up_ask_name: '📝 <b>Назовите тест:</b>\nНажмите подсказку ниже или напишите своё.',
        up_bad_name: '⚠️ Название — 2–80 символов.',
        up_ask_privacy: 'Поделиться тестом с другими студентами?',
        btn_public: '🌐 Общий', btn_private: '🔒 Только для меня',
        up_already: '📚 Этот тест уже есть в вашем кабинете.',
        up_match: '🎉 <b>Этот тест уже есть в библиотеке!</b> Используют: {users}.\nВсе ответы готовы, можно начинать.{added}\n\n🔓 Открыто вопросов: {open}{locked}',
        up_match_added: '\n➕ Ваши новые вопросы ({n}) добавлены в общий тест.',
        up_locked: ' · 🔒 закрыто: {n}',
        up_paywall_preview: '✅ <b>«{name}»</b> найден в библиотеке!\n📚 Вопросов: {total} · ✅ ответы готовы · 👥 используют: {users}\n\nБесплатная загрузка использована. Откройте сразу с Премиум 👇\n\n',
        up_paywall: '🔒 Бесплатная загрузка использована. С Премиум — без ограничений 👇\n\nПосле оплаты снова нажмите <b>✅ Верно, продолжить</b> здесь — заново загружать файл не нужно.\n\n',
        up_done: '✅ <b>«{name}»</b> добавлен в кабинет!{ai}{locked}',
        up_done_ai: '\n🤖 {n} вопросов без ответа отправлены ИИ — сообщу, когда будет готово. Пока начните с вопросами, у которых есть ответ.',
        btn_learn_start: '⚡ Блиц (25)', btn_view_q: '📝 Полный тест', btn_unlock_all: '⭐ Открыть всё',
        up_ai_done: '🤖 <b>{name}</b>: найдены ответы на {n} вопросов. Они помечены как «предположение ИИ»; если видите ошибку — нажмите ⚠️.',
        up_expired_draft: '⌛ Эта загрузка устарела. Отправьте файл заново.',
    },
});

// Fayl o'qish kutubxonalari (xlsx, word, pdf) birinchi faylda emas, ishga tushgandan keyin fonda yuklanadi
setTimeout(() => { for (const m of ['xlsx', 'word-extractor', 'pdf-parse', 'mammoth']) { try { require(m); } catch { /* yo'q */ } } }, 3000).unref?.();

module.exports = function registerUploadFeature(bot, deps) {
    const {
        DATA_DIR, getDb, saveDb, isAdmin, escapeHTML: esc, timers, getAiSettings = () => ({}), readJSON, writeJSON,
        library, bank, payments, showSubjectMenu, onTestFinished = () => {},
        adminContactUrl = () => null, notifyAdmin = () => {}, univKeyOf = () => null, onPublicTest = async () => {},
    } = deps;
    const LIMITS = new Proxy({}, { get: (_, k) => num(getAiSettings().limits?.[k], DEFAULT_LIMITS[k]) });
    const store = createStore(DATA_DIR); // eski shaxsiy testlar (kutubxonaga ko'chiriladi)
    const L = (u) => u?.lang || 'uz';
    const T = (u, k, v) => i18n.t(L(u), k, v);
    const userOf = (id) => getDb().users[id];
    const isPremium = (uid) => isAdmin(uid) || payments.isPremium(uid);
    const tgFor = (u) => (u?.lang === 'uzc' ? i18n.wrapTelegram(bot.telegram) : bot.telegram);
    const P = () => payments.settings();

    // ─── AI xarajatlar logi ─────────────────────────────────────
    const usagePath = path.join(DATA_DIR, 'ai_usage.json');
    ai.setUsageLogger((entry) => {
        let log = [];
        try { log = JSON.parse(fs.readFileSync(usagePath, 'utf8')); } catch { /* yangi */ }
        log.push(entry);
        if (log.length > 5000) log = log.slice(-5000);
        fs.writeFileSync(usagePath, JSON.stringify(log));
        // Jami sarf (log qisqartirilsa ham yo'qolmaydi) — admin paneldagi Anthropic balansi uchun
        const spentPath = path.join(DATA_DIR, 'ai_spent.json');
        let sp = { totalUsd: 0 };
        try { sp = JSON.parse(fs.readFileSync(spentPath, 'utf8')); } catch { /* yangi */ }
        sp.totalUsd = (sp.totalUsd || 0) + (entry.costUsd || 0); sp.at = Date.now();
        fs.writeFileSync(spentPath, JSON.stringify(sp));
        console.log(`[AI] ${entry.task} ${entry.model} in=${entry.usage?.input_tokens} out=${entry.usage?.output_tokens} ≈$${entry.costUsd.toFixed(4)}`);
    });

    // ─── AI izohlar keshi ───────────────────────────────────────
    const hintsPath = path.join(DATA_DIR, 'ai_hints.json');
    const readHints = () => { try { return JSON.parse(fs.readFileSync(hintsPath, 'utf8')); } catch { return {}; } };
    const hintKey = (q, a) => crypto.createHash('sha1').update(`${q}\u0000${a}`).digest('hex');

    function useDailyQuota(uid, field, limit) {
        const db = getDb();
        const u = db.users[uid] || (db.users[uid] = {});
        const today = new Date().toISOString().slice(0, 10);
        if (!u[field] || u[field].date !== today) u[field] = { date: today, count: 0 };
        if (u[field].count >= limit) return false;
        u[field].count++;
        saveDb(db);
        return true;
    }

    // ─── Qoralama (tasdiqdan oldingi yuklash) — diskda, 24 soat ─
    const draftDir = path.join(DATA_DIR, 'upload_drafts');
    fs.mkdirSync(draftDir, { recursive: true });
    const draftPath = (uid) => path.join(draftDir, `${uid}.json`);
    const getDraft = (uid) => { const d = readJSON(draftPath(uid), null); return d && d.at > Date.now() - 24 * 3600 * 1000 ? d : null; };
    const saveDraft = (uid, d) => writeJSON(draftPath(uid), d);
    const dropDraft = (uid) => { try { fs.unlinkSync(draftPath(uid)); } catch { /* yo'q */ } };

    const freeUploadsLeft = (uid) => (isPremium(uid) ? Infinity : Math.max(0, P().freeUploads - (userOf(uid)?.uploadsUsed || 0)));
    function countUpload(uid) {
        const db = getDb(); const u = db.users[uid];
        if (!u) return;
        u.uploadsUsed = (u.uploadsUsed || 0) + 1;
        const today = new Date().toISOString().slice(0, 10);
        if (u.uploadDay?.date !== today) u.uploadDay = { date: today, count: 0 };
        u.uploadDay.count++;
        saveDb(db);
    }
    const dailyCapReached = (uid) => { const d = userOf(uid)?.uploadDay; return !isAdmin(uid) && d?.date === new Date().toISOString().slice(0, 10) && d.count >= P().dailyUploadCap; };

    function introText(uid) {
        const u = userOf(uid);
        const left = freeUploadsLeft(uid);
        return T(u, 'up_intro', { quota: left === Infinity ? '' : left > 0 ? T(u, 'up_quota_free') : T(u, 'up_quota_used') });
    }
    const cancelKb = (u) => Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_up_cancel'), 'up:no')]]);

    // ─── 1-qadam: ko'rsatma ────────────────────────────────────
    async function showIntro(ctx) {
        const uid = ctx.from.id;
        const u = userOf(uid);
        if (!u?.isRegistered) return ctx.reply('⚠️ /start');
        ctx.session.upState = 'UPLOAD_WAIT_FILE';
        return ctx.replyWithHTML(introText(uid), cancelKb(u));
    }
    bot.hears(i18n.t('uz', 'btn_upload'), (ctx) => showIntro(ctx));
    bot.command('yuklash', (ctx) => showIntro(ctx));

    // ─── 2–4-qadam: faylni qabul qilish va o'qish ─────────────
    const busyOther = (s) => !!(s.adminStep || s.waitingForReceipt || Object.keys(s).some((k) => k.startsWith('waitingFor') && s[k]));
    async function receive(ctx, { buffer: preBuffer, fileId, fileName, fileSize, isPhoto }) {
        const s = ctx.session;
        const uid = ctx.from.id;
        const u = userOf(uid);
        if (!u?.isRegistered) return ctx.reply('⚠️ /start');
        const ext = isPhoto ? '.jpg' : path.extname(fileName || '').toLowerCase();
        if (![...TEXT_EXT, ...IMAGE_EXT].includes(ext)) return ctx.reply(T(u, 'up_bad_format'));
        if (fileSize > LIMITS.maxFileMb * 1024 * 1024) return ctx.reply(T(u, 'up_too_big'));
        if (dailyCapReached(uid)) return ctx.reply(T(u, 'up_daily_cap'));
        if (s.uploadBusyUntil && s.uploadBusyUntil > Date.now()) return ctx.reply(T(u, 'up_busy'));
        s.uploadBusyUntil = Date.now() + 5 * 60 * 1000;
        s.upState = 'UPLOAD_PROCESSING';

        const status = await ctx.replyWithHTML(T(u, 'up_reading'));
        const setStatus = (text, extra = {}) => ctx.telegram.editMessageText(ctx.chat.id, status.message_id, undefined, text, { parse_mode: 'HTML', ...extra }).catch(() => {});
        const t0 = Date.now(); let tDl = 0, tParse = 0;
        try {
            let buffer = preBuffer;
            if (!buffer) {
                const link = await ctx.telegram.getFileLink(fileId);
                const res = await fetch(link.href);
                if (!res.ok) throw new Error(`download ${res.status}`);
                buffer = Buffer.from(await res.arrayBuffer());
            }
            tDl = Date.now() - t0;
            const fHash = library.fileHash(buffer);
            const cachedFile = library.fileInfo(fHash);
            let questions = null;
            let fromFileCache = false;
            if (cachedFile?.testId && library.getTest(cachedFile.testId)) {
                questions = library.questionsOf(cachedFile.testId).map((q) => ({ q: q.q, options: q.options, correct: q.a ? q.options.indexOf(q.a) : null, bankHash: q._id, aiGuess: q.source === 'ai' }));
                fromFileCache = true;
            }
            if (!questions) questions = await extractQuestions(ctx, u, { buffer, fileName: isPhoto ? 'photo.jpg' : fileName, ext, setStatus });
            tParse = Date.now() - t0 - tDl;
            if (questions === NEED_PREMIUM) {
                // Qoralama: fayl havolasi saqlanadi — to'lovdan keyin "Davom ettirish" bilan qayta o'qiladi
                saveDraft(uid, { at: Date.now(), pendingAi: 'extract', file: { fileId, fileName, fileSize, isPhoto }, fileName: isPhoto ? 'Rasm' : fileName, questions: [] });
                s.upState = null;
                await ctx.telegram.deleteMessage(ctx.chat.id, status.message_id).catch(() => {});
                return payments.showPremium(ctx, { header: T(u, 'up_need_ai_extract') });
            }
            if (!questions) return; // xabar extractQuestions ichida
            if (!questions.length) { s.upState = null; return setStatus(T(u, 'up_none')); }

            // Fayl ichidagi takrorlar va maksimal 1000 savol
            const seen = new Set();
            questions = questions.filter((q) => { const k = bank.hashOf(q.q, q.options); if (seen.has(k)) return false; seen.add(k); return true; });
            const originalCount = questions.length;
            questions = questions.slice(0, P().maxQuestionsPerFile);

            // Bankdan javoblar va moslik
            const before = questions.filter((q) => q.correct !== null && q.correct !== undefined).length;
            const an = bank.analyze(questions);
            const hashes = questions.map((q) => q.bankHash || bank.hashOf(q.q, q.options));
            const match = library.findMatch(hashes, { userId: uid });
            const answered = questions.filter((q) => q.correct !== null && q.correct !== undefined).length;
            console.log(`[Upload] ${uid} ${fileName}: ${questions.length} savol · yuklab olish ${tDl} ms · o'qish ${tParse} ms · bank ${Date.now() - t0 - tDl - tParse} ms`);

            const draft = {
                at: Date.now(), fileHash: fHash, fileName: isPhoto ? 'Rasm' : fileName, questions, originalCount, file: fileId ? { fileId, fileName, fileSize, isPhoto } : null,
                match: match && match.kind === 'match' ? { testId: match.test.id, ratio: match.ratio } : null, fromBank: an.filled,
            };
            saveDraft(uid, draft);

            if (fromFileCache) await setStatus(T(u, 'up_cached_file'));
            // Aynan shu test kabinetda bo'lsa — yuklash hisoblanmaydi
            if (draft.match && library.hasTest(uid, draft.match.testId)) {
                dropDraft(uid); s.upState = null;
                const msg = T(u, 'up_already');
                return fromFileCache ? ctx.replyWithHTML(msg, doneKb(u, draft.match.testId)) : setStatus(msg, doneKb(u, draft.match.testId));
            }
            // Fayl xeshi mos kelsa — 6-qadamga o'tamiz (namuna va nom so'ralmaydi)
            if (fromFileCache && draft.match) return finalize(ctx, uid);

            s.upState = 'UPLOAD_CONFIRM';
            const missing = questions.length - answered;
            const q0 = questions.find((q) => q.correct !== null && q.correct !== undefined) || questions[0];
            const sample = `1. ${esc(q0.q)}\n${q0.options.map((o, i) => `${i === q0.correct ? '✅' : '▫️'} ${esc(o)}`).join('\n')}`;
            const text = T(u, 'up_found', {
                n: questions.length, trimmed: originalCount > questions.length ? T(u, 'up_trimmed', { n: originalCount }) : '', answered,
                bank: an.filled ? T(u, 'up_from_bank', { n: an.filled }) : '',
                missing: missing ? T(u, !ai.isEnabled() ? 'up_missing_off' : isPremium(uid) ? 'up_missing' : 'up_missing_premium', { n: missing }) : '', sample,
                assumed: questions.filter((q) => q.assumedFirst).length > questions.length / 2 ? T(u, 'up_assumed_first') : '',
            });
            const kb = Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_up_ok'), 'up:ok'), Markup.button.callback(T(u, 'btn_up_cancel'), 'up:no')]]);
            return fromFileCache ? ctx.replyWithHTML(text.slice(0, 4000), kb) : setStatus(text.slice(0, 4000), kb);
        } catch (err) {
            console.error('[Upload]', err);
            s.upState = null;
            await setStatus(err.userMessage || "❌ Faylni o'qishda xatolik. Boshqa formatda (.docx yoki .txt) yuborib ko'ring.");
        } finally {
            s.uploadBusyUntil = 0;
        }
    }

    // 3-qadam: parser → AI. null qaytsa — xabar allaqachon yuborilgan
    // AI ishlamayotganini foydalanuvchiga aytish (adminga murojaat tugmasi bilan) va adminni ogohlantirish
    let lastAdminAlert = 0;
    async function aiUnavailable(u, setStatus, reason) {
        const url = adminContactUrl();
        await setStatus(T(u, 'up_ai_off'), url ? Markup.inlineKeyboard([[Markup.button.url(T(u, 'btn_contact_admin'), url)]]) : {});
        if (Date.now() - lastAdminAlert > 3600 * 1000) {
            lastAdminAlert = Date.now();
            notifyAdmin(`⚠️ <b>AI ishlamayapti</b> — talaba AI kerak bo'lgan fayl yukladi.\nSabab: ${esc(reason || "ANTHROPIC_API_KEY o'rnatilmagan")}\n\nRender → Environment → ANTHROPIC_API_KEY ni tekshiring yoki console.anthropic.com da hisobni to'ldiring.`);
        }
        return null;
    }

    // NEED_PREMIUM — fayl AI'siz o'qilmaydi, foydalanuvchi esa Premium emas (receive paywall ko'rsatadi)
    const NEED_PREMIUM = Symbol('need_premium');
    async function extractQuestions(ctx, u, { buffer, fileName, ext, setStatus }) {
        const uid = ctx.from.id;
        const viaMedia = async (mediaType) => {
            if (!ai.isEnabled()) return aiUnavailable(u, setStatus);
            if (!isPremium(uid)) return NEED_PREMIUM;
            await setStatus(T(u, 'up_ai_reading'));
            try { return parser.normalizeQuestions(await ai.extractFromMedia(buffer, mediaType, { userId: uid })); }
            catch (e) {
                if (e.code === 'user_limit') { await setStatus(e.userMessage); return null; }
                if (e.unavailable) return aiUnavailable(u, setStatus, e.message);
                throw e;
            }
        };
        if (IMAGE_EXT.includes(ext)) return viaMedia(ai.MEDIA_TYPES[ext] || 'image/jpeg');

        const content = await parser.extractContent(buffer, fileName);
        let questions = parser.parseContent(content);
        const rawText = content.type === 'rows' ? content.rows.map((r) => r.join('\t')).join('\n') : content.text || '';
        // Skaner qilingan PDF: matn yo'q — AI hujjatni o'zi o'qiydi
        if (ext === '.pdf' && rawText.replace(/\s/g, '').length < 50) return viaMedia('application/pdf');
        // Shubhali natija: savollar kam, ko'pida variant/javob yo'q yoki jadvaldagi qatorlarning yarmidan kami o'qildi
        const dataRows = content.type === 'rows' ? content.rows.filter((r) => (r || []).filter((c) => String(c ?? '').trim()).length >= 3).length : 0;
        const suspicious = questions.length < 3 || questions.filter((q) => q.options.length >= 2).length < questions.length * 0.7
            || (dataRows >= 10 && questions.length < dataRows * 0.5);
        if (!suspicious) return questions;
        if (!rawText || rawText.trim().length < 30) { await setStatus(T(u, 'up_no_text')); return null; }
        if (!ai.isEnabled()) { if (questions.length) return questions; return aiUnavailable(u, setStatus); }
        if (!isPremium(uid)) return NEED_PREMIUM;
        await setStatus(T(u, 'up_ai_reading'));
        let r;
        try {
            r = await ai.extractQuestions(rawText, {
                userId: uid, maxChars: isPremium(uid) ? undefined : LIMITS.freeAiExtractChars, cache: bank.aiCache,
                onProgress: ({ done, total, questions: n }) => (total > 1 ? setStatus(T(u, 'up_progress', { done, total, n })) : null),
            });
        } catch (e) {
            if (!e.unavailable && e.code !== 'user_limit') throw e;
            if (questions.length) return questions; // parser topganlari bilan davom etamiz
            if (e.code === 'user_limit') { await setStatus(e.userMessage); return null; }
            return aiUnavailable(u, setStatus, e.message);
        }
        const fromAi = parser.normalizeQuestions(r.questions);
        return fromAi.length >= questions.length ? fromAi : questions;
    }

    bot.on('document', async (ctx, next) => {
        const s = ctx.session || {};
        if (busyOther(s)) return next();
        const doc = ctx.message.document;
        const ext = path.extname(doc.file_name || '').toLowerCase();
        const isImage = IMAGE_EXT.includes(ext) || /^image\//.test(doc.mime_type || '');
        if (!TEXT_EXT.includes(ext) && !isImage) return s.upState === 'UPLOAD_WAIT_FILE' ? ctx.reply(T(userOf(ctx.from.id), 'up_bad_format')) : next();
        return receive(ctx, { fileId: doc.file_id, fileName: doc.file_name || 'fayl', fileSize: doc.file_size || 0, isPhoto: false });
    });
    bot.on('photo', async (ctx, next) => {
        const s = ctx.session || {};
        if (s.upState !== 'UPLOAD_WAIT_FILE' || busyOther(s)) return next();
        const ph = ctx.message.photo[ctx.message.photo.length - 1];
        return receive(ctx, { fileId: ph.file_id, fileName: 'photo.jpg', fileSize: ph.file_size || 0, isPhoto: true });
    });

    // ─── 5-qadam: nom va maxfiylik ─────────────────────────────
    const suggestName = (fileName) => {
        const base = path.basename(String(fileName || ''), path.extname(String(fileName || ''))).replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!base || /^(photo|rasm|test|file|fayl|document|doc)\s*\d*$/i.test(base)) return null;
        return (base[0].toUpperCase() + base.slice(1)).slice(0, 60);
    };
    async function askName(ctx, uid, draft) {
        const u = userOf(uid);
        ctx.session.upState = 'UPLOAD_NAME';
        const sug = suggestName(draft.fileName);
        const rows = [];
        if (sug) rows.push([sug]);
        rows.push([T(u, 'btn_up_cancel')]);
        return ctx.replyWithHTML(T(u, 'up_ask_name'), Markup.keyboard(rows).resize().oneTime());
    }
    i18n.add({ uz: { btn_up_cancel_kb: '❌ Bekor qilish' }, ru: { btn_up_cancel_kb: '❌ Отмена' } });

    // ─── 6–8-qadam: kutubxona, limit, yakun ────────────────────
    const doneKb = (u, testId) => Markup.inlineKeyboard([
        [Markup.button.callback(T(u, 'btn_learn_start'), `st:b:lt_${testId}`), Markup.button.callback(T(u, 'btn_view_q'), `st:f:lt_${testId}`)],
        [Markup.button.callback(i18n.t(L(u), 'btn_menu'), 'up:menu')],
    ]);

    // Qaror (handle_upload): mavjud testga ulash / yangi test / paywall
    async function finalize(ctx, uid) {
        const u = userOf(uid);
        const draft = getDraft(uid);
        if (!draft) { ctx.session.upState = null; return ctx.reply(T(u, 'up_expired_draft')); }
        const premium = isPremium(uid);
        const matchTest = draft.match ? library.getTest(draft.match.testId) : null;

        if (matchTest && library.hasTest(uid, matchTest.id)) { dropDraft(uid); ctx.session.upState = null; return ctx.replyWithHTML(T(u, 'up_already'), doneKb(u, matchTest.id)); }

        if (!premium && freeUploadsLeft(uid) <= 0) {
            if (matchTest) {
                const header = T(u, 'up_paywall_preview', { name: esc(matchTest.title), total: library.questionsOf(matchTest.id).length, users: library.usersCount(matchTest.id) });
                ctx.session.upState = null;
                return payments.showPremium(ctx, { header, pendingTestId: matchTest.id });
            }
            return paywallKeepDraft(ctx, u);
        }

        if (matchTest) {
            // ≥ 80% moslik: mavjud testga ulanish (bu ham 1 ta yuklash hisoblanadi)
            const added = matchTest.isPrivate ? 0 : library.addToTest(matchTest.id, draft.questions);
            library.link(uid, matchTest.id, { freeCount: P().freeQuestions });
            countUpload(uid);
            library.rememberFile(draft.fileHash, { testId: matchTest.id });
            const queued = premium ? queueUnanswered(uid, matchTest.id) : 0;
            dropDraft(uid); ctx.session.upState = null;
            const v = library.visibleFor(uid, matchTest.id, premium, P().freeQuestions);
            const rows = [[Markup.button.callback(T(u, 'btn_learn_start'), `st:b:lt_${matchTest.id}`)]];
            if (v.locked) rows[0].push(Markup.button.callback(T(u, 'btn_unlock_all'), 'pm:open'));
            const text = T(u, 'up_match', { users: library.usersCount(matchTest.id), added: added ? T(u, 'up_match_added', { n: added }) : '', open: v.visible.length, locked: v.locked ? T(u, 'up_locked', { n: v.locked }) : '' })
                + (queued ? T(u, 'up_done_ai', { n: queued }) : '');
            return ctx.replyWithHTML(text, Markup.inlineKeyboard(rows));
        }
        // Yangi test: javobsiz savollar bor → Premium: AI hozir topadi, keyin nom; bepul: Premium taklifi
        const missing = draft.questions.filter((q) => q.correct === null || q.correct === undefined).length;
        if (missing && ai.isEnabled() && !draft.skipAi) {
            if (!premium) return paywallAi(ctx, u, draft, missing);
            await solveDraft(ctx, uid, draft);
        }
        return askName(ctx, uid, getDraft(uid) || draft);
    }

    // Bepul talaba + javobsiz savollar: Premium taklifi (qoralama saqlanadi, to'lovdan keyin bot o'zi davom ettiradi)
    async function paywallAi(ctx, u, draft, missing) {
        draft.pendingAi = 'solve'; saveDraft(ctx.from.id, draft);
        ctx.session.upState = null;
        await payments.showPremium(ctx, { header: T(u, 'up_need_ai_solve', { n: missing }) });
        const answered = draft.questions.length - missing;
        if (answered >= 5) {
            return ctx.reply('👇', Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_up_noai', { n: answered }), 'up:noai')], [Markup.button.callback(T(u, 'btn_up_cancel'), 'up:no')]]));
        }
    }

    // Premium: javobsiz savollarga AI javobni HOZIR topadi (40 talik bo'laklar, 3 tadan parallel), keyin nom so'raladi
    async function solveDraft(ctx, uid, draft) {
        const u = userOf(uid);
        bank.addQuestions(draft.questions); // bankHash'lar (testga bog'lanmaydi)
        const todo = draft.questions.map((q, i) => ({ i, q })).filter((x) => x.q.correct === null || x.q.correct === undefined);
        if (!todo.length) return;
        const status = await ctx.replyWithHTML(T(u, 'up_solving', { done: 0, total: todo.length }));
        const setStatus = (text) => ctx.telegram.editMessageText(ctx.chat.id, status.message_id, undefined, text, { parse_mode: 'HTML' }).catch(() => {});
        const chunks = [];
        for (let k = 0; k < todo.length; k += 40) chunks.push(todo.slice(k, k + 40));
        let done = 0, found = 0, stop = false;
        const subject = suggestName(draft.fileName) || undefined;
        const work = async (chunk) => {
            if (stop) return;
            try {
                const answers = await ai.solveMissing(chunk.map((x) => ({ id: x.i, q: x.q.q, options: x.q.options })), { subject, userId: uid });
                for (const a of answers) {
                    const q = draft.questions[a.id];
                    if (!q || a.correct < 0 || a.correct >= q.options.length) continue;
                    q.correct = a.correct; q.aiGuess = true; q.confidence = a.confidence;
                    bank.setAiAnswer(q, a.correct, a.confidence);
                    found++;
                }
            } catch (e) {
                // Limit / AI ishlamayapti — qolganlari test yaratilgach umumiy navbatga tushadi
                if (e.code === 'user_limit' || e.unavailable) stop = true;
                else console.error('[solveDraft]', e.message);
            }
            done += chunk.length;
            await setStatus(T(u, 'up_solving', { done: Math.min(done, todo.length), total: todo.length }));
        };
        for (let k = 0; k < chunks.length; k += 3) await Promise.all(chunks.slice(k, k + 3).map(work));
        bank.flush();
        saveDraft(uid, draft);
        const left = todo.length - found;
        await setStatus(T(u, 'up_solved', { n: found }) + (left ? T(u, 'up_solve_partial', { n: left }) : ''));
    }

    // Yangi test uchun paywall: qoralama saqlanadi, to'lovdan keyin "davom etish" bosiladi
    async function paywallKeepDraft(ctx, u) {
        const d = getDraft(ctx.from.id); if (d && !d.pendingAi) { d.pendingAi = 'quota'; saveDraft(ctx.from.id, d); }
        await payments.showPremium(ctx, { header: T(u, 'up_paywall'), pendingTestId: null });
        return ctx.reply('👇', Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_up_ok'), 'up:ok'), Markup.button.callback(T(u, 'btn_up_cancel'), 'up:no')]]));
    }

    async function createFromDraft(ctx, uid, isPrivate) {
        const u = userOf(uid);
        const draft = getDraft(uid);
        if (!draft?.name) { ctx.session.upState = null; return ctx.reply(T(u, 'up_expired_draft')); }
        const premium = isPremium(uid);
        if (!premium && freeUploadsLeft(uid) <= 0) return paywallKeepDraft(ctx, u);
        const t = library.createTest({ ownerId: uid, title: draft.name, isPrivate, questions: draft.questions, univId: u.univId || null, univKey: univKeyOf(u) });
        library.link(uid, t.id, { customName: null, isPrivate, freeCount: P().freeQuestions });
        countUpload(uid);
        library.rememberFile(draft.fileHash, { testId: t.id });
        const queued = premium ? queueUnanswered(uid, t.id) : 0;
        dropDraft(uid); ctx.session.upState = 'UPLOAD_DONE';
        const v = library.visibleFor(uid, t.id, premium, P().freeQuestions);
        const lockedTxt = v.locked ? `\n\n${i18n.t(L(u), 'lock_line', { n: v.locked })}` : '';
        await ctx.reply('✅', Markup.removeKeyboard()).catch(() => {});
        const kb = doneKb(u, t.id);
        if (v.locked) kb.reply_markup.inline_keyboard.splice(1, 0, [Markup.button.callback(T(u, 'btn_unlock_all'), 'pm:open')]);
        await ctx.replyWithHTML(T(u, 'up_done', { name: esc(draft.name), ai: queued ? T(u, 'up_done_ai', { n: queued }) : '', locked: lockedTxt }), kb);
        await onPublicTest(ctx, uid, t); // universitetida birinchi test bonusi
    }

    bot.action(/^up:(\w+)$/, async (ctx) => {
        const act = ctx.match[1];
        const uid = ctx.from.id;
        const u = userOf(uid);
        await ctx.answerCbQuery().catch(() => {});
        if (act === 'no') {
            dropDraft(uid); ctx.session.upState = null;
            await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
            await ctx.reply(T(u, 'up_cancelled'), Markup.removeKeyboard()).catch(() => {});
            return showSubjectMenu(ctx);
        }
        if (act === 'menu') { ctx.session.upState = null; return showSubjectMenu(ctx); }
        if (act === 'intro') return showIntro(ctx);
        if (act === 'resume' || act === 'noai') {
            await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
            const d = getDraft(uid);
            if (!d) return ctx.reply(T(u, 'up_expired_draft'));
            if (act === 'noai') { d.skipAi = true; delete d.pendingAi; saveDraft(uid, d); return askName(ctx, uid, d); }
            if (!isPremium(uid)) return payments.showPremium(ctx);
            const pending = d.pendingAi; delete d.pendingAi; saveDraft(uid, d);
            if (pending === 'extract' && d.file) { dropDraft(uid); return receive(ctx, d.file); }
            return finalize(ctx, uid);
        }
        if (act === 'ok') { await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {}); return finalize(ctx, uid); }
        if (act === 'pub' || act === 'priv') { await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {}); return createFromDraft(ctx, uid, act === 'priv'); }
    });

    // Nom kiritish (UPLOAD_NAME)
    bot.on('text', async (ctx, next) => {
        const s = ctx.session || {};
        if (s.upState !== 'UPLOAD_NAME' && s.upState !== 'UPLOAD_WAIT_FILE') return next();
        const text = (ctx.message.text || '').trim();
        const uid = ctx.from.id;
        const u = userOf(uid);
        const isCancel = text === T(u, 'btn_up_cancel') || text === '❌ Bekor qilish' || text === '🚫 Bekor qilish';
        if (s.upState === 'UPLOAD_WAIT_FILE') {
            // Fayl kutilmoqda, lekin boshqa tugma bosildi — kutishni bekor qilamiz
            s.upState = null;
            if (isCancel) { await ctx.reply(T(u, 'up_cancelled')); return showSubjectMenu(ctx); }
            return next();
        }
        if (isCancel || text.startsWith('/') || i18n.isKnownButton(text)) {
            dropDraft(uid); s.upState = null;
            await ctx.reply(T(u, 'up_cancelled'), Markup.removeKeyboard()).catch(() => {});
            return isCancel ? showSubjectMenu(ctx) : next();
        }
        if (text.length < 2 || text.length > 80) return ctx.reply(T(u, 'up_bad_name'));
        const draft = getDraft(uid);
        if (!draft) { s.upState = null; return ctx.reply(T(u, 'up_expired_draft')); }
        draft.name = text;
        saveDraft(uid, draft);
        // Test faqat yuklagan talabaning o'zi uchun (umumiy/shaxsiy so'ralmaydi).
        // Boshqalar xuddi shu savollarni yuklasa — javoblar baribir savollar bankidan olinadi (AI'siz)
        return createFromDraft(ctx, uid, true);
    });

    // ─── 7-qadam: AI navbati (javobsiz savollar) ───────────────
    const queuePath = path.join(DATA_DIR, 'ai_queue.json');
    const getQueue = () => readJSON(queuePath, []);
    const saveQueue = (q) => writeJSON(queuePath, q);
    function queueUnanswered(uid, testId) {
        if (!ai.isEnabled()) return 0;
        const pending = library.questionsOf(testId).filter((q) => !q.a).map((q) => q._id);
        if (!pending.length) return 0;
        const q = getQueue();
        const job = q.find((j) => j.testId === testId);
        if (job) { job.hashes = [...new Set([...job.hashes, ...pending])]; if (!job.notify.includes(String(uid))) job.notify.push(String(uid)); }
        else q.push({ testId, hashes: pending, notify: [String(uid)], at: Date.now(), tries: 0 });
        saveQueue(q);
        setImmediate(() => runQueue().catch((e) => console.error('[ai-queue]', e.message)));
        return pending.length;
    }
    let queueRunning = false;
    let budgetPauseUntil = 0;
    const qStat = { lastRunAt: null, lastDoneAt: null, lastError: null, lastErrorAt: null, answered: 0 };
    // Admin panel uchun: navbat holati
    function queueStatus() {
        const q = getQueue();
        return {
            jobs: q.map((j) => ({ testId: j.testId, title: library.getTest(j.testId)?.title || j.testId, questions: j.hashes.length, users: j.notify.length, tries: j.tries || 0, at: j.at })),
            questions: q.reduce((n, j) => n + j.hashes.length, 0), running: queueRunning, aiEnabled: ai.isEnabled(),
            pausedUntil: budgetPauseUntil > Date.now() ? budgetPauseUntil : null, ...qStat,
        };
    }
    function runQueueNow() { budgetPauseUntil = 0; setImmediate(() => runQueue().catch((e) => console.error('[ai-queue]', e.message))); }
    async function runQueue() {
        if (queueRunning || Date.now() < budgetPauseUntil || !ai.isEnabled()) return;
        queueRunning = true;
        qStat.lastRunAt = Date.now();
        let skipped = 0; // kunlik limiti tugagan foydalanuvchilarning ishlari (hammasi shunday bo'lsa — to'xtaymiz)
        try {
            for (;;) {
                const q = getQueue();
                const job = q[0];
                if (!job) break;
                const t = library.getTest(job.testId);
                const items = job.hashes.map((h, i) => ({ id: i, h, e: bank.toQuestion(h) })).filter((x) => x.e && !x.e.a);
                if (!t || !items.length) { saveQueue(q.slice(1)); continue; }
                let answers;
                try {
                    answers = await ai.solveMissing(items.map((x) => ({ id: x.id, q: x.e.q, options: x.e.options })), { subject: t.title, userId: job.notify[0] });
                } catch (e) {
                    // Yuklovchining kunlik AI limiti tugagan: ish navbat oxiriga, urinish sanalmaydi (ertaga davom etadi)
                    if (e.code === 'user_limit') { saveQueue([...q.slice(1), job]); qStat.lastError = `Foydalanuvchi kunlik AI limiti: ${job.notify[0]}`; qStat.lastErrorAt = Date.now(); if (++skipped >= q.length) break; continue; }
                    if (e.unavailable) { budgetPauseUntil = Date.now() + 30 * 60 * 1000; qStat.lastError = `AI ishlamayapti: ${e.message}`; qStat.lastErrorAt = Date.now(); console.log('[ai-queue] oylik budjet tugagan — navbat kutadi'); break; }
                    job.tries = (job.tries || 0) + 1;
                    console.error('[ai-queue]', e.message);
                    qStat.lastError = e.message; qStat.lastErrorAt = Date.now();
                    // 3 marta xato — oxiriga suriladi, keyinroq qayta urinadi
                    const rest = q.slice(1);
                    if (job.tries < 3) rest.push(job);
                    saveQueue(rest);
                    if (job.tries >= 3) console.error('[ai-queue] tashlab ketildi:', job.testId);
                    break;
                }
                let n = 0;
                for (const a of answers) { const it = items.find((x) => x.id === a.id); if (it) { bank.setAiAnswer({ ...it.e, bankHash: it.h }, a.correct, a.confidence); n++; } }
                bank.flush();
                qStat.answered += n; qStat.lastDoneAt = Date.now();
                saveQueue(getQueue().filter((j) => j.testId !== job.testId));
                for (const uid of job.notify) {
                    const u = userOf(uid);
                    const name = library.linkOf(uid, t.id)?.customName || t.title;
                    await tgFor(u).sendMessage(uid, T(u, 'up_ai_done', { name: esc(name), n }), { parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_learn_start'), `st:b:lt_${t.id}`)]]) }).catch(() => {});
                }
            }
        } finally { queueRunning = false; }
    }
    // Budjet yangilanganda yoki qayta ishga tushganda navbat davom etadi
    setInterval(() => runQueue().catch((e) => console.error('[ai-queue]', e.message)), 10 * 60 * 1000).unref?.();
    setTimeout(() => runQueue().catch(() => {}), 15000).unref?.();

    // ─── Eski shaxsiy testlar menyusi (ut:*) → yangi kabinet ───
    bot.action(/^ut:(\w+):(\w+)$/, async (ctx) => { await ctx.answerCbQuery().catch(() => {}); return deps.showTests(ctx); });
    bot.command('testlarim', (ctx) => deps.showTests(ctx));

    // ─── "💡 Tushuntirish" (show_explanation) ───────────────────
    async function handleExplanation(ctx) {
        const s = ctx.session;
        const uid = ctx.from.id;
        const qData = s.activeList?.[s.index];
        if (!qData) return ctx.answerCbQuery('Xatolik: savol topilmadi.');
        let hint = qData.hint?.trim() || readHints()[hintKey(qData.q, qData.a)];
        if (!hint && !ai.isEnabled()) return ctx.answerCbQuery("⚠️ Bu savolga tushuntirish qo'shilmagan.", { show_alert: true });
        const privileged = isPremium(uid);
        const limit = privileged ? LIMITS.vipExplainDaily : LIMITS.freeExplainDaily;
        if (!hint && !useDailyQuota(uid, 'explainDaily', limit)) {
            await ctx.answerCbQuery(privileged ? '⏳ Bugungi limit tugadi.' : `🔒 Bugungi ${limit} ta bepul tushuntirish tugadi.`, { show_alert: true });
            if (!privileged) return ctx.replyWithHTML('⭐ Premium bilan kuniga 100 tagacha AI tushuntirish.', Markup.inlineKeyboard([[Markup.button.callback('⭐ Premium', 'pm:open')]]));
            return;
        }
        if (!hint) {
            if (timers[uid]) clearTimeout(timers[uid]);
            await ctx.answerCbQuery('🤖 AI tushuntirish yozmoqda...');
            const subject = s.currentSubject?.startsWith('lt_') ? library.getTest(s.currentSubject.slice(3))?.title : s.currentSubject;
            try {
                hint = await ai.explainQuestion({ q: qData.q.replace(/^🤖 /, ''), options: qData.options, answer: qData.a, subject, userId: uid });
            } catch (err) {
                console.error('[AI explain]', err.message);
                return ctx.reply(err.userMessage || '⚠️ AI xatolik.');
            }
            qData.hint = hint;
            const all = readHints();
            all[hintKey(qData.q, qData.a)] = hint;
            fs.writeFileSync(hintsPath, JSON.stringify(all));
        } else {
            await ctx.answerCbQuery('🔍 Tushuntirish');
        }
        const progress = `${s.index + 1}/${s.activeList.length}`;
        let text = `🔢 <b>${progress}</b>\n\n❓ <b>${esc(qData.q)}</b>\n\n━━━━━━━━━━\n💡 <b>TUSHUNTIRISH:</b>\n${esc(hint)}\n━━━━━━━━━━\n\n`;
        if (!s.isTurbo && !s.awaitNext) (s.currentOptions || []).forEach((opt, i) => { text += `<b>${LABELS[i]})</b> ${esc(opt)}\n\n`; });
        else text += `✅ <b>TO'G'RI JAVOB:</b>\n<code>${esc(qData.a)}</code>`;
        const keyboard = ctx.callbackQuery.message.reply_markup;
        try {
            if (ctx.callbackQuery.message.photo) await ctx.editMessageCaption(text.slice(0, 1024), { parse_mode: 'HTML', reply_markup: keyboard });
            else await ctx.editMessageText(text, { parse_mode: 'HTML', reply_markup: keyboard });
        } catch {
            await ctx.replyWithHTML(`💡 <b>TUSHUNTIRISH:</b>\n${esc(hint)}`);
        }
    }

    // sendQuestion oxirida eski shaxsiy testlar uchun (endi ishlatilmaydi — moslik uchun)
    async function finishPersonalTest(ctx, s) { s.personalTestId = null; onTestFinished(); return showSubjectMenu(ctx); }

    const FEATURE_INTRO = '';
    // To'lovdan keyin: AI yoki limit kutayotgan qoralama bo'lsa — "Davom ettirish" tugmasi
    async function onPremiumActivated(uid) {
        const d = getDraft(uid);
        if (!d?.pendingAi) return;
        const u = userOf(uid);
        await tgFor(u).sendMessage(uid, T(u, 'up_resume'), Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_up_resume'), 'up:resume')]])).catch(() => {});
    }

    return { finishPersonalTest, handleExplanation, FEATURE_INTRO, store, LIMITS, DEFAULT_LIMITS, LIMIT_KEYS, runQueue, queueUnanswered, receive, queueStatus, runQueueNow, onPremiumActivated };
};
