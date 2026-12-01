'use strict';
// ============================================================
// RO'YXATDAN O'TISH (/start) + GURUHLAR
//  Holatlar: REG_NAME → REG_PHONE → REG_UNIVERSITY → MAIN_MENU
//  1. Ism: 2–50 belgi, faqat harflar (va o'zbekcha ismlar uchun ' -), probel
//  2. Telefon: faqat "📱 Raqamni ulashish" tugmasi (request_contact). contact.user_id == from.id shart
//  3. Universitet: talaba nomini yozadi — qanday yozsa, shunday saqlanadi (ro'yxat ko'rsatilmaydi)
//  Guruh havolasi: t.me/<bot>?start=grp_<kod> — universitet avtomatik
// ============================================================

const path = require('path');
const crypto = require('crypto');
const { Markup } = require('telegraf');
const U = require('./universities');
const i18n = require('./i18n');

i18n.add({
    uz: {
        welcome: "👋 <b>Assalomu alaykum!</b> Bu bot universitet testlarini tez va oson yodlashga yordam beradi. Ro'yxatdan o'tish 30 soniya oladi.",
        ask_name: '✍️ Ismingizni kiriting:',
        bad_name: "❌ Ism 2–50 belgidan iborat bo'lsin va faqat harflardan tashkil topsin (emoji va raqamsiz). Qaytadan kiriting:",
        ask_phone: "📱 Telefon raqamingizni ulashing:\n\n<i>Raqam faqat premium to'lovlari va hisobingizni tiklash uchun kerak. Hech kimga berilmaydi.</i>",
        btn_share_phone: '📱 Raqamni ulashish',
        phone_button_only: '❗ Raqamni faqat pastdagi <b>📱 Raqamni ulashish</b> tugmasi orqali yuboring.',
        phone_not_yours: "❗ Bu boshqa odamning kontakti. O'zingizning raqamingizni tugma orqali yuboring.",
        ask_univ: '🎓 Universitetingiz nomini yozing:',
        bad_univ: "❌ Universitet nomi 2–100 belgidan iborat bo'lsin. Qaytadan yozing:",
        univ_results: '🔎 Universitetingizni tanlang:',
        univ_none: '😕 <b>{q}</b> bo\'yicha hech narsa topilmadi. Boshqacha yozib ko\'ring yoki shu nom bilan saqlang:',
        btn_save_raw: '➕ Ro\'yxatda yo\'q — "{q}" deb saqlash',
        univ_saved_raw: "✅ Saqlandi. Universitetingiz tez orada ro'yxatga qo'shiladi.",
        welcome_back: 'Xush kelibsiz, {name}! 😊',
        done: "✅ <b>Tayyor!</b>\n\n📤 <b>Test yuklash</b> — test faylingizni yuboring, bot uni yodlash uchun tayyorlaydi.\n🧠 <b>Yodlash</b> — har kuni takrorlang.\n⏰ Har kuni soat <b>20:00</b> da eslatma keladi (👤 Profilda o'zgartirasiz).",
        group_joined: "👥 Siz <b>{group}</b> guruhiga qo'shildingiz!",
        ask_new_name: '✍️ Yangi ismingizni kiriting:', name_saved: '✅ Ism saqlandi.',
    },
    ru: {
        welcome: '👋 <b>Здравствуйте!</b> Этот бот помогает быстро и легко заучивать тесты вуза. Регистрация займёт 30 секунд.',
        ask_name: '✍️ Введите ваше имя:',
        bad_name: '❌ Имя — 2–50 символов, только буквы (без эмодзи и цифр). Введите ещё раз:',
        ask_phone: '📱 Поделитесь номером телефона:\n\n<i>Номер нужен только для оплаты премиум и восстановления аккаунта. Никому не передаётся.</i>',
        btn_share_phone: '📱 Поделиться номером',
        phone_button_only: '❗ Отправьте номер только кнопкой <b>📱 Поделиться номером</b> ниже.',
        phone_not_yours: '❗ Это чужой контакт. Отправьте свой номер кнопкой.',
        ask_univ: '🎓 Напишите название вашего вуза:',
        bad_univ: '❌ Название вуза — 2–100 символов. Напишите ещё раз:',
        univ_results: '🔎 Выберите свой вуз:',
        univ_none: '😕 По запросу <b>{q}</b> ничего не найдено. Попробуйте иначе или сохраните как есть:',
        btn_save_raw: '➕ Нет в списке — сохранить «{q}»',
        univ_saved_raw: '✅ Сохранено. Ваш вуз скоро появится в списке.',
        welcome_back: 'С возвращением, {name}! 😊',
        done: '✅ <b>Готово!</b>\n\n📤 <b>Загрузить тест</b> — отправьте файл теста, бот подготовит его для заучивания.\n🧠 <b>Заучивание</b> — повторяйте каждый день.\n⏰ Каждый день в <b>20:00</b> придёт напоминание (меняется в 👤 Профиле).',
        group_joined: '👥 Вы вступили в группу <b>{group}</b>!',
        ask_new_name: '✍️ Введите новое имя:', name_saved: '✅ Имя сохранено.',
    },
});

// Ism: harflar, probel; o'zbekcha ismlar uchun apostrof (O'tkir) va chiziqcha ham ruxsat
const NAME_RE = /^[\p{L}][\p{L}\p{M}'ʻʼ‘’\- ]{1,49}$/u;
const okName = (n) => !!n && NAME_RE.test(n.trim()) && (n.match(/\p{L}/gu) || []).length >= 2;

module.exports = function createOnboarding(bot, deps) {
    const { DATA_DIR, getDb, saveDb, getConfig, saveConfig, ADMIN_ID, esc, showMainMenu, onRegistered, writeJSON, readJSON } = deps;
    const L = (u) => u?.lang || 'uz';
    const T = (u, k, v) => i18n.t(L(u), k, v);
    const kb = (rows) => Markup.inlineKeyboard(rows);
    const send = (ctx, text, markup) => ctx.replyWithHTML(text, markup).catch((e) => console.error('[onboarding]', e.message));

    // ─── Universitetlar: asosiy ro'yxat + admin qo'shganlar ────
    function allUniversities() {
        const extra = (getConfig().customUniversities || []).map((x) => ({ ...x, alias: x.alias || '' }));
        const ids = new Set(U.BASE_UNIVERSITIES.map((x) => x.id));
        return [...U.BASE_UNIVERSITIES, ...extra.filter((x) => !ids.has(x.id))];
    }
    const univById = (id) => allUniversities().find((x) => x.id === id);
    function univIdOf(user) {
        if (user?.univId) return user.univId;
        const n = U.norm(user?.univ || '');
        if (!n) return null;
        const hit = allUniversities().find((x) => U.norm(x.name) === n || U.norm(x.name).startsWith(n));
        return hit?.id || (n.includes('alfraganus') ? 'alfraganus' : null);
    }

    // ─── Guruhlar ──────────────────────────────────────────────
    const groupsPath = path.join(DATA_DIR, 'study_groups.json');
    const getGroups = () => readJSON(groupsPath, {});
    const saveGroups = (g) => writeJSON(groupsPath, g);
    function createGroup(owner, name) {
        const groups = getGroups();
        let code;
        do { code = crypto.randomBytes(4).toString('hex').slice(0, 6); } while (groups[code]);
        groups[code] = { code, name: String(name).slice(0, 60), owner: String(owner.id), univId: univIdOf(owner), univ: owner.univ || owner.universityRaw || '', members: [String(owner.id)], createdAt: Date.now() };
        saveGroups(groups);
        return groups[code];
    }
    function joinGroup(db, user, code) {
        const groups = getGroups();
        const g = groups[code];
        if (!g) return null;
        const uid = String(user.id);
        if (user.groupCode && user.groupCode !== code && groups[user.groupCode]) groups[user.groupCode].members = groups[user.groupCode].members.filter((m) => m !== uid);
        if (!g.members.includes(uid)) g.members.push(uid);
        user.groupCode = code;
        saveGroups(groups);
        return g;
    }
    function leaveGroup(user) {
        const groups = getGroups();
        const g = groups[user.groupCode];
        if (g) { g.members = g.members.filter((m) => m !== String(user.id)); saveGroups(groups); }
        user.groupCode = null;
    }

    // ─── Qadamlar ──────────────────────────────────────────────
    const askName = (ctx, u) => { u.step = 'REG_NAME'; return send(ctx, T(u, 'ask_name'), Markup.removeKeyboard()); };
    const askPhone = (ctx, u) => {
        u.step = 'REG_PHONE';
        return send(ctx, T(u, 'ask_phone'), Markup.keyboard([[Markup.button.contactRequest(T(u, 'btn_share_phone'))]]).resize().oneTime());
    };
    const askUniv = (ctx, u) => { u.step = 'REG_UNIVERSITY'; return send(ctx, T(u, 'ask_univ'), Markup.removeKeyboard()); };

    async function finish(ctx, db, u) {
        const wasRegistered = u.isRegistered;
        u.isRegistered = true;
        u.step = 'MAIN_MENU';
        u.registeredAt ||= Date.now();
        saveDb(db);
        if (u.pendingGroup) {
            const g = joinGroup(db, u, u.pendingGroup);
            delete u.pendingGroup;
            saveDb(db);
            if (g) await send(ctx, T(u, 'group_joined', { group: esc(g.name) }));
        }
        if (!wasRegistered) {
            await send(ctx, T(u, 'done'));
            await onRegistered(ctx, u);
        }
        return showMainMenu(ctx);
    }
    function next(ctx, db, u) {
        if (!u.name || !okName(u.name)) return askName(ctx, u);
        if (!u.phone) return askPhone(ctx, u);
        if (!u.univId && !u.universityRaw) return askUniv(ctx, u);
        return finish(ctx, db, u);
    }

    // ─── /start ────────────────────────────────────────────────
    async function handleStart(ctx) {
        const db = getDb();
        const uid = ctx.from.id;
        const payload = ctx.startPayload || '';
        let u = db.users[uid];
        const grp = payload.startsWith('grp_') ? payload.slice(4) : null;

        // Bazada bor (ro'yxatdan o'tgan) — darhol asosiy menyu
        if (u?.isRegistered) {
            if (ctx.from.username) u.username = ctx.from.username;
            if (grp) {
                const g = joinGroup(db, u, grp);
                saveDb(db);
                if (g) await send(ctx, T(u, 'group_joined', { group: esc(g.name) }));
            } else {
                saveDb(db);
                await ctx.reply(T(u, 'welcome_back', { name: u.name || ctx.from.first_name || '' })).catch(() => {});
            }
            return showMainMenu(ctx);
        }

        if (!u) u = db.users[uid] = { id: uid, score: 0, totalTests: 0, isRegistered: false, uploadsUsed: 0, createdAt: Date.now() };
        u.id = uid;
        if (ctx.from.username) u.username = ctx.from.username;
        u.lang ||= 'uz';
        if (grp && getGroups()[grp]) {
            const g = getGroups()[grp];
            u.pendingGroup = grp;
            if (g.univId) { u.univId = g.univId; u.univ = g.univ; } else if (g.univ) { u.universityRaw = g.univ; u.univStatus = 'pending'; }
        }
        await send(ctx, T(u, 'welcome'));
        const r = await next(ctx, db, u);
        saveDb(db);
        return r;
    }

    // Profil: ismni o'zgartirish / universitetni qayta tanlash
    function askNameChange(ctx) {
        const db = getDb(); const u = db.users[ctx.from.id]; if (!u) return handleStart(ctx);
        u.step = 'EDIT_NAME'; saveDb(db);
        return send(ctx, T(u, 'ask_new_name'));
    }
    function restartUniversity(ctx) {
        const db = getDb(); const u = db.users[ctx.from.id]; if (!u) return handleStart(ctx);
        u.step = 'EDIT_UNIVERSITY'; saveDb(db);
        return send(ctx, T(u, 'ask_univ'));
    }

    // ─── Universitet qidiruvi va tanlash ──────────────────────
    function univSearchReply(ctx, u, text) {
        const hits = U.search(allUniversities(), text, 5);
        ctx.session.obUnivRaw = text.slice(0, 80);
        const rows = hits.map((x) => [Markup.button.callback(x.name.slice(0, 60), `ob:u:${x.id}`)]);
        rows.push([Markup.button.callback(T(u, 'btn_save_raw', { q: text.slice(0, 30) }), 'ob:raw')]);
        return send(ctx, hits.length ? T(u, 'univ_results') : T(u, 'univ_none', { q: esc(text) }), kb(rows));
    }

    function requestUniversity(ctx, u, raw) {
        const cfg = getConfig();
        cfg.univRequests ||= {};
        const norm = U.norm(raw);
        let rid = Object.keys(cfg.univRequests).find((k) => U.norm(cfg.univRequests[k].name) === norm);
        const isNew = !rid;
        if (isNew) {
            rid = crypto.randomBytes(4).toString('hex');
            cfg.univRequests[rid] = { name: raw, by: ctx.from.id, at: Date.now(), count: 0 };
        }
        cfg.univRequests[rid].count = (cfg.univRequests[rid].count || 0) + 1;
        saveConfig(cfg);
        if (!isNew) return;
        const similar = U.search(allUniversities(), raw, 3);
        const rows = [[Markup.button.callback("✅ Yangi OTM sifatida qo'shish", `ob:ua:${rid}`)]];
        for (const x of similar) rows.push([Markup.button.callback(`🔀 ${x.name}`.slice(0, 60), `ob:um:${rid}:${x.id}`)]);
        rows.push([Markup.button.callback("❌ E'tiborsiz qoldirish", `ob:ur:${rid}`)]);
        ctx.telegram.sendMessage(ADMIN_ID, `🏛 <b>Ro'yxatda yo'q universitet</b>\n\n📛 ${esc(raw)}\n👤 ${esc(u.name || '')} (<code>${ctx.from.id}</code>)\n\nYangi qo'shasizmi yoki mavjudiga birlashtirasizmi?`, { parse_mode: 'HTML', ...kb(rows) }).catch(() => {});
    }

    // Admin qarori: shu nomni yozgan barcha pending foydalanuvchilarga qo'llanadi
    function resolveUniversityRequest(rid, univId) {
        const cfg = getConfig();
        const req = cfg.univRequests?.[rid];
        if (!req) return null;
        const norm = U.norm(req.name);
        let target = univId ? univById(univId) : null;
        if (!univId) {
            const id = `c_${rid}`;
            cfg.customUniversities ||= [];
            if (!cfg.customUniversities.some((x) => x.id === id)) cfg.customUniversities.push({ id, name: req.name, region: 'tsh', alias: '' });
            target = { id, name: req.name };
        }
        delete cfg.univRequests[rid];
        saveConfig(cfg);
        const db = getDb();
        let n = 0;
        for (const x of Object.values(db.users || {})) {
            if (x.univStatus === 'pending' && U.norm(x.universityRaw || '') === norm) { x.univId = target.id; x.univ = target.name; x.univStatus = 'ok'; n++; }
        }
        saveDb(db);
        return { target, users: n };
    }
    function listUniversityRequests() { return Object.entries(getConfig().univRequests || {}).map(([id, r]) => ({ id, ...r })); }

    bot.action(/^ob:(\w+)(?::([^:]+))?(?::(.+))?$/, async (ctx) => {
        const [, act, arg, arg2] = ctx.match;
        if (['ua', 'ur', 'um'].includes(act)) {
            if (ctx.from.id !== ADMIN_ID) return ctx.answerCbQuery("Ruxsat yo'q");
            if (act === 'ur') {
                const cfg = getConfig(); const req = cfg.univRequests?.[arg]; if (req) { delete cfg.univRequests[arg]; saveConfig(cfg); }
                await ctx.answerCbQuery('❌'); return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
            }
            const r = resolveUniversityRequest(arg, act === 'um' ? arg2 : null);
            await ctx.answerCbQuery(r ? '✅' : "So'rov topilmadi");
            return ctx.editMessageText(r ? `✅ ${esc(r.target.name)} — ${r.users} ta talaba bog'landi` : "So'rov topilmadi", { parse_mode: 'HTML' }).catch(() => {});
        }
        const db = getDb();
        const u = db.users[ctx.from.id];
        await ctx.answerCbQuery().catch(() => {});
        if (!u) return handleStart(ctx);
        if (!['REG_UNIVERSITY', 'EDIT_UNIVERSITY'].includes(u.step)) return;
        if (act === 'u') {
            const x = univById(arg);
            if (!x) return;
            u.univId = x.id; u.univ = x.name; u.region = x.region; u.univStatus = 'ok'; u.universityRaw = null;
        } else if (act === 'raw') {
            const raw = (ctx.session.obUnivRaw || '').trim();
            if (!raw) return askUniv(ctx, u);
            u.univId = null; u.univ = ''; u.universityRaw = raw; u.univStatus = 'pending';
            requestUniversity(ctx, u, raw);
            await send(ctx, T(u, 'univ_saved_raw'));
        } else return;
        await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        if (u.step === 'EDIT_UNIVERSITY') { u.step = 'MAIN_MENU'; saveDb(db); await ctx.reply('✅').catch(() => {}); return showMainMenu(ctx); }
        const r = await next(ctx, db, u);
        saveDb(db);
        return r;
    });

    // ─── Telefon: faqat request_contact tugmasi ────────────────
    bot.on('contact', async (ctx, nextMw) => {
        const db = getDb();
        const u = db.users[ctx.from.id];
        if (!u || u.step !== 'REG_PHONE') return nextMw();
        const c = ctx.message.contact;
        if (!c?.user_id || Number(c.user_id) !== Number(ctx.from.id)) return send(ctx, T(u, 'phone_not_yours'));
        u.phone = String(c.phone_number || '').replace(/[^\d+]/g, '');
        u.phoneVerifiedAt = Date.now();
        const r = await next(ctx, db, u);
        saveDb(db);
        return r;
    });

    // ─── Matnli qadamlar ───────────────────────────────────────
    bot.on('text', async (ctx, nextMw) => {
        const text = (ctx.message.text || '').trim();
        if (text.startsWith('/') || ctx.chat?.type !== 'private') return nextMw();
        const db = getDb();
        const u = db.users[ctx.from.id];
        if (!u) return handleStart(ctx);
        const step = u.step || '';
        if (u.isRegistered && !['EDIT_NAME', 'EDIT_UNIVERSITY'].includes(step)) return nextMw();
        // Profil tahriri o'rtasida menyu tugmasi bosilsa — bekor qilinadi
        if (u.isRegistered && i18n.isKnownButton(text)) { u.step = 'MAIN_MENU'; saveDb(db); return nextMw(); }
        if (!u.isRegistered && !step.startsWith('REG_')) return handleStart(ctx); // eski oqimda qolganlar

        switch (step) {
            case 'REG_NAME':
            case 'EDIT_NAME': {
                if (!okName(text)) return send(ctx, T(u, 'bad_name'));
                u.name = text.replace(/\s+/g, ' ');
                if (step === 'EDIT_NAME') { u.step = 'MAIN_MENU'; saveDb(db); await send(ctx, T(u, 'name_saved')); return showMainMenu(ctx); }
                const r = await next(ctx, db, u);
                saveDb(db);
                return r;
            }
            case 'REG_PHONE':
                return send(ctx, T(u, 'phone_button_only'), Markup.keyboard([[Markup.button.contactRequest(T(u, 'btn_share_phone'))]]).resize().oneTime());
            case 'REG_UNIVERSITY':
            case 'EDIT_UNIVERSITY': {
                // Qanday yozilsa, shunday saqlanadi — ro'yxatdan tanlash yo'q
                const name = text.replace(/\s+/g, ' ').trim();
                if (name.length < 2 || name.length > 100 || i18n.isKnownButton(name)) return send(ctx, T(u, 'bad_univ'));
                u.univ = name; u.universityRaw = name; u.univId = null; u.univStatus = 'ok';
                if (step === 'EDIT_UNIVERSITY') { u.step = 'MAIN_MENU'; saveDb(db); await send(ctx, '✅'); return showMainMenu(ctx); }
                const r = await next(ctx, db, u);
                saveDb(db);
                return r;
            }
            default:
                return nextMw();
        }
    });

    const kursLabel = (u) => (u?.kurs ? String(u.kurs) : '—');
    return {
        handleStart, askNameChange, restartUniversity, allUniversities, univById, univIdOf, getGroups, createGroup, joinGroup, leaveGroup,
        resolveUniversityRequest, listUniversityRequests, kursLabel, okName,
    };
};
