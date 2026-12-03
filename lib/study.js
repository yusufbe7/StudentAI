'use strict';
// ============================================================
// 📚 MENING TESTLARIM, PROGRESS, STATISTIKA (kabinetdagi testlar bo'yicha)
//  • Leitner qutilari: har savol uchun quti (1–5). To'g'ri → keyingi quti, xato → 1-quti.
//    Takrorlash oralig'i: 1-quti bugun, 2 → 1 kun, 3 → 3 kun, 4 → 7 kun, 5 → 16 kun.
//    3-qutiga yetgan savol "yodlangan" hisoblanadi.
//  • Test sahifasi: ⚡ Blitz (25) va 📝 To'liq test. 🔥 ketma-ket kunlar
//  • Bepul foydalanuvchi har testning tasodifiy 100 ta savolini ko'radi (🔒 qolgani — Premium)
//  • 📊 Statistika + reyting: O'zbekiston / universitetim / guruhim
// Ma'lumot: <DATA_DIR>/study/<userId>.json
// Manba kaliti: lt_<testId> (kutubxonadagi test, foydalanuvchi kabinetiga ulangan)
// ============================================================
const fs = require('fs');
const path = require('path');
const { Markup } = require('telegraf');
const i18n = require('./i18n');
const DAY = 24 * 3600 * 1000;
const INTERVALS = [0, 0, 1, 3, 7, 16]; // quti → kun
const LEARNED_BOX = 3;
i18n.add({
    uz: {
        btn_upload: '📤 Test yuklash', btn_mytests: '📚 Mening testlarim', btn_stats: '📊 Statistika',
        btn_profile: '👤 Profil', btn_premium: '⭐ Premium', btn_cancel: '❌ Bekor qilish', btn_menu: '🏠 Menyu',
        btn_change_name: "📝 Ismni o'zgartirish", btn_change_univ: "🎓 Universitetni o'zgartirish",
        btn_lang: '🌐 Til', btn_group: '👥 Guruhim',
        menu: "👤 <b>{name}</b> · 🎓 {univ}\n{premium}\n🔥 Ketma-ket: <b>{streak} kun</b>\n\nBo'limni tanlang 👇",
        menu_premium: '⭐ Premium: <b>{date}</b> gacha', menu_free: '🆓 Bepul tarif',
        mytests_title: '📚 <b>Mening testlarim</b>\n\nTestni tanlang:', mytests_empty: "📚 Kabinetingiz bo'sh.\n\n📤 <b>Test yuklash</b> orqali birinchi testingizni qo'shing.",
        lock_line: '🔒 {n} ta savol yopiq. Premium bilan hammasini oching →',
        subject_card: "{icon} <b>{name}</b>\n{meta}\n📝 Savollar: <b>{total} ta</b>\n🧠 Yodlandi: <b>{learned}/{visible}</b> ({pct}%)\n[{bar}]",
        meta_users: '👥 {n} talaba ishlatmoqda', meta_private: '🔒 Faqat siz uchun', meta_ai: '🤖 {n} tasi AI taxmini',
 btn_blitz: '⚡ Blitz (25)', btn_full: "📝 To'liq test",
 btn_back_tests: '⬅️ Mening testlarim',
        lang_title: '🌐 Tilni tanlang:',
        stats_title: '📊 <b>Statistika</b>\n\n📚 Testlar: <b>{tests} ta</b>\n🧠 Yodlangan savollar: <b>{learned} ta</b>\n✅ Javoblar aniqligi: <b>{acc}%</b> ({answers} ta javob)\n🔥 Ketma-ket: <b>{streak} kun</b> (rekord: {best})\n🏆 Ball: <b>{score}</b>',
        btn_lb_all: "🇺🇿 O'zbekiston", btn_lb_univ: '🎓 Universitetim', btn_lb_grp: '👥 Guruhim',
        lb_univ: "🎓 <b>{univ}</b> — TOP 10\n\n{rows}\n\nSiz: <b>{rank}</b>-o'rin ({count} tadan)",
        lb_grp: '👥 <b>{group}</b> — reyting\n\n{rows}',
        lb_empty: "Hozircha reytingda hech kim yo'q.", no_group: "Siz hali guruhda emassiz. 👤 Profil → 👥 Guruhim bo'limida guruh yarating.",
        group_none: "👥 <b>Guruh</b>\n\nGuruh yarating va havolani guruhdoshlaringiz chatiga tashlang. Havoladan kirganlarning universiteti avtomatik to'ldiriladi. Guruh ichida alohida reyting bo'ladi.",
        btn_group_new: '➕ Guruh yaratish', ask_group_name: '✍️ Guruh nomini yozing (masalan: <i>DI-23-05</i>):',
        group_info: "👥 <b>{name}</b>\n🎓 {univ}\n👤 A'zolar: <b>{n}</b>\n\n🔗 Havolani guruh chatiga tashlang:\n<code>{link}</code>",
        btn_group_rating: '🏆 Guruh reytingi', btn_group_leave: '🚪 Guruhdan chiqish', btn_group_share: '📤 Havolani ulashish',
        group_left: '✅ Guruhdan chiqdingiz.', group_share_text: 'Guruhimiz testlarini birga yodlaymiz 👇',
        profile_extra: '\n\n🔥 Ketma-ket: <b>{streak} kun</b> (rekord: {best})\n🧠 Yodlangan savollar: <b>{learned} ta</b>\n👥 Guruh: {group}',
        q_hidden_admin: '🙈 <b>Savol yashirildi</b> (3 ta shikoyat)\n\n❓ {q}\n✅ {a}',
        btn_unhide: '↩️ Qaytarish',
        wrong_feedback: "❌ <b>Noto'g'ri!</b>\n\n❓ {q}\n\n😕 Siz: <s>{you}</s>\n✅ To'g'ri: <b>{a}</b>{ai}",
        wrong_ai: "\n\n🤖 <i>Bu javob AI taxmini. Xato bo'lsa ⚠️ tugmasini bosing.</i>",
        btn_next: '▶️ Keyingi savol', btn_why_correct: "💡 Nega bu javob to'g'ri?", btn_report: '⚠️ Javob xato',
        btn_open_rating: '🏆 Reytingni ochish', btn_hide_off: "👁 Reytingda ko'rinaman", btn_hide_on: "🙈 Reytingda ko'rinmayman",
        hide_on_toast: "🙈 Endi reytingda \"Anonim talaba\" deb ko'rinasiz.", hide_off_toast: "👁 Endi reytingda ismingiz ko'rinadi.",
    },
    ru: {
        btn_upload: '📤 Загрузить тест', btn_mytests: '📚 Мои тесты', btn_stats: '📊 Статистика',
        btn_profile: '👤 Профиль', btn_premium: '⭐ Премиум', btn_cancel: '❌ Отмена', btn_menu: '🏠 Меню',
        btn_change_name: '📝 Изменить имя', btn_change_univ: '🎓 Изменить вуз',
        btn_lang: '🌐 Язык', btn_group: '👥 Моя группа',
        menu: '👤 <b>{name}</b> · 🎓 {univ}\n{premium}\n🔥 Серия: <b>{streak} дн.</b>\n\nВыберите раздел 👇',
        menu_premium: '⭐ Премиум до <b>{date}</b>', menu_free: '🆓 Бесплатный тариф',
        mytests_title: '📚 <b>Мои тесты</b>\n\nВыберите тест:', mytests_empty: '📚 Кабинет пуст.\n\nДобавьте первый тест через <b>📤 Загрузить тест</b>.',
        lock_line: '🔒 Закрыто вопросов: {n}. Откройте все с Премиум →',
        subject_card: '{icon} <b>{name}</b>\n{meta}\n📝 Вопросов: <b>{total}</b>\n🧠 Выучено: <b>{learned}/{visible}</b> ({pct}%)\n[{bar}]',
        meta_users: '👥 Используют: {n}', meta_private: '🔒 Только для вас', meta_ai: '🤖 Ответов от ИИ: {n}',
 btn_blitz: '⚡ Блиц (25)', btn_full: '📝 Полный тест',
 btn_back_tests: '⬅️ Мои тесты',
        lang_title: '🌐 Выберите язык:',
        stats_title: '📊 <b>Статистика</b>\n\n📚 Тестов: <b>{tests}</b>\n🧠 Выучено вопросов: <b>{learned}</b>\n✅ Точность: <b>{acc}%</b> ({answers} ответов)\n🔥 Серия: <b>{streak} дн.</b> (рекорд: {best})\n🏆 Баллы: <b>{score}</b>',
        btn_lb_all: '🇺🇿 Узбекистан', btn_lb_univ: '🎓 Мой вуз', btn_lb_grp: '👥 Моя группа',
        lb_univ: '🎓 <b>{univ}</b> — ТОП 10\n\n{rows}\n\nВы: <b>{rank}</b>-е место (из {count})',
        lb_grp: '👥 <b>{group}</b> — рейтинг\n\n{rows}',
        lb_empty: 'Пока в рейтинге никого нет.', no_group: 'Вы ещё не в группе. Создайте её: 👤 Профиль → 👥 Моя группа.',
        group_none: '👥 <b>Группа</b>\n\nСоздайте группу и отправьте ссылку одногруппникам. Вуз у пришедших по ссылке заполняется автоматически. Внутри группы свой рейтинг.',
        btn_group_new: '➕ Создать группу', ask_group_name: '✍️ Напишите название группы (например: <i>DI-23-05</i>):',
        group_info: '👥 <b>{name}</b>\n🎓 {univ}\n👤 Участников: <b>{n}</b>\n\n🔗 Отправьте ссылку в чат группы:\n<code>{link}</code>',
        btn_group_rating: '🏆 Рейтинг группы', btn_group_leave: '🚪 Выйти из группы', btn_group_share: '📤 Поделиться ссылкой',
        group_left: '✅ Вы вышли из группы.', group_share_text: 'Учим тесты нашей группы вместе 👇',
        profile_extra: '\n\n🔥 Серия: <b>{streak} дн.</b> (рекорд: {best})\n🧠 Выучено вопросов: <b>{learned}</b>\n👥 Группа: {group}',
        wrong_feedback: '❌ <b>Неверно!</b>\n\n❓ {q}\n\n😕 Вы: <s>{you}</s>\n✅ Верно: <b>{a}</b>{ai}',
        wrong_ai: '\n\n🤖 <i>Это предположение ИИ. Если ответ неверный — нажмите ⚠️.</i>',
        btn_next: '▶️ Следующий вопрос', btn_why_correct: '💡 Почему этот ответ верный?', btn_report: '⚠️ Ответ неверный',
        btn_open_rating: '🏆 Открыть рейтинг', btn_hide_off: '👁 Виден в рейтинге', btn_hide_on: '🙈 Скрыт в рейтинге',
        hide_on_toast: '🙈 Теперь в рейтинге вы «Анонимный студент».', hide_off_toast: '👁 Теперь в рейтинге видно ваше имя.',
    },
});

const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const tashkentDate = (ts = Date.now()) => new Date(ts + 5 * 3600 * 1000).toISOString().slice(0, 10);
const bar = (pct) => { const f = Math.max(0, Math.min(10, Math.round(pct / 10))); return '█'.repeat(f) + '░'.repeat(10 - f); };

function atomicWrite(file, data) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, typeof data === 'string' ? data : JSON.stringify(data));
    fs.renameSync(tmp, file);
}

module.exports = function createStudy(bot, deps) {
    const {
        DATA_DIR, getDb, saveDb, esc, ADMIN_ID, isAdmin, isPremium, premiumUntil, freeCount, library, bank,
        onboarding, getLeaderboard, runQuiz, extraMenuRows = () => [], webAppUrl = () => null,
    } = deps;
    const L = (u) => u?.lang || 'uz';
    const T = (u, k, v) => i18n.t(L(u), k, v);
    const userOf = (id) => getDb().users[id];
    const premiumBtn = (u) => Markup.button.callback(T(u, 'btn_premium'), 'pm:open');

    // ─── Foydalanuvchi o'quv holati ────────────────────────────
    const dir = path.join(DATA_DIR, 'study');
    fs.mkdirSync(dir, { recursive: true });
    const cache = new Map();
    function state(uid) {
        uid = String(uid);
        if (cache.has(uid)) return cache.get(uid);
        let st;
        try { st = JSON.parse(fs.readFileSync(path.join(dir, `${uid}.json`), 'utf8')); } catch { st = null; }
        st ||= {};
        st.cards ||= {}; st.streak ||= { count: 0, best: 0, last: null };
        st.answers ||= { ok: 0, bad: 0 };
        if (cache.size > 3000) cache.clear();
        cache.set(uid, st);
        return st;
    }
    const saveState = (uid, st) => { try { atomicWrite(path.join(dir, `${uid}.json`), st); } catch (e) { console.error('[study] save', e.message); } };

    function touchStreak(st) {
        const today = tashkentDate();
        if (st.streak.last === today) return;
        const yesterday = tashkentDate(Date.now() - DAY);
        st.streak.count = st.streak.last === yesterday ? st.streak.count + 1 : 1;
        st.streak.best = Math.max(st.streak.best || 0, st.streak.count);
        st.streak.last = today;
    }
    const streakOf = (uid) => {
        const s = state(uid).streak;
        const ok = s.last === tashkentDate() || s.last === tashkentDate(Date.now() - DAY);
        return ok ? s.count : 0;
    };

    // Javobni qayd etish (test)
    function record(uid, key, q, correct) {
        if (!key || !q?.q) return;
        const st = state(uid);
        const id = q._id || bank.hashOf(q.q, q.options);
        const cards = (st.cards[key] ||= {});
        let c = cards[id];
        const now = Date.now();
        if (!c) {
            c = cards[id] = { box: correct ? 2 : 1, seen: 0, wrong: 0 };
        } else {
            c.box = correct ? Math.min(5, c.box + 1) : 1;
        }
        c.seen++;
        if (!correct) c.wrong++;
        c.last = now;
        c.due = now + INTERVALS[c.box] * DAY - (c.box === 1 ? 0 : 3600 * 1000);
        st.answers[correct ? 'ok' : 'bad']++;
        touchStreak(st);
        saveState(uid, st);
    }

    // ─── Savol manbalari: kabinetdagi testlar ──────────────────
    const engineQ = (q, key) => ({ q: q.q, options: q.options, a: q.a, image: q.image, hint: q.hint || '', aiGuess: q.source === 'ai', _id: q._id, _sk: key });
    function getSource(key, uid) {
        if (!key?.startsWith('lt_')) return null;
        const testId = key.slice(3);
        const t = library.getTest(testId);
        if (!t) return null;
        const link = library.linkOf(uid, testId);
        if (!link && !isAdmin(Number(uid))) return null;
        const v = library.visibleFor(uid, testId, isPremium(uid), freeCount());
        const questions = v.visible.filter((q) => q.a).map((q) => engineQ(q, key)); // javobsizlar AI navbatida
        return {
            key, test: t, link, builtin: !!t.builtin, name: link?.customName || t.title, icon: t.builtin ? '🌐' : '📘',
            questions, locked: v.locked, total: v.total, unanswered: v.visible.length - questions.length,
            aiCount: questions.filter((q) => q.aiGuess).length,
        };
    }
    const userSourceKeys = (uid) => library.linksOf(uid).map((l) => `lt_${l.testId}`);
    // Umumiy ballga: kutubxonadagi umumiy (shaxsiy bo'lmagan) testlar. Shaxsiy testlar va xatolardan qayta test — yo'q
    // Umumiy ballga kabinetdagi har qanday test hisoblanadi (testlar endi faqat yuklovchining o'zi uchun)
    const countsForRating = (key) => !!(key?.startsWith('lt_') && library.getTest(key.slice(3)));

    // ─── Statistika ────────────────────────────────────────────
    function subjectStats(uid, src) {
        const cards = state(uid).cards[src.key] || {};
        let learned = 0;
        for (const q of src.questions) if (cards[q._id]?.box >= LEARNED_BOX) learned++;
        const visible = src.questions.length;
        return { visible, learned, pct: visible ? Math.round((learned / visible) * 100) : 0 };
    }
    const learnedTotal = (uid) => Object.values(state(uid).cards).reduce((n, cards) => n + Object.values(cards).filter((c) => c.box >= LEARNED_BOX).length, 0);
    const lockedTotal = (uid, keys) => keys.reduce((n, k) => n + (getSource(k, uid)?.locked || 0), 0);

    // ─── Asosiy menyu ──────────────────────────────────────────
    function mainKeyboard(ctx, u) {
        const b = (k) => T(u, k);
        return Markup.keyboard([
            ...extraMenuRows(ctx),
            [b('btn_upload')],
            [b('btn_mytests'), b('btn_stats')],
            [b('btn_profile'), b('btn_premium')],
        ]).resize();
    }
    const fmtDate = (ts) => ts === Infinity ? '∞' : new Date(ts + 5 * 3600 * 1000).toISOString().slice(0, 10).split('-').reverse().join('.');
    async function showMainMenu(ctx) {
        const u = userOf(ctx.from.id);
        if (!u?.isRegistered) return ctx.reply('⚠️ /start');
        const pu = premiumUntil(ctx.from.id);
        const text = T(u, 'menu', {
            name: esc(u.name || ctx.from.first_name || ''), univ: esc(u.univ || u.universityRaw || '—'),
            premium: pu ? T(u, 'menu_premium', { date: fmtDate(pu) }) : T(u, 'menu_free'),
            streak: streakOf(ctx.from.id),
        });
        return ctx.replyWithHTML(text, mainKeyboard(ctx, u));
    }

    // ─── 📚 Mening testlarim ───────────────────────────────────
    async function showSubjects(ctx, isEdit = false) {
        const uid = ctx.from.id;
        const u = userOf(uid) || {};
        const keys = userSourceKeys(uid);
        const rows = [];
        for (const k of keys) {
            const src = getSource(k, uid);
            if (!src) continue;
            const s = subjectStats(uid, src);
            rows.push([Markup.button.callback(`${src.icon} ${src.name} · ${s.pct}%${src.locked ? ' 🔒' : ''}`.slice(0, 60), `st:s:${k}`)]);
        }
        let text = rows.length ? T(u, 'mytests_title') : T(u, 'mytests_empty');
        const locked = lockedTotal(uid, keys);
        if (locked) { text += `\n\n${T(u, 'lock_line', { n: locked })}`; rows.push([premiumBtn(u)]); }
        const m = Markup.inlineKeyboard(rows);
        if (isEdit) return ctx.editMessageText(text, { parse_mode: 'HTML', ...m }).catch(() => ctx.replyWithHTML(text, m));
        return ctx.replyWithHTML(text, m);
    }

    function subjectCard(uid, src) {
        const u = userOf(uid) || {};
        const s = subjectStats(uid, src);
        const meta = [];
        if (!src.test.isPrivate) meta.push(T(u, 'meta_users', { n: library.usersCount(src.test.id) }));
        if (src.aiCount) meta.push(T(u, 'meta_ai', { n: src.aiCount }));
        let text = T(u, 'subject_card', { icon: src.icon, name: esc(src.name), meta: meta.join(' · '), total: src.total, visible: s.visible, learned: s.learned, pct: s.pct, bar: bar(s.pct) });
        if (src.locked) text += `\n\n${T(u, 'lock_line', { n: src.locked })}`;
        const k = src.key;
        const rows = [[Markup.button.callback(T(u, 'btn_blitz'), `st:b:${k}`), Markup.button.callback(T(u, 'btn_full'), `st:f:${k}`)]];
        if (src.locked) rows.push([premiumBtn(u)]);
        rows.push([Markup.button.callback(T(u, 'btn_back_tests'), 'st:list')]);
        return { text, markup: Markup.inlineKeyboard(rows) };
    }
    async function showSubject(ctx, key, isEdit = true) {
        const src = getSource(key, ctx.from.id);
        if (!src) return ctx.reply('⚠️ Test topilmadi.');
        const { text, markup } = subjectCard(ctx.from.id, src);
        if (isEdit) return ctx.editMessageText(text, { parse_mode: 'HTML', ...markup }).catch(() => ctx.replyWithHTML(text, markup));
        return ctx.replyWithHTML(text, markup);
    }

    // ─── Shikoyat: 3 xil foydalanuvchi → savol yashiriladi ─────
    function reportQuestion(uid, key, q) {
        if (!q?.q) return false;
        const hash = q._id || bank.hashOf(q.q, q.options);
        const justHidden = bank.report(hash, uid);
        if (justHidden) {
            bot.telegram.sendMessage(ADMIN_ID, i18n.t('uz', 'q_hidden_admin', { q: esc(q.q), a: esc(q.a || '') }), {
                parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback(i18n.t('uz', 'btn_unhide'), `st:uh:${hash.slice(0, 32)}`)]]),
            }).catch(() => {});
        }
        return justHidden;
    }

    // ─── Statistika va reyting ─────────────────────────────────
    function topRows(users, uid) {
        const medals = ['🥇', '🥈', '🥉'];
        return users.slice(0, 10).map((x, i) => `${medals[i] || `${i + 1}.`} <b>${esc(x.name || '—')}</b>${String(x.id) === String(uid) ? ' ⬅️' : ''} — ${parseFloat(x.score || 0).toFixed(1)}`).join('\n');
    }
    const ratingKeyboard = (u) => Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_lb_all'), 'st:lb:all'), Markup.button.callback(T(u, 'btn_lb_univ'), 'st:lb:univ'), Markup.button.callback(T(u, 'btn_lb_grp'), 'st:lb:grp')]]);
    function ratingText(uid, scope) {
        const db = getDb();
        const u = db.users[uid] || {};
        if (scope === 'all') return getLeaderboard(uid);
        const all = Object.values(db.users || {}).filter((x) => x?.isRegistered && x.name);
        if (scope === 'univ') {
            const id = onboarding.univKeyOf(u);
            const list = all.filter((x) => id && onboarding.univKeyOf(x) === id).sort((a, b) => (b.score || 0) - (a.score || 0));
            if (!list.length) return T(u, 'lb_empty');
            const rank = list.findIndex((x) => String(x.id) === String(uid)) + 1;
            return T(u, 'lb_univ', { univ: esc(u.univ || u.universityRaw || ''), rows: topRows(list, uid), rank: rank || '—', count: list.length });
        }
        const g = onboarding.getGroups()[u.groupCode];
        if (!g) return T(u, 'no_group');
        const list = g.members.map((m) => db.users[m]).filter(Boolean).sort((a, b) => (b.score || 0) - (a.score || 0));
        return T(u, 'lb_grp', { group: esc(g.name), rows: topRows(list, uid) || T(u, 'lb_empty') });
    }
    function statsText(uid) {
        const u = userOf(uid) || {};
        const st = state(uid);
        const answers = st.answers.ok + st.answers.bad;
        return T(u, 'stats_title', {
            tests: library.linksOf(uid).length, learned: learnedTotal(uid), acc: answers ? Math.round((st.answers.ok / answers) * 100) : 0, answers,
            streak: streakOf(uid), best: st.streak.best || 0, score: parseFloat(u.score || 0).toFixed(1),
        });
    }

    // ─── Guruh ─────────────────────────────────────────────────
    function groupScreen(ctx) {
        const u = userOf(ctx.from.id) || {};
        const g = onboarding.getGroups()[u.groupCode];
        if (!g) return { text: T(u, 'group_none'), markup: Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_group_new'), 'st:gnew')]]) };
        const link = `https://t.me/${bot.botInfo?.username || ''}?start=grp_${g.code}`;
        const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(i18n.t(L(u), 'group_share_text'))}`;
        return {
            text: T(u, 'group_info', { name: esc(g.name), univ: esc(g.univ || '—'), n: g.members.length, link }),
            markup: Markup.inlineKeyboard([[Markup.button.url(T(u, 'btn_group_share'), share)], [Markup.button.callback(T(u, 'btn_group_rating'), 'st:lb:grp'), Markup.button.callback(T(u, 'btn_group_leave'), 'st:gleave')]]),
        };
    }

    // Profil ostidagi sozlamalar tugmalari
    function profileButtons(u) {
        return Markup.inlineKeyboard([
            [Markup.button.callback(T(u, 'btn_change_name'), 'st:pname'), Markup.button.callback(T(u, 'btn_change_univ'), 'st:puniv')],
            [Markup.button.callback(T(u, 'btn_lang'), 'st:plang'), Markup.button.callback(T(u, 'btn_group'), 'st:grp')],
            [premiumBtn(u)],
            [Markup.button.callback(T(u, u?.hideFromLeaderboard ? 'btn_hide_on' : 'btn_hide_off'), 'st:hide')],
        ]);
    }

    // ─── Menyu tugmalari ───────────────────────────────────────
    const hears = (key, fn) => bot.hears(i18n.t('uz', key), fn);
    hears('btn_mytests', (ctx) => showSubjects(ctx));
    hears('btn_stats', (ctx) => {
        const u = userOf(ctx.from.id);
        const kb = ratingKeyboard(u);
        const url = webAppUrl('/leaderboard/');
        if (url) kb.reply_markup.inline_keyboard.unshift([Markup.button.webApp(T(u, 'btn_open_rating'), url)]);
        return ctx.replyWithHTML(`${statsText(ctx.from.id)}\n\n${ratingText(ctx.from.id, 'univ')}`, kb);
    });
    hears('btn_menu', (ctx) => showMainMenu(ctx));
    // Eski klaviaturadagi "🧠 Yodlash" tugmasi (olib tashlangan) — yangi menyuni ko'rsatamiz
    bot.hears(/^🧠 (Yodlash|Ёдлаш|Заучивание)$/, (ctx) => showMainMenu(ctx));

    // ─── Inline: st:<amal>:<arg> ───────────────────────────────
    bot.action(/^st:(\w+)(?::(.+))?$/, async (ctx) => {
        const [, act, arg] = ctx.match;
        const uid = ctx.from.id;
        const u = userOf(uid);
        const ack = (t, alert) => ctx.answerCbQuery(t, alert ? { show_alert: true } : undefined).catch(() => {});
        if (act === 'uh') {
            if (!isAdmin(uid)) return ack("Ruxsat yo'q");
            bank.unhide(arg); await ack('↩️ Qaytarildi');
            return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        }
        if (!u?.isRegistered) return ack('/start');
        switch (act) {
            case 'list': await ack(); return showSubjects(ctx, true);
            case 's': await ack(); return showSubject(ctx, arg);
            case 'b':
            case 'f': {
                await ack();
                const src = getSource(arg, uid);
                if (!src?.questions.length) return ctx.reply('⚠️');
                let list = shuffle(src.questions);
                if (act === 'b') list = list.slice(0, 25);
                return runQuiz(ctx, arg, list);
            }
            case 'plang': await ack(); return ctx.replyWithHTML(T(u, 'lang_title'), Markup.inlineKeyboard(i18n.LANGS.map((l) => [Markup.button.callback(i18n.LANG_LABELS[l], `st:lang:${l}`)])));
            case 'pname': await ack(); return onboarding.askNameChange(ctx);
            case 'puniv': await ack(); return onboarding.restartUniversity(ctx);
            case 'lang': {
                if (!i18n.LANGS.includes(arg)) return ack();
                const db = getDb(); db.users[uid].lang = arg; saveDb(db);
                await ack('✅');
                await ctx.deleteMessage().catch(() => {});
                return showMainMenu(ctx);
            }
            case 'lb': await ack(); return ctx.editMessageText(ratingText(uid, arg), { parse_mode: 'HTML', ...ratingKeyboard(u) }).catch(() => {});
            case 'grp': { await ack(); const g = groupScreen(ctx); return ctx.replyWithHTML(g.text, g.markup); }
            case 'hide': {
                const db = getDb(); db.users[uid].hideFromLeaderboard = !db.users[uid].hideFromLeaderboard; saveDb(db);
                await ack(T(u, db.users[uid].hideFromLeaderboard ? 'hide_on_toast' : 'hide_off_toast'), true);
                return ctx.editMessageReplyMarkup(profileButtons(db.users[uid]).reply_markup).catch(() => {});
            }
            case 'gnew': await ack(); ctx.session.waitGroupName = true; return ctx.replyWithHTML(T(u, 'ask_group_name'));
            case 'gleave': { const db = getDb(); onboarding.leaveGroup(db.users[uid]); saveDb(db); await ack('✅'); return ctx.editMessageText(T(u, 'group_left')).catch(() => {}); }
            default: return ack();
        }
    });

    // ─── Matn kiritish: guruh nomi ─────────────────────────────
    bot.on('text', async (ctx, next) => {
        const s = ctx.session || {};
        const text = (ctx.message.text || '').trim();
        if (!s.waitGroupName) return next();
        if (text.startsWith('/') || i18n.isKnownButton(text) || text === '🚫 Bekor qilish') { s.waitGroupName = null; return next(); }
        const uid = ctx.from.id;
        const u = userOf(uid);
        if (s.waitGroupName) {
            if (text.length < 2 || text.length > 60) return ctx.replyWithHTML(T(u, 'ask_group_name'));
            s.waitGroupName = null;
            const db = getDb();
            const me = db.users[uid];
            if (me.groupCode) onboarding.leaveGroup(me);
            const g = onboarding.createGroup(me, text);
            me.groupCode = g.code;
            saveDb(db);
            const scr = groupScreen(ctx);
            return ctx.replyWithHTML(scr.text, scr.markup);
        }
        return next();
    });

    function profileExtra(uid) {
        const u = userOf(uid) || {};
        const st = state(uid);
        const g = onboarding.getGroups()[u.groupCode];
        return T(u, 'profile_extra', { streak: streakOf(uid), best: st.streak.best || 0, learned: learnedTotal(uid), group: g ? esc(g.name) : '—' });
    }

    // Test xato javobidan keyin ko'rsatiladigan ekran
    function wrongFeedback(uid, q, you) {
        const u = userOf(uid);
        return {
            text: T(u, 'wrong_feedback', { q: esc(q.q), you: esc(you || '—'), a: esc(q.a), ai: q.aiGuess ? T(u, 'wrong_ai') : '' }),
            markup: Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_next'), 'next_q')], [Markup.button.callback(T(u, 'btn_why_correct'), 'show_explanation'), Markup.button.callback(T(u, 'btn_report'), 'report_q')]]),
        };
    }

    // Reyting WebApp'i uchun ochiq statistika
    const publicStats = (uid) => ({ learned: learnedTotal(uid), streak: streakOf(uid) });

    return {
        publicStats, showMainMenu, showSubjects, showSubject, mainKeyboard, record, reportQuestion, profileExtra, profileButtons, streakOf,
        wrongFeedback, getSource, countsForRating,
    };
};
