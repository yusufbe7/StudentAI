'use strict';
// ============================================================
// RO'YXATDAN O'TISH (/start) + GURUHLAR
//  1. Salomlashuv va til          ob:lang:<uz|uzc|ru>
//  2. Universitet: qidiruv / viloyat / "ro'yxatda yo'q"
//  3. Yo'nalish: qidiruv yoki yozib qo'shish
//  4. Kurs (semestr sanadan avtomatik)
//  5. Ism: Telegram'dagi ism → "To'g'ri" / "O'zgartirish"
//  Guruh havolasi: t.me/<bot>?start=grp_<kod> — universitet, yo'nalish, kurs avtomatik
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Markup } = require('telegraf');
const U = require('./universities');
const i18n = require('./i18n');

i18n.add({
    uz: {
        welcome: "👋 <b>Imtihonga tayyorlanishning eng oson yo'li.</b>\n\nUniversitetingiz testlarini yodlang, xatolaringizni takrorlang, imtihonni sinab ko'ring.\n\n🌐 Tilni tanlang · Выберите язык:",
        ask_univ: "🎓 <b>Qaysi universitetda o'qiysiz?</b>\n\nNomidan 2–3 harf yozing, masalan: <i>tatu</i>, <i>samdu</i>, <i>alfra</i>\nYoki viloyat bo'yicha tanlang 👇",
        univ_results: '🔎 Topildi. Universitetingizni tanlang:',
        univ_none: "😕 <b>{q}</b> bo'yicha hech narsa topilmadi.\n\nBoshqacha yozib ko'ring yoki ro'yxatda yo'q bo'lsa qo'shing.",
        btn_by_region: "📍 Viloyat bo'yicha",
        btn_not_listed: "➕ Ro'yxatda yo'q",
        btn_search_again: '🔍 Qaytadan qidirish',
        pick_region: '📍 Viloyatni tanlang:',
        pick_univ_region: '🎓 {region} — universitetni tanlang:',
        ask_univ_name: "✍️ Universitetingiz nomini to'liq yozing:",
        univ_requested: "✅ So'rov yuborildi. Admin tasdiqlagach ro'yxatga qo'shiladi. Hozircha davom etamiz.",
        ask_dir: "📘 <b>Yo'nalishingiz qaysi?</b>\n\nNomidan bir qismini yozing, masalan: <i>dasturiy</i>, <i>iqtisod</i>, <i>davolash</i>",
        ask_dir_popular: "📘 <b>Yo'nalishingiz qaysi?</b>\n\nTugmadan tanlang yoki nomini yozing:",
        dir_results: "🔎 Yo'nalishingizni tanlang:",
        dir_none: "😕 <b>{q}</b> topilmadi. Shu nom bilan qo'shaymi?",
        btn_add_dir: '➕ "{q}" ni qo\'shish',
        ask_kurs: '📚 <b>Nechanchi kursda o\'qiysiz?</b>',
        magistr: 'Magistratura',
        ask_name: "👤 Ismingiz: <b>{name}</b>\n\nTo'g'rimi?",
        btn_name_ok: "✅ To'g'ri",
        btn_name_edit: "✏️ O'zgartirish",
        ask_name_type: '✍️ Ism va familiyangizni yozing (masalan: <i>Jasur Abdullayev</i>):',
        bad_name: "❌ Ism kamida 2 ta harfdan iborat bo'lsin. Qaytadan yozing:",
        done: "✅ <b>Tayyor!</b>\n\n🎓 {univ}\n📘 {dir}\n📚 {kurs} · {sem}\n\nKeyingi qadam: <b>📚 Fanlarim</b> → fanni tanlang → <b>🃏 Yodlash</b>.\n⏰ Har kuni soat <b>20:00</b> da takrorlash eslatmasi keladi (⚙️ Sozlamalarda o'zgartirasiz).",
        welcome_back: 'Xush kelibsiz, {name}! 😊',
        group_joined: "👥 Siz <b>{group}</b> guruhiga qo'shildingiz!",
        group_prefilled: "👥 <b>{group}</b> guruhi: {univ} · {dir} · {kurs}",
        sem: '{n}-semestr',
        kurs: '{n}-kurs',
    },
    ru: {
        welcome: "👋 <b>Самый простой способ подготовиться к экзамену.</b>\n\nЗаучивайте тесты своего вуза, повторяйте ошибки, пробуйте экзамен.\n\n🌐 Tilni tanlang · Выберите язык:",
        ask_univ: '🎓 <b>В каком вузе вы учитесь?</b>\n\nНапишите 2–3 буквы названия, например: <i>tatu</i>, <i>samdu</i>, <i>alfra</i>\nИли выберите по региону 👇',
        univ_results: '🔎 Найдено. Выберите свой вуз:',
        univ_none: '😕 По запросу <b>{q}</b> ничего не найдено.\n\nПопробуйте иначе или добавьте свой вуз.',
        btn_by_region: '📍 По региону',
        btn_not_listed: '➕ Нет в списке',
        btn_search_again: '🔍 Искать снова',
        pick_region: '📍 Выберите регион:',
        pick_univ_region: '🎓 {region} — выберите вуз:',
        ask_univ_name: '✍️ Напишите полное название вуза:',
        univ_requested: '✅ Заявка отправлена. После подтверждения вуз появится в списке. Продолжаем.',
        ask_dir: '📘 <b>Ваше направление?</b>\n\nНапишите часть названия, например: <i>dasturiy</i>, <i>iqtisod</i>',
        ask_dir_popular: '📘 <b>Ваше направление?</b>\n\nВыберите кнопку или напишите название:',
        dir_results: '🔎 Выберите направление:',
        dir_none: '😕 <b>{q}</b> не найдено. Добавить с этим названием?',
        btn_add_dir: '➕ Добавить «{q}»',
        ask_kurs: '📚 <b>На каком вы курсе?</b>',
        magistr: 'Магистратура',
        ask_name: '👤 Ваше имя: <b>{name}</b>\n\nВерно?',
        btn_name_ok: '✅ Верно',
        btn_name_edit: '✏️ Изменить',
        ask_name_type: '✍️ Напишите имя и фамилию (например: <i>Jasur Abdullayev</i>):',
        bad_name: '❌ Имя должно содержать минимум 2 буквы. Напишите ещё раз:',
        done: '✅ <b>Готово!</b>\n\n🎓 {univ}\n📘 {dir}\n📚 {kurs} · {sem}\n\nДальше: <b>📚 Мои предметы</b> → выберите предмет → <b>🃏 Заучивание</b>.\n⏰ Каждый день в <b>20:00</b> придёт напоминание (меняется в ⚙️ Настройках).',
        welcome_back: 'С возвращением, {name}! 😊',
        group_joined: '👥 Вы вступили в группу <b>{group}</b>!',
        group_prefilled: '👥 Группа <b>{group}</b>: {univ} · {dir} · {kurs}',
        sem: '{n}-семестр',
        kurs: '{n}-курс',
    },
});

const tashkentNow = () => new Date(Date.now() + 5 * 3600 * 1000); // UTC+5, getUTC* bilan o'qiladi

// Kurs → hozirgi semestr: sentyabr–yanvar toq, fevral–avgust juft
function semesterFor(kurs, date = tashkentNow()) {
    const n = parseInt(String(kurs).match(/\d+/)?.[0] || '1', 10);
    const m = date.getUTCMonth() + 1;
    const odd = m >= 9 || m === 1;
    return `${odd ? n * 2 - 1 : n * 2}-semestr`;
}

module.exports = function createOnboarding(bot, deps) {
    const { DATA_DIR, getDb, saveDb, getConfig, saveConfig, ADMIN_ID, esc, showMainMenu, onRegistered, writeJSON, readJSON } = deps;
    const L = (u) => u?.lang || 'uz';
    const T = (u, k, v) => i18n.t(L(u), k, v);

    // ─── Universitetlar: asosiy ro'yxat + admin tasdiqlaganlar ──
    function allUniversities() {
        const extra = (getConfig().customUniversities || []).map((x) => ({ ...x, alias: x.alias || '' }));
        const ids = new Set(U.BASE_UNIVERSITIES.map((x) => x.id));
        return [...U.BASE_UNIVERSITIES, ...extra.filter((x) => !ids.has(x.id))];
    }
    const univById = (id) => allUniversities().find((x) => x.id === id);
    // Eski foydalanuvchilar: univ nomi bo'yicha id topish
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
        groups[code] = {
            code, name: String(name).slice(0, 60), owner: String(owner.id),
            univId: univIdOf(owner), univ: owner.univ || '', yonalish: owner.yonalish || '', kurs: owner.kurs || '',
            members: [String(owner.id)], createdAt: Date.now(),
        };
        saveGroups(groups);
        return groups[code];
    }
    function joinGroup(db, user, code) {
        const groups = getGroups();
        const g = groups[code];
        if (!g) return null;
        const uid = String(user.id);
        if (user.groupCode && user.groupCode !== code && groups[user.groupCode]) {
            groups[user.groupCode].members = groups[user.groupCode].members.filter((m) => m !== uid);
        }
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
    const kb = (rows) => Markup.inlineKeyboard(rows);
    const send = (ctx, text, markup) => ctx.replyWithHTML(text, markup).catch((e) => console.error('[onboarding]', e.message));
    const edit = (ctx, text, markup) => ctx.editMessageText(text, { parse_mode: 'HTML', ...(markup || {}) }).catch(() => send(ctx, text, markup));

    function askLang(ctx, isEdit = false) {
        const m = kb([[Markup.button.callback(i18n.LANG_LABELS.uz, 'ob:lang:uz'), Markup.button.callback(i18n.LANG_LABELS.uzc, 'ob:lang:uzc')], [Markup.button.callback(i18n.LANG_LABELS.ru, 'ob:lang:ru')]]);
        return isEdit ? edit(ctx, i18n.t('uz', 'welcome'), m) : send(ctx, i18n.t('uz', 'welcome'), m);
    }

    const univTail = (u) => [[Markup.button.callback(T(u, 'btn_by_region'), 'ob:reg'), Markup.button.callback(T(u, 'btn_not_listed'), 'ob:new')]];

    function askUniv(ctx, u, isEdit = false) {
        u.step = 'ob_univ';
        return isEdit ? edit(ctx, T(u, 'ask_univ'), kb(univTail(u))) : send(ctx, T(u, 'ask_univ'), kb(univTail(u)));
    }

    function popularDirs(univId) {
        const counts = {};
        for (const x of Object.values(getDb().users || {})) {
            if (x?.isRegistered && x.yonalish && (x.univId === univId || (!x.univId && univIdOf(x) === univId))) counts[x.yonalish] = (counts[x.yonalish] || 0) + 1;
        }
        return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([d]) => d);
    }
    function dirButtons(ctx, list) {
        ctx.session.obDirs = list;
        return list.map((d, i) => [Markup.button.callback(`📘 ${d}`.slice(0, 60), `ob:d:${i}`)]);
    }
    function askDir(ctx, u, isEdit = false) {
        u.step = 'ob_dir';
        const pop = popularDirs(u.univId);
        const text = pop.length ? T(u, 'ask_dir_popular') : T(u, 'ask_dir');
        const m = pop.length ? kb(dirButtons(ctx, pop)) : undefined;
        return isEdit ? edit(ctx, text, m) : send(ctx, text, m);
    }
    function askKurs(ctx, u, isEdit = false) {
        u.step = 'ob_kurs';
        const k = (n) => Markup.button.callback(T(u, 'kurs', { n }), `ob:k:${n}`);
        const mg = (n) => Markup.button.callback(`🎓 ${T(u, 'magistr')} ${n}`, `ob:k:m${n}`);
        const m = kb([[k(1), k(2), k(3)], [k(4), k(5), k(6)], [mg(1), mg(2)]]);
        return isEdit ? edit(ctx, T(u, 'ask_kurs'), m) : send(ctx, T(u, 'ask_kurs'), m);
    }
    const tgName = (ctx) => [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ').trim();
    const okName = (n) => !!n && n.trim().length >= 2 && /\p{L}.*\p{L}/u.test(n) && n.length <= 60;
    function askName(ctx, u, isEdit = false) {
        const name = (u.name && okName(u.name)) ? u.name : tgName(ctx);
        if (!okName(name)) { u.step = 'ob_name_edit'; return send(ctx, T(u, 'ask_name_type')); }
        u.step = 'ob_name';
        u.obName = name;
        const m = kb([[Markup.button.callback(T(u, 'btn_name_ok'), 'ob:n:ok'), Markup.button.callback(T(u, 'btn_name_edit'), 'ob:n:edit')]]);
        const text = T(u, 'ask_name', { name: esc(name) });
        return isEdit ? edit(ctx, text, m) : send(ctx, text, m);
    }
    const kursLabel = (u) => (String(u.kurs).startsWith('m')
        ? `${T(u, 'magistr')} ${u.kurs.slice(1)}` : T(u, 'kurs', { n: u.kurs.replace(/\D/g, '') }));

    async function finish(ctx, db, u) {
        const wasRegistered = u.isRegistered;
        u.isRegistered = true;
        u.step = 'completed';
        u.registeredAt ||= Date.now();
        delete u.obName;
        delete u.prevProfile;
        saveDb(db);
        if (u.pendingGroup) {
            const g = joinGroup(db, u, u.pendingGroup);
            delete u.pendingGroup;
            saveDb(db);
            if (g) await send(ctx, T(u, 'group_joined', { group: esc(g.name) }));
        }
        await send(ctx, T(u, 'done', { univ: esc(u.univ), dir: esc(u.yonalish), kurs: esc(kursLabel(u)), sem: esc(T(u, 'sem', { n: parseInt(u.semester, 10) })) }));
        if (!wasRegistered) await onRegistered(ctx, u);
        return showMainMenu(ctx);
    }

    // Ma'lumotlar bilan to'ldirilgan qadamdan keyingisini so'raydi
    function next(ctx, db, u, isEdit = false) {
        if (!u.lang) return askLang(ctx, isEdit);
        if (!u.univ) return askUniv(ctx, u, isEdit);
        if (!u.yonalish) return askDir(ctx, u, isEdit);
        if (!u.kurs) return askKurs(ctx, u, isEdit);
        return askName(ctx, u, isEdit);
    }

    // ─── /start ────────────────────────────────────────────────
    async function handleStart(ctx) {
        const db = getDb();
        const uid = ctx.from.id;
        const payload = ctx.startPayload || '';
        let u = db.users[uid];
        if (!u) u = db.users[uid] = { id: uid, score: 0, totalTests: 0, isRegistered: false };
        u.id = uid;
        if (ctx.from.username) u.username = ctx.from.username;
        const grp = payload.startsWith('grp_') ? payload.slice(4) : null;

        if (u.isRegistered) {
            if (grp) {
                const g = joinGroup(db, u, grp);
                saveDb(db);
                if (g) await send(ctx, T(u, 'group_joined', { group: esc(g.name) }));
            } else {
                await ctx.reply(T(u, 'welcome_back', { name: u.name || ctx.from.first_name || '' })).catch(() => {});
            }
            return showMainMenu(ctx);
        }

        // Yangi yoki chala ro'yxatdan o'tgan: boshidan (tanlangan til saqlanadi emas — qayta so'raladi)
        u.step = 'ob_lang';
        u.lang = null;
        u.univ = ''; u.univId = null; u.yonalish = ''; u.kurs = '';
        if (grp && getGroups()[grp]) {
            const g = getGroups()[grp];
            u.pendingGroup = grp;
            u.univ = g.univ; u.univId = g.univId; u.yonalish = g.yonalish; u.kurs = g.kurs;
            u.semester = semesterFor(g.kurs);
        }
        saveDb(db);
        return askLang(ctx);
    }

    // Sozlamalardan: universitet/yo'nalish/kursni qayta tanlash (ism va til saqlanadi)
    function restartProfile(ctx) {
        const db = getDb();
        const u = db.users[ctx.from.id];
        if (!u) return handleStart(ctx);
        u.prevProfile = { univ: u.univ, univId: u.univId, yonalish: u.yonalish, kurs: u.kurs, semester: u.semester };
        u.univ = ''; u.univId = null; u.yonalish = ''; u.kurs = '';
        u.lang ||= 'uz';
        saveDb(db);
        const r = askUniv(ctx, u);
        saveDb(db);
        return r;
    }

    // ─── Inline tugmalar ───────────────────────────────────────
    bot.action(/^ob:(\w+)(?::(.+))?$/, async (ctx) => {
        const [, act, arg] = ctx.match;
        const db = getDb();
        const u = db.users[ctx.from.id];
        if (['ua', 'ur', 'da'].includes(act)) return adminDecision(ctx, act, arg);
        if (!u) { await ctx.answerCbQuery().catch(() => {}); return handleStart(ctx); }
        await ctx.answerCbQuery().catch(() => {});
        switch (act) {
            case 'lang':
                if (!i18n.LANGS.includes(arg)) return;
                u.lang = arg;
                break;
            case 'reg': {
                const rows = [];
                for (let i = 0; i < U.REGIONS.length; i += 2) rows.push(U.REGIONS.slice(i, i + 2).map((r) => Markup.button.callback(r.name, `ob:r:${r.id}`)));
                rows.push([Markup.button.callback(T(u, 'btn_search_again'), 'ob:search')]);
                return edit(ctx, T(u, 'pick_region'), kb(rows));
            }
            case 'r': {
                const region = U.REGIONS.find((r) => r.id === arg);
                const list = allUniversities().filter((x) => x.region === arg).sort((a, b) => a.name.localeCompare(b.name));
                const rows = list.map((x) => [Markup.button.callback(x.name.slice(0, 60), `ob:u:${x.id}`)]);
                rows.push([Markup.button.callback('⬅️', 'ob:reg'), Markup.button.callback(T(u, 'btn_not_listed'), 'ob:new')]);
                return edit(ctx, T(u, 'pick_univ_region', { region: region?.name || '' }), kb(rows));
            }
            case 'search':
                u.step = 'ob_univ'; saveDb(db);
                return edit(ctx, T(u, 'ask_univ'), kb(univTail(u)));
            case 'new':
                u.step = 'ob_univ_new'; saveDb(db);
                return send(ctx, T(u, 'ask_univ_name'));
            case 'u': {
                const x = univById(arg);
                if (!x) return;
                u.univId = x.id; u.univ = x.name; u.region = x.region;
                break;
            }
            case 'd': {
                const d = ctx.session.obDirs?.[parseInt(arg, 10)];
                if (!d) return askDir(ctx, u);
                u.yonalish = d;
                break;
            }
            case 'dnew': {
                const d = (ctx.session.obDirTyped || '').trim();
                if (!d) return askDir(ctx, u);
                u.yonalish = d;
                requestDirection(ctx, u, d);
                break;
            }
            case 'k':
                if (!/^m?[1-6]$/.test(arg)) return;
                u.kurs = arg.startsWith('m') ? `m${arg.slice(1)}` : `${arg}-kurs`;
                u.semester = semesterFor(arg.replace('m', ''));
                break;
            case 'n':
                if (arg === 'edit') { u.step = 'ob_name_edit'; saveDb(db); return send(ctx, T(u, 'ask_name_type')); }
                if (u.obName) u.name = u.obName;
                if (!u.name) return askName(ctx, u);
                await ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
                return finish(ctx, db, u);
            default:
                return;
        }
        saveDb(db);
        const r = await next(ctx, db, u, act !== 'lang');
        saveDb(db);
        return r;
    });

    // ─── Admin: yangi universitet / yo'nalish so'rovlari ───────
    function requestUniversity(ctx, u, name) {
        const cfg = getConfig();
        cfg.univRequests ||= {};
        const rid = crypto.randomBytes(4).toString('hex');
        cfg.univRequests[rid] = { name, by: ctx.from.id, at: Date.now() };
        saveConfig(cfg);
        ctx.telegram.sendMessage(ADMIN_ID, `🏛 <b>Yangi universitet so'rovi</b>\n\n📛 ${esc(name)}\n👤 ${esc(tgName(ctx))} (<code>${ctx.from.id}</code>)`, {
            parse_mode: 'HTML',
            ...kb([[Markup.button.callback("✅ Qo'shish", `ob:ua:${rid}`), Markup.button.callback('❌ Rad etish', `ob:ur:${rid}`)]]),
        }).catch(() => {});
        return rid;
    }
    function requestDirection(ctx, u, name) {
        const cfg = getConfig();
        const known = [...U.COMMON_DIRECTIONS, ...(cfg.customDirections || [])].map(U.norm);
        if (known.includes(U.norm(name))) return;
        cfg.dirRequests ||= [];
        cfg.dirRequests.push(name);
        cfg.dirRequests = cfg.dirRequests.slice(-200);
        saveConfig(cfg);
        const i = cfg.dirRequests.length - 1;
        ctx.telegram.sendMessage(ADMIN_ID, `📘 <b>Yangi yo'nalish</b>: ${esc(name)}\n🎓 ${esc(u.univ || '—')}\n👤 <code>${ctx.from.id}</code>`, {
            parse_mode: 'HTML', ...kb([[Markup.button.callback("✅ Ro'yxatga qo'shish", `ob:da:${i}`)]]),
        }).catch(() => {});
    }
    async function adminDecision(ctx, act, arg) {
        if (ctx.from.id !== ADMIN_ID) return ctx.answerCbQuery("Ruxsat yo'q");
        const cfg = getConfig();
        if (act === 'da') {
            const name = cfg.dirRequests?.[parseInt(arg, 10)];
            if (name) { cfg.customDirections = [...new Set([...(cfg.customDirections || []), name])]; saveConfig(cfg); }
            await ctx.answerCbQuery("✅ Qo'shildi");
            return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        }
        const req = cfg.univRequests?.[arg];
        if (!req) { await ctx.answerCbQuery("So'rov topilmadi"); return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {}); }
        delete cfg.univRequests[arg];
        if (act === 'ua') {
            const id = `c_${arg}`;
            cfg.customUniversities ||= [];
            cfg.customUniversities.push({ id, name: req.name, region: 'tsh', alias: '' });
            saveConfig(cfg);
            // So'ragan talaba(lar)ni yangi id ga bog'lash
            const db = getDb();
            for (const x of Object.values(db.users || {})) if (x.univId === `pending_${arg}`) x.univId = id;
            saveDb(db);
            await ctx.answerCbQuery("✅ Qo'shildi");
            return ctx.editMessageText(`✅ Qo'shildi: ${esc(req.name)}`, { parse_mode: 'HTML' }).catch(() => {});
        }
        saveConfig(cfg);
        await ctx.answerCbQuery('❌ Rad etildi');
        return ctx.editMessageText(`❌ Rad etildi: ${esc(req.name)}`, { parse_mode: 'HTML' }).catch(() => {});
    }

    // ─── Matnli qadamlar (qidiruv, yangi nom, ism) ─────────────
    bot.on('text', async (ctx, nextMw) => {
        const text = (ctx.message.text || '').trim();
        if (text.startsWith('/')) return nextMw();
        const db = getDb();
        const u = db.users[ctx.from.id];
        if (ctx.chat?.type !== 'private') return nextMw();
        if (!u) return handleStart(ctx);
        if (u.isRegistered && !String(u.step || '').startsWith('ob_')) return nextMw();
        // Profilni qayta tanlash o'rtasida menyu tugmasi bosildi → eski ma'lumotlar tiklanadi
        if (u.isRegistered && (i18n.isKnownButton(text) || /^[^\p{L}\p{N}]/u.test(text) && text.length > 2 && u.prevProfile)) {
            Object.assign(u, u.prevProfile || {});
            delete u.prevProfile;
            u.step = 'completed';
            saveDb(db);
            return nextMw();
        }
        // Eski ro'yxatdan o'tish oqimida qolib ketganlar → yangisiga
        if (!String(u.step || '').startsWith('ob_')) return handleStart(ctx);

        switch (u.step) {
            case 'ob_lang':
                return askLang(ctx);
            case 'ob_univ': {
                if (text.length < 2) return send(ctx, T(u, 'ask_univ'), kb(univTail(u)));
                const hits = U.search(allUniversities(), text, 8);
                if (!hits.length) return send(ctx, T(u, 'univ_none', { q: esc(text) }), kb(univTail(u)));
                const rows = hits.map((x) => [Markup.button.callback(x.name.slice(0, 60), `ob:u:${x.id}`)]);
                rows.push(...univTail(u));
                return send(ctx, T(u, 'univ_results'), kb(rows));
            }
            case 'ob_univ_new': {
                if (text.length < 3 || text.length > 120) return send(ctx, T(u, 'ask_univ_name'));
                const rid = requestUniversity(ctx, u, text);
                u.univ = text; u.univId = `pending_${rid}`;
                saveDb(db);
                await send(ctx, T(u, 'univ_requested'));
                const r = await askDir(ctx, u);
                saveDb(db);
                return r;
            }
            case 'ob_dir': {
                if (text.length < 2) return askDir(ctx, u);
                const cfg = getConfig();
                const pool = [...new Set([...popularDirs(u.univId), ...U.COMMON_DIRECTIONS, ...(cfg.customDirections || [])])].map((name) => ({ name, alias: '' }));
                const hits = U.search(pool, text, 8).map((x) => x.name);
                ctx.session.obDirTyped = text.slice(0, 80);
                const rows = dirButtons(ctx, hits);
                rows.push([Markup.button.callback(T(u, 'btn_add_dir', { q: text.slice(0, 40) }), 'ob:dnew')]);
                return send(ctx, hits.length ? T(u, 'dir_results') : T(u, 'dir_none', { q: esc(text) }), kb(rows));
            }
            case 'ob_kurs':
                return askKurs(ctx, u);
            case 'ob_name':
            case 'ob_name_edit': {
                if (!okName(text)) return send(ctx, T(u, 'bad_name'));
                u.name = text.replace(/\s+/g, ' ');
                return finish(ctx, db, u);
            }
            default:
                return nextMw();
        }
    });

    return { handleStart, restartProfile, semesterFor, allUniversities, univById, univIdOf, getGroups, createGroup, joinGroup, leaveGroup, kursLabel };
};

module.exports.semesterFor = semesterFor;
