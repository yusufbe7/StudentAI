'use strict';
// ============================================================
// 🧠 YODLASH TIZIMI (kabinetdagi testlar bo'yicha)
//  • Leitner qutilari: har savol uchun quti (1–5). To'g'ri → keyingi quti, xato → 1-quti.
//    Takrorlash oralig'i: 1-quti bugun, 2 → 1 kun, 3 → 3 kun, 4 → 7 kun, 5 → 16 kun.
//    3-qutiga yetgan savol "yodlangan" hisoblanadi.
//  • 🃏 Kartochka: savol → "Javobni ko'rsat" → "Bildim / Bilmadim"
//  • 🧠 Yodlash: muddati kelgan savollar + kunlik yangi savollar (barcha testlar bo'yicha)
//  • 📅 Imtihon sanasi → kunlik reja, ⏰ kunlik eslatma, 🔥 ketma-ket kunlar
//  • 🎓 Imtihon simulyatsiyasi: 25/50 savol, umumiy vaqt, oxirida baho
//  • Bepul foydalanuvchi har testning tasodifiy 100 ta savolini ko'radi (🔒 qolgani — Premium)
//  • 📊 Statistika + reyting: O'zbekiston / universitetim / guruhim
// Ma'lumot: <DATA_DIR>/study/<userId>.json, reminders.json
// Manba kaliti: lt_<testId> (kutubxonadagi test, foydalanuvchi kabinetiga ulangan)
// ============================================================

const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
const { Markup } = require('telegraf');
const i18n = require('./i18n');

const DAY = 24 * 3600 * 1000;
const INTERVALS = [0, 0, 1, 3, 7, 16]; // quti → kun
const LEARNED_BOX = 3;
const DEFAULT_NEW_PER_DAY = 20;
const REMINDER_TIMES = ['07:00', '09:00', '13:00', '18:00', '20:00', '21:00', '22:00'];
const PAGE = 10;

i18n.add({
    uz: {
        btn_upload: '📤 Test yuklash', btn_learn: '🧠 Yodlash', btn_mytests: '📚 Mening testlarim', btn_stats: '📊 Statistika',
        btn_profile: '👤 Profil', btn_premium: '⭐ Premium', btn_cancel: '❌ Bekor qilish', btn_menu: '🏠 Menyu',
        btn_change_name: "📝 Ismni o'zgartirish", btn_change_univ: "🎓 Universitetni o'zgartirish", btn_reminder: '⏰ Eslatma vaqti',
        btn_lang: '🌐 Til', btn_group: '👥 Guruhim',
        menu: "👤 <b>{name}</b> · 🎓 {univ}\n{premium}\n🔥 Ketma-ket: <b>{streak} kun</b> · 🧠 Bugun: <b>{today} ta</b>\n\nBo'limni tanlang 👇",
        menu_premium: '⭐ Premium: <b>{date}</b> gacha', menu_free: '🆓 Bepul tarif',
        mytests_title: '📚 <b>Mening testlarim</b>\n\nTestni tanlang:', mytests_empty: "📚 Kabinetingiz bo'sh.\n\n📤 <b>Test yuklash</b> orqali birinchi testingizni qo'shing.",
        lock_line: '🔒 {n} ta savol yopiq. Premium bilan hammasini oching →',
        subject_card: "{icon} <b>{name}</b>\n{meta}\n📝 Savollar: <b>{total} ta</b>\n🧠 Yodlandi: <b>{learned}/{visible}</b> ({pct}%)\n[{bar}]\n🔁 Bugun: <b>{today} ta</b>",
        meta_users: '👥 {n} talaba ishlatmoqda', meta_private: '🔒 Faqat siz uchun', meta_ai: '🤖 {n} tasi AI taxmini',
        exam_line: '\n📅 Imtihon: <b>{date}</b> — {days} kun qoldi, kuniga <b>{perDay} ta</b> yangi savol',
        exam_past: "\n📅 Imtihon sanasi o'tib ketgan ({date}). Yangisini belgilang.",
        btn_cards: '🃏 Kartochka bilan yodlash', btn_blitz: '⚡ Blitz (25)', btn_full: "📝 To'liq test", btn_sim: '🎓 Imtihon simulyatsiyasi',
        btn_wrongs_subj: '❌ Xatolarim ({n})', btn_exam_date: '📅 Imtihon sanasi', btn_back_tests: '⬅️ Mening testlarim',
        btn_view: "📋 Savollarni ko'rish", btn_rename: "✏️ Nomini o'zgartirish", btn_remove: '🗑 Kabinetdan olib tashlash',
        remove_confirm: '🗑 <b>{name}</b> kabinetingizdan olib tashlansinmi? Progress saqlanadi.', btn_yes_remove: 'Ha, olib tashlash', btn_no: "Yo'q",
        ask_rename: '✏️ Yangi nomni yozing:', renamed: '✅ Nom saqlandi.',
        view_title: '📋 <b>{name}</b> — {from}–{to} / {total}', view_ai: ' 🤖', view_none: "— javob yo'q",
        fc_head: '🃏 <b>Yodlash</b> · {i}/{n}\n📚 {subject}',
        fc_image: "🖼 (Rasmli savol — rasm testda ko'rinadi)",
        btn_show: "👀 Javobni ko'rsat", btn_know: '✅ Bildim', btn_dont: '❌ Bilmadim', btn_why: '💡 Tushuntirish', btn_stop: "🛑 To'xtatish",
        fc_answer: "✅ <b>To'g'ri javob:</b> <u>{a}</u>",
        fc_done: '🏁 <b>Takrorlash tugadi!</b>\n\n✅ Bildim: <b>{ok}</b>\n❌ Bilmadim: <b>{bad}</b>\n🔥 Ketma-ket: <b>{streak} kun</b>\n{progress}',
        fc_progress_line: '🧠 {name}: <b>{pct}%</b> yodlandi',
        today_empty: "🎉 <b>Bugungi takrorlash tugadi!</b>\n\n🔥 Ketma-ket: <b>{streak} kun</b>\nErtaga yangi savollar keladi. Hozir test bilan mustahkamlashingiz mumkin 👇",
        mistakes_empty: "🎉 Xatolaringiz yo'q! Avval yodlang yoki test ishlang.",
        ask_exam_date: "📅 Imtihon sanasini yozing (masalan: <i>15.01.2027</i>).\n\nO'chirish uchun: <i>0</i>",
        bad_date: "❌ Sanani KK.OO.YYYY ko'rinishida yozing, masalan: 15.01.2027",
        exam_saved: '✅ Saqlandi: <b>{date}</b> — {days} kun qoldi. Kuniga <b>{perDay} ta</b> yangi savol yodlaysiz.',
        exam_cleared: "✅ Imtihon sanasi o'chirildi.",
        sim_choose: "🎓 <b>Imtihon simulyatsiyasi</b>\n\nHEMIS kabi: vaqt cheklangan, javob darhol ko'rsatilmaydi, oxirida baho.\n\nNechta savol?",
        btn_sim25: '25 ta · 25 daqiqa', btn_sim50: '50 ta · 50 daqiqa',
        sim_limit: '🔒 Bepul tarifda kuniga 1 ta simulyatsiya. Premium bilan cheksiz.',
        sim_q: '🎓 <b>IMTIHON</b> · {i}/{n}\n⏱ Qoldi: <b>{left}</b>\n\n❓ <b>{q}</b>\n\n{opts}',
        btn_finish: '🏁 Yakunlash',
        sim_result: "🎓 <b>Imtihon natijasi</b> — {subject}\n\n✅ To'g'ri: <b>{ok}/{n}</b> ({pct}%)\n📈 Baho: <b>{grade}</b>\n⏱ Vaqt: <b>{time}</b>{timeout}",
        sim_timeout: '\n⏰ Vaqt tugadi — javob berilmaganlar xato hisoblandi.',
        sim_wrongs: '\n\n⚠️ <b>Xatolar:</b>\n',
        grade5: "5 (a'lo)", grade4: '4 (yaxshi)', grade3: '3 (qoniqarli)', grade2: '2 (qoniqarsiz)',
        btn_wrongs_cards: '🃏 Xatolarni yodlash', btn_share: '📤 Natijani ulashish',
        share_text: "{subject} bo'yicha imtihon simulyatsiyasida {pct}% oldim! Sen ham sinab ko'r 👇",
        reminder_title: '⏰ <b>Kunlik eslatma</b>\n\nHozir: <b>{cur}</b>\nQaysi vaqtda eslatay?',
        reminder_off: "o'chirilgan", btn_off: "❌ O'chirish", reminder_saved: '✅ Eslatma: <b>{cur}</b>',
        reminder_msg: '🔔 <b>Takrorlash vaqti!</b>\n\n🔥 Ketma-ket: <b>{streak} kun</b> — uzilib qolmasin!\n🧠 Bugun: <b>{n} ta</b> savol kutmoqda.',
        btn_start_review: '🧠 Boshlash',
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
        btn_upload: '📤 Загрузить тест', btn_learn: '🧠 Заучивание', btn_mytests: '📚 Мои тесты', btn_stats: '📊 Статистика',
        btn_profile: '👤 Профиль', btn_premium: '⭐ Премиум', btn_cancel: '❌ Отмена', btn_menu: '🏠 Меню',
        btn_change_name: '📝 Изменить имя', btn_change_univ: '🎓 Изменить вуз', btn_reminder: '⏰ Время напоминания',
        btn_lang: '🌐 Язык', btn_group: '👥 Моя группа',
        menu: '👤 <b>{name}</b> · 🎓 {univ}\n{premium}\n🔥 Серия: <b>{streak} дн.</b> · 🧠 Сегодня: <b>{today}</b>\n\nВыберите раздел 👇',
        menu_premium: '⭐ Премиум до <b>{date}</b>', menu_free: '🆓 Бесплатный тариф',
        mytests_title: '📚 <b>Мои тесты</b>\n\nВыберите тест:', mytests_empty: '📚 Кабинет пуст.\n\nДобавьте первый тест через <b>📤 Загрузить тест</b>.',
        lock_line: '🔒 Закрыто вопросов: {n}. Откройте все с Премиум →',
        subject_card: '{icon} <b>{name}</b>\n{meta}\n📝 Вопросов: <b>{total}</b>\n🧠 Выучено: <b>{learned}/{visible}</b> ({pct}%)\n[{bar}]\n🔁 Сегодня: <b>{today}</b>',
        meta_users: '👥 Используют: {n}', meta_private: '🔒 Только для вас', meta_ai: '🤖 Ответов от ИИ: {n}',
        exam_line: '\n📅 Экзамен: <b>{date}</b> — осталось {days} дн., <b>{perDay}</b> новых вопросов в день',
        exam_past: '\n📅 Дата экзамена прошла ({date}). Укажите новую.',
        btn_cards: '🃏 Учить карточками', btn_blitz: '⚡ Блиц (25)', btn_full: '📝 Полный тест', btn_sim: '🎓 Симуляция экзамена',
        btn_wrongs_subj: '❌ Мои ошибки ({n})', btn_exam_date: '📅 Дата экзамена', btn_back_tests: '⬅️ Мои тесты',
        btn_view: '📋 Просмотр вопросов', btn_rename: '✏️ Переименовать', btn_remove: '🗑 Убрать из кабинета',
        remove_confirm: '🗑 Убрать <b>{name}</b> из кабинета? Прогресс сохранится.', btn_yes_remove: 'Да, убрать', btn_no: 'Нет',
        ask_rename: '✏️ Напишите новое название:', renamed: '✅ Название сохранено.',
        view_title: '📋 <b>{name}</b> — {from}–{to} / {total}', view_ai: ' 🤖', view_none: '— нет ответа',
        fc_head: '🃏 <b>Заучивание</b> · {i}/{n}\n📚 {subject}',
        fc_image: '🖼 (Вопрос с картинкой — картинка видна в тесте)',
        btn_show: '👀 Показать ответ', btn_know: '✅ Знаю', btn_dont: '❌ Не знаю', btn_why: '💡 Объяснение', btn_stop: '🛑 Стоп',
        fc_answer: '✅ <b>Правильный ответ:</b> <u>{a}</u>',
        fc_done: '🏁 <b>Повторение завершено!</b>\n\n✅ Знаю: <b>{ok}</b>\n❌ Не знаю: <b>{bad}</b>\n🔥 Серия: <b>{streak} дн.</b>\n{progress}',
        fc_progress_line: '🧠 {name}: выучено <b>{pct}%</b>',
        today_empty: '🎉 <b>На сегодня всё повторено!</b>\n\n🔥 Серия: <b>{streak} дн.</b>\nЗавтра будут новые вопросы. Сейчас можно закрепить тестом 👇',
        mistakes_empty: '🎉 Ошибок нет! Сначала поучите или решите тест.',
        ask_exam_date: '📅 Напишите дату экзамена (например: <i>15.01.2027</i>).\n\nЧтобы удалить: <i>0</i>',
        bad_date: '❌ Формат ДД.ММ.ГГГГ, например: 15.01.2027',
        exam_saved: '✅ Сохранено: <b>{date}</b> — осталось {days} дн. По <b>{perDay}</b> новых вопросов в день.',
        exam_cleared: '✅ Дата экзамена удалена.',
        sim_choose: '🎓 <b>Симуляция экзамена</b>\n\nКак в HEMIS: время ограничено, ответы не показываются сразу, в конце оценка.\n\nСколько вопросов?',
        btn_sim25: '25 вопр. · 25 мин', btn_sim50: '50 вопр. · 50 мин',
        sim_limit: '🔒 Бесплатно — 1 симуляция в день. С Премиум без ограничений.',
        sim_q: '🎓 <b>ЭКЗАМЕН</b> · {i}/{n}\n⏱ Осталось: <b>{left}</b>\n\n❓ <b>{q}</b>\n\n{opts}',
        btn_finish: '🏁 Завершить',
        sim_result: '🎓 <b>Результат экзамена</b> — {subject}\n\n✅ Верно: <b>{ok}/{n}</b> ({pct}%)\n📈 Оценка: <b>{grade}</b>\n⏱ Время: <b>{time}</b>{timeout}',
        sim_timeout: '\n⏰ Время вышло — неотвеченные засчитаны как ошибки.',
        sim_wrongs: '\n\n⚠️ <b>Ошибки:</b>\n',
        grade5: '5 (отлично)', grade4: '4 (хорошо)', grade3: '3 (удовл.)', grade2: '2 (неудовл.)',
        btn_wrongs_cards: '🃏 Учить ошибки', btn_share: '📤 Поделиться',
        share_text: 'Набрал {pct}% на симуляции экзамена «{subject}»! Попробуй и ты 👇',
        reminder_title: '⏰ <b>Ежедневное напоминание</b>\n\nСейчас: <b>{cur}</b>\nВо сколько напоминать?',
        reminder_off: 'выключено', btn_off: '❌ Выключить', reminder_saved: '✅ Напоминание: <b>{cur}</b>',
        reminder_msg: '🔔 <b>Время повторения!</b>\n\n🔥 Серия: <b>{streak} дн.</b> — не прерывайте!\n🧠 Сегодня ждут: <b>{n}</b> вопросов.',
        btn_start_review: '🧠 Начать',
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
const LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

function atomicWrite(file, data) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, typeof data === 'string' ? data : JSON.stringify(data));
    fs.renameSync(tmp, file);
}

module.exports = function createStudy(bot, deps) {
    const {
        DATA_DIR, getDb, saveDb, esc, ADMIN_ID, isAdmin, isPremium, premiumUntil, freeCount, library, bank, readJSON, writeJSON,
        onboarding, getLeaderboard, runQuiz, getHandleExplanation, extraMenuRows = () => [],
        onVerifiedCorrect = () => {}, webAppUrl = () => null,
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
        st.cards ||= {}; st.exams ||= {}; st.streak ||= { count: 0, best: 0, last: null }; st.newIntro ||= { date: null, byKey: {} };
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

    // Javobni qayd etish (kartochka, test, simulyatsiya)
    function record(uid, key, q, correct) {
        if (!key || !q?.q) return;
        const st = state(uid);
        const id = q._id || bank.hashOf(q.q, q.options);
        const cards = (st.cards[key] ||= {});
        let c = cards[id];
        const now = Date.now();
        if (!c) {
            c = cards[id] = { box: correct ? 2 : 1, seen: 0, wrong: 0 };
            const today = tashkentDate();
            if (st.newIntro.date !== today) st.newIntro = { date: today, byKey: {} };
            st.newIntro.byKey[key] = (st.newIntro.byKey[key] || 0) + 1;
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
    const countsForRating = (key) => !!(key?.startsWith('lt_') && library.getTest(key.slice(3))?.builtin);

    // ─── Statistika ────────────────────────────────────────────
    function daysLeft(date) {
        const [d, m, y] = date.split('.').map(Number);
        return Math.round((Date.UTC(y, m - 1, d) - Date.parse(`${tashkentDate()}T00:00:00Z`)) / DAY);
    }
    function newPerDay(st, src) {
        const date = st.exams[src.key];
        const unseen = src.questions.filter((q) => !st.cards[src.key]?.[q._id]).length;
        if (date) { const days = daysLeft(date); if (days > 0) return Math.max(5, Math.min(100, Math.ceil(unseen / days))); }
        return Math.min(DEFAULT_NEW_PER_DAY, unseen);
    }
    function subjectStats(uid, src) {
        const st = state(uid);
        const cards = st.cards[src.key] || {};
        const now = Date.now();
        let learned = 0, due = 0, unseen = 0, wrongs = 0;
        for (const q of src.questions) {
            const c = cards[q._id];
            if (!c) { unseen++; continue; }
            if (c.box >= LEARNED_BOX) learned++;
            if (c.due <= now) due++;
            if (c.wrong > 0 && c.box <= 2) wrongs++;
        }
        const introduced = st.newIntro.date === tashkentDate() ? st.newIntro.byKey[src.key] || 0 : 0;
        const fresh = Math.max(0, Math.min(unseen, newPerDay(st, src) - introduced));
        const visible = src.questions.length;
        return { visible, learned, due, fresh, today: due + fresh, wrongs, pct: visible ? Math.round((learned / visible) * 100) : 0 };
    }
    const todayCount = (uid) => userSourceKeys(uid).reduce((n, k) => { const s = getSource(k, uid); return s ? n + subjectStats(uid, s).today : n; }, 0);
    const learnedTotal = (uid) => Object.values(state(uid).cards).reduce((n, cards) => n + Object.values(cards).filter((c) => c.box >= LEARNED_BOX).length, 0);
    const lockedTotal = (uid, keys) => keys.reduce((n, k) => n + (getSource(k, uid)?.locked || 0), 0);

    function buildQueue(uid, keys, { onlyWrongs = false, max = 100 } = {}) {
        const st = state(uid);
        const now = Date.now();
        const due = [], fresh = [];
        for (const key of keys) {
            const src = getSource(key, uid);
            if (!src) continue;
            const cards = st.cards[key] || {};
            if (onlyWrongs) { for (const q of src.questions) { const c = cards[q._id]; if (c && c.wrong > 0 && c.box <= 2) due.push(q); } continue; }
            const stats = subjectStats(uid, src);
            for (const q of src.questions) { const c = cards[q._id]; if (c && c.due <= now) due.push(q); }
            fresh.push(...src.questions.filter((q) => !cards[q._id]).slice(0, stats.fresh));
        }
        return [...shuffle(due), ...fresh].slice(0, max);
    }

    // ─── Asosiy menyu ──────────────────────────────────────────
    function mainKeyboard(ctx, u) {
        const b = (k) => T(u, k);
        return Markup.keyboard([
            ...extraMenuRows(ctx),
            [b('btn_upload'), b('btn_learn')],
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
            streak: streakOf(ctx.from.id), today: todayCount(ctx.from.id),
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
        if (src.test.isPrivate) meta.push(T(u, 'meta_private'));
        else meta.push(T(u, 'meta_users', { n: library.usersCount(src.test.id) }));
        if (src.aiCount) meta.push(T(u, 'meta_ai', { n: src.aiCount }));
        let text = T(u, 'subject_card', { icon: src.icon, name: esc(src.name), meta: meta.join(' · '), total: src.total, visible: s.visible, learned: s.learned, pct: s.pct, bar: bar(s.pct), today: s.today });
        const date = state(uid).exams[src.key];
        if (date) { const days = daysLeft(date); text += days > 0 ? T(u, 'exam_line', { date, days, perDay: newPerDay(state(uid), src) }) : T(u, 'exam_past', { date }); }
        if (src.locked) text += `\n\n${T(u, 'lock_line', { n: src.locked })}`;
        const k = src.key;
        const rows = [
            [Markup.button.callback(`${T(u, 'btn_cards')} (${s.today})`, `st:c:${k}`)],
            [Markup.button.callback(T(u, 'btn_blitz'), `st:b:${k}`), Markup.button.callback(T(u, 'btn_full'), `st:f:${k}`)],
            [Markup.button.callback(T(u, 'btn_sim'), `st:e:${k}`)],
            [Markup.button.callback(T(u, 'btn_wrongs_subj', { n: s.wrongs }), `st:w:${k}`), Markup.button.callback(T(u, 'btn_exam_date'), `st:d:${k}`)],
            [Markup.button.callback(T(u, 'btn_view'), `st:v:${src.test.id}:0`), Markup.button.callback(T(u, 'btn_rename'), `st:rn:${src.test.id}`)],
        ];
        if (src.locked) rows.push([premiumBtn(u)]);
        rows.push([Markup.button.callback(T(u, 'btn_remove'), `st:rm:${src.test.id}`), Markup.button.callback(T(u, 'btn_back_tests'), 'st:list')]);
        return { text, markup: Markup.inlineKeyboard(rows) };
    }
    async function showSubject(ctx, key, isEdit = true) {
        const src = getSource(key, ctx.from.id);
        if (!src) return ctx.reply('⚠️ Test topilmadi.');
        const { text, markup } = subjectCard(ctx.from.id, src);
        if (isEdit) return ctx.editMessageText(text, { parse_mode: 'HTML', ...markup }).catch(() => ctx.replyWithHTML(text, markup));
        return ctx.replyWithHTML(text, markup);
    }

    // 📋 Savollarni ko'rish (faqat ochiq savollar)
    function viewPage(uid, testId, page) {
        const u = userOf(uid);
        const v = library.visibleFor(uid, testId, isPremium(uid), freeCount());
        const name = library.linkOf(uid, testId)?.customName || library.getTest(testId)?.title || '';
        const from = page * PAGE;
        const items = v.visible.slice(from, from + PAGE);
        let text = T(u, 'view_title', { name: esc(name), from: from + 1, to: from + items.length, total: v.visible.length });
        items.forEach((q, i) => {
            text += `\n\n<b>${from + i + 1}.</b> ${esc(q.q)}`;
            for (const o of q.options) text += `\n${o === q.a ? '✅' : '▫️'} ${esc(o)}`;
            if (!q.a) text += `\n${T(u, 'view_none')}`;
            else if (q.source === 'ai') text += T(u, 'view_ai');
        });
        if (text.length > 3900) text = `${text.slice(0, 3890)}…`;
        if (v.locked) text += `\n\n${T(u, 'lock_line', { n: v.locked })}`;
        const nav = [];
        if (page > 0) nav.push(Markup.button.callback('⬅️', `st:v:${testId}:${page - 1}`));
        if (from + PAGE < v.visible.length) nav.push(Markup.button.callback('➡️', `st:v:${testId}:${page + 1}`));
        const rows = [];
        if (nav.length) rows.push(nav);
        if (v.locked) rows.push([premiumBtn(u)]);
        rows.push([Markup.button.callback(T(u, 'btn_back_tests'), `st:s:lt_${testId}`)]);
        return { text, markup: Markup.inlineKeyboard(rows) };
    }

    // ─── 🃏 Kartochka ──────────────────────────────────────────
    async function startCards(ctx, queue, keys) {
        const u = userOf(ctx.from.id);
        if (!queue.length) {
            const locked = lockedTotal(ctx.from.id, keys);
            let text = T(u, 'today_empty', { streak: streakOf(ctx.from.id) });
            const rows = [[Markup.button.callback(T(u, 'btn_mytests'), 'st:list')]];
            if (locked) { text += `\n\n${T(u, 'lock_line', { n: locked })}`; rows.unshift([premiumBtn(u)]); }
            return ctx.replyWithHTML(text, Markup.inlineKeyboard(rows));
        }
        ctx.session.fc = { queue: queue.map((q) => ({ k: q._sk, id: q._id })), i: 0, ok: 0, bad: 0, retried: [], keys: [...new Set(queue.map((q) => q._sk))] };
        return sendCard(ctx, false, true);
    }
    const findQ = (uid, k, id) => getSource(k, uid)?.questions.find((q) => q._id === id) || null;
    async function sendCard(ctx, showAnswer, isNew = false) {
        const fc = ctx.session.fc;
        const u = userOf(ctx.from.id);
        if (!fc) return showMainMenu(ctx);
        let item = fc.queue[fc.i];
        let q = item && findQ(ctx.from.id, item.k, item.id);
        while (item && !q) { fc.i++; item = fc.queue[fc.i]; q = item && findQ(ctx.from.id, item.k, item.id); }
        if (!item) return finishCards(ctx);
        const src = getSource(item.k, ctx.from.id);
        let text = `${T(u, 'fc_head', { i: fc.i + 1, n: fc.queue.length, subject: esc(src?.name || '') })}\n\n❓ <b>${esc(q.q)}</b>`;
        if (q.image) text += `\n\n${T(u, 'fc_image')}`;
        let rows;
        if (!showAnswer) rows = [[Markup.button.callback(T(u, 'btn_show'), 'fc:show')], [Markup.button.callback(T(u, 'btn_stop'), 'fc:stop')]];
        else {
            text += `\n\n${T(u, 'fc_answer', { a: esc(q.a) })}${q.aiGuess ? T(u, 'wrong_ai') : ''}`;
            rows = [
                [Markup.button.callback(T(u, 'btn_know'), 'fc:y'), Markup.button.callback(T(u, 'btn_dont'), 'fc:n')],
                [Markup.button.callback(T(u, 'btn_why'), 'fc:x'), Markup.button.callback(T(u, 'btn_report'), 'fc:r')],
                [Markup.button.callback(T(u, 'btn_stop'), 'fc:stop')],
            ];
        }
        const m = Markup.inlineKeyboard(rows);
        if (isNew) return ctx.replyWithHTML(text, m);
        return ctx.editMessageText(text, { parse_mode: 'HTML', ...m }).catch(() => ctx.replyWithHTML(text, m));
    }
    async function finishCards(ctx) {
        const uid = ctx.from.id;
        const u = userOf(uid);
        const fc = ctx.session.fc || { ok: 0, bad: 0, keys: [] };
        ctx.session.fc = null;
        const lines = fc.keys.slice(0, 5).map((k) => { const src = getSource(k, uid); return src ? T(u, 'fc_progress_line', { name: esc(src.name), pct: subjectStats(uid, src).pct }) : ''; }).filter(Boolean);
        let text = T(u, 'fc_done', { ok: fc.ok, bad: fc.bad, streak: streakOf(uid), progress: lines.join('\n') });
        const rows = [[Markup.button.callback(T(u, 'btn_mytests'), 'st:list')]];
        if (fc.keys[0]) rows.unshift([Markup.button.callback(T(u, 'btn_blitz'), `st:b:${fc.keys[0]}`)]);
        const locked = lockedTotal(uid, fc.keys);
        if (locked) { text += `\n\n${T(u, 'lock_line', { n: locked })}`; rows.unshift([premiumBtn(u)]); }
        return ctx.editMessageText(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) }).catch(() => ctx.replyWithHTML(text, Markup.inlineKeyboard(rows)));
    }

    bot.action(/^fc:(\w+)$/, async (ctx) => {
        const act = ctx.match[1];
        const fc = ctx.session.fc;
        if (!fc) { await ctx.answerCbQuery('⚠️').catch(() => {}); return showMainMenu(ctx); }
        const item = fc.queue[fc.i];
        if (act === 'stop') { await ctx.answerCbQuery().catch(() => {}); return finishCards(ctx); }
        if (act === 'show') { await ctx.answerCbQuery().catch(() => {}); return sendCard(ctx, true); }
        const q = item && findQ(ctx.from.id, item.k, item.id);
        if (act === 'r') {
            if (q) reportQuestion(ctx.from.id, item.k, q);
            return ctx.answerCbQuery('✅ Rahmat! Savol tekshiruvga yuborildi.', { show_alert: true }).catch(() => {});
        }
        if (act === 'x') {
            if (!q) return ctx.answerCbQuery();
            const s = ctx.session;
            const keep = { activeList: s.activeList, index: s.index, isTurbo: s.isTurbo, currentSubject: s.currentSubject, personalTestId: s.personalTestId };
            Object.assign(s, { activeList: [q], index: 0, isTurbo: true, currentSubject: item.k, personalTestId: null });
            try { await getHandleExplanation()(ctx); } finally { Object.assign(s, keep); }
            return;
        }
        if (act === 'y' || act === 'n') {
            const ok = act === 'y';
            await ctx.answerCbQuery(ok ? '✅' : '🔁').catch(() => {});
            if (q) record(ctx.from.id, item.k, q, ok);
            if (ok) fc.ok++; else {
                fc.bad++;
                const tag = `${item.k}|${item.id}`;
                if (!fc.retried.includes(tag)) { fc.retried.push(tag); fc.queue.push({ ...item }); }
            }
            fc.i++;
            return sendCard(ctx, false);
        }
        return ctx.answerCbQuery();
    });

    // ─── 🎓 Imtihon simulyatsiyasi ─────────────────────────────
    const exams = new Map();
    const fmtTime = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
    const tgFor = (u) => (u?.lang === 'uzc' ? i18n.wrapTelegram(bot.telegram) : bot.telegram);
    const simAllowed = (uid) => isAdmin(uid) || isPremium(uid) || state(uid).simDate !== tashkentDate();
    async function startSim(ctx, key, n) {
        const uid = ctx.from.id;
        const u = userOf(uid);
        const src = getSource(key, uid);
        if (!src?.questions.length) return ctx.reply('⚠️');
        if (!simAllowed(uid)) return ctx.replyWithHTML(T(u, 'sim_limit'), Markup.inlineKeyboard([[premiumBtn(u)]]));
        const st = state(uid); st.simDate = tashkentDate(); saveState(uid, st);
        const list = shuffle(src.questions).slice(0, n).map((q) => ({ ...q, options: shuffle(q.options) }));
        const ex = { key, name: src.name, list, i: 0, ok: 0, wrongs: [], startAt: Date.now(), endAt: Date.now() + list.length * 60 * 1000, chatId: ctx.chat.id, msgId: null };
        const old = exams.get(uid); if (old?.timer) clearTimeout(old.timer);
        exams.set(uid, ex);
        ex.timer = setTimeout(() => finishSim(uid, null, true).catch((e) => console.error('[sim]', e.message)), ex.endAt - Date.now() + 500);
        return sendSimQ(ctx, uid, true);
    }
    async function sendSimQ(ctx, uid, isNew = false) {
        const ex = exams.get(uid);
        const u = userOf(uid);
        if (!ex) return;
        if (ex.i >= ex.list.length || Date.now() >= ex.endAt) return finishSim(uid, ctx, Date.now() >= ex.endAt);
        const q = ex.list[ex.i];
        const opts = q.options.map((o, i) => `<b>${LABELS[i]})</b> ${esc(o)}`).join('\n\n');
        const text = T(u, 'sim_q', { i: ex.i + 1, n: ex.list.length, left: fmtTime(ex.endAt - Date.now()), q: esc(q.q), opts });
        const m = Markup.inlineKeyboard([q.options.map((_, i) => Markup.button.callback(LABELS[i], `ex:a:${ex.i}:${i}`)), [Markup.button.callback(T(u, 'btn_finish'), 'ex:stop')]]);
        if (isNew) { const msg = await ctx.replyWithHTML(text, m); ex.msgId = msg?.message_id; return msg; }
        return ctx.editMessageText(text, { parse_mode: 'HTML', ...m }).catch(() => ctx.replyWithHTML(text, m));
    }
    async function finishSim(uid, ctx, timeout = false) {
        const ex = exams.get(uid);
        if (!ex) return;
        exams.delete(uid);
        if (ex.timer) clearTimeout(ex.timer);
        const u = userOf(uid);
        for (let j = ex.i; j < ex.list.length; j++) ex.wrongs.push({ q: ex.list[j], you: '—' });
        const n = ex.list.length;
        const pct = Math.round((ex.ok / n) * 100);
        const grade = pct >= 86 ? 'grade5' : pct >= 71 ? 'grade4' : pct >= 56 ? 'grade3' : 'grade2';
        let text = T(u, 'sim_result', { subject: esc(ex.name), ok: ex.ok, n, pct, grade: T(u, grade), time: fmtTime(Math.min(Date.now(), ex.endAt) - ex.startAt), timeout: timeout ? T(u, 'sim_timeout') : '' });
        if (ex.wrongs.length) {
            text += T(u, 'sim_wrongs');
            for (const [i, w] of ex.wrongs.entries()) {
                const block = `\n<b>${i + 1}.</b> ${esc(w.q.q)}\n✅ ${esc(w.q.a)}\n`;
                if ((text + block).length > 3700) { text += '\n…'; break; }
                text += block;
            }
        }
        const st = state(uid); touchStreak(st); saveState(uid, st);
        const botName = bot.botInfo?.username || '';
        const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/${botName}?start=ref_${uid}`)}&text=${encodeURIComponent(i18n.t(L(u), 'share_text', { subject: ex.name, pct }))}`;
        const rows = [];
        if (ex.wrongs.length) rows.push([Markup.button.callback(T(u, 'btn_wrongs_cards'), `st:w:${ex.key}`)]);
        if (botName) rows.push([Markup.button.url(T(u, 'btn_share'), shareUrl)]);
        rows.push([Markup.button.callback(T(u, 'btn_back_tests'), `st:s:${ex.key}`)]);
        const m = Markup.inlineKeyboard(rows);
        if (ctx) return ctx.editMessageText(text, { parse_mode: 'HTML', ...m }).catch(() => ctx.replyWithHTML(text, m));
        const tg = tgFor(u);
        if (ex.msgId) await tg.editMessageReplyMarkup(ex.chatId, ex.msgId, undefined, { inline_keyboard: [] }).catch(() => {});
        return tg.sendMessage(ex.chatId, text, { parse_mode: 'HTML', ...m }).catch(() => {});
    }
    bot.action(/^ex:(a|stop)(?::(\d+):(\d+))?$/, async (ctx) => {
        const uid = ctx.from.id;
        const ex = exams.get(uid);
        if (!ex) { await ctx.answerCbQuery('⚠️').catch(() => {}); return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {}); }
        if (ctx.match[1] === 'stop') { await ctx.answerCbQuery().catch(() => {}); return finishSim(uid, ctx, false); }
        if (parseInt(ctx.match[2], 10) !== ex.i) return ctx.answerCbQuery().catch(() => {});
        await ctx.answerCbQuery().catch(() => {});
        if (Date.now() >= ex.endAt) return finishSim(uid, ctx, true);
        const q = ex.list[ex.i];
        const chosen = q.options[parseInt(ctx.match[3], 10)];
        const ok = chosen === q.a;
        if (ok) { ex.ok++; onVerifiedCorrect(uid, q); } else ex.wrongs.push({ q, you: chosen });
        record(uid, ex.key, q, ok);
        ex.i++;
        return sendSimQ(ctx, uid);
    });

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
            const id = onboarding.univIdOf(u);
            const list = all.filter((x) => (id ? onboarding.univIdOf(x) === id : x.universityRaw && x.universityRaw === u.universityRaw)).sort((a, b) => (b.score || 0) - (a.score || 0));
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

    // ─── Eslatma ───────────────────────────────────────────────
    const remPath = path.join(DATA_DIR, 'reminders.json');
    function setReminder(uid, time) { const r = readJSON(remPath, {}); if (time) r[String(uid)] = time; else delete r[String(uid)]; writeJSON(remPath, r); }
    const reminderOf = (uid) => readJSON(remPath, {})[String(uid)] || null;
    function reminderMarkup(u) {
        const rows = [];
        for (let i = 0; i < REMINDER_TIMES.length; i += 4) rows.push(REMINDER_TIMES.slice(i, i + 4).map((tm) => Markup.button.callback(tm, `st:rem:${tm.replace(':', '')}`)));
        rows.push([Markup.button.callback(T(u, 'btn_off'), 'st:rem:off')]);
        return Markup.inlineKeyboard(rows);
    }
    cron.schedule('* * * * *', async () => {
        const now = new Date(Date.now() + 5 * 3600 * 1000);
        const hm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
        const due = Object.entries(readJSON(remPath, {})).filter(([, tm]) => tm === hm).map(([id]) => id);
        const today = tashkentDate();
        for (const id of due) {
            try {
                const u = userOf(id);
                if (!u?.isRegistered || state(id).streak.last === today) continue;
                const n = todayCount(id);
                if (!n) continue;
                await tgFor(u).sendMessage(id, T(u, 'reminder_msg', { streak: streakOf(id), n }), { parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_start_review'), 'st:today')]]) });
            } catch (e) { if (/blocked|deactivated|chat not found/i.test(e.message)) setReminder(id, null); }
            await new Promise((r) => setTimeout(r, 50));
        }
    }, { timezone: 'UTC' });

    // Profil ostidagi sozlamalar tugmalari
    function profileButtons(u) {
        return Markup.inlineKeyboard([
            [Markup.button.callback(T(u, 'btn_change_name'), 'st:pname'), Markup.button.callback(T(u, 'btn_change_univ'), 'st:puniv')],
            [Markup.button.callback(T(u, 'btn_reminder'), 'st:prem'), Markup.button.callback(T(u, 'btn_lang'), 'st:plang')],
            [Markup.button.callback(T(u, 'btn_group'), 'st:grp'), premiumBtn(u)],
            [Markup.button.callback(T(u, u?.hideFromLeaderboard ? 'btn_hide_on' : 'btn_hide_off'), 'st:hide')],
        ]);
    }

    // ─── Menyu tugmalari ───────────────────────────────────────
    const hears = (key, fn) => bot.hears(i18n.t('uz', key), fn);
    hears('btn_mytests', (ctx) => showSubjects(ctx));
    hears('btn_learn', (ctx) => {
        const keys = userSourceKeys(ctx.from.id);
        if (!keys.length) return ctx.replyWithHTML(T(userOf(ctx.from.id), 'mytests_empty'));
        return startCards(ctx, buildQueue(ctx.from.id, keys), keys);
    });
    hears('btn_stats', (ctx) => {
        const u = userOf(ctx.from.id);
        const kb = ratingKeyboard(u);
        const url = webAppUrl('/leaderboard/');
        if (url) kb.reply_markup.inline_keyboard.unshift([Markup.button.webApp(T(u, 'btn_open_rating'), url)]);
        return ctx.replyWithHTML(`${statsText(ctx.from.id)}\n\n${ratingText(ctx.from.id, 'univ')}`, kb);
    });
    hears('btn_menu', (ctx) => showMainMenu(ctx));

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
            case 'c': await ack(); return startCards(ctx, buildQueue(uid, [arg]), [arg]);
            case 'b':
            case 'f': {
                await ack();
                const src = getSource(arg, uid);
                if (!src?.questions.length) return ctx.reply('⚠️');
                let list = shuffle(src.questions);
                if (act === 'b') list = list.slice(0, 25);
                return runQuiz(ctx, arg, list);
            }
            case 'e':
                await ack();
                return ctx.replyWithHTML(T(u, 'sim_choose'), Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_sim25'), `st:e25:${arg}`)], [Markup.button.callback(T(u, 'btn_sim50'), `st:e50:${arg}`)]]));
            case 'e25':
            case 'e50': await ack(); return startSim(ctx, arg, act === 'e25' ? 25 : 50);
            case 'w': {
                await ack();
                const q = buildQueue(uid, [arg], { onlyWrongs: true });
                if (!q.length) return ctx.reply(T(u, 'mistakes_empty'));
                return startCards(ctx, q, [arg]);
            }
            case 'today': { await ack(); const keys = userSourceKeys(uid); return startCards(ctx, buildQueue(uid, keys), keys); }
            case 'd': await ack(); ctx.session.waitExamDate = arg; return ctx.replyWithHTML(T(u, 'ask_exam_date'));
            case 'v': {
                await ack();
                const [tid, page] = arg.split(':');
                if (!library.linkOf(uid, tid)) return;
                const p = viewPage(uid, tid, parseInt(page, 10) || 0);
                return ctx.editMessageText(p.text, { parse_mode: 'HTML', ...p.markup }).catch(() => ctx.replyWithHTML(p.text, p.markup));
            }
            case 'rn': await ack(); ctx.session.waitRename = arg; return ctx.reply(T(u, 'ask_rename'));
            case 'rm': {
                await ack();
                const name = library.linkOf(uid, arg)?.customName || library.getTest(arg)?.title || '';
                return ctx.editMessageText(T(u, 'remove_confirm', { name: esc(name) }), { parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_yes_remove'), `st:rmok:${arg}`), Markup.button.callback(T(u, 'btn_no'), `st:s:lt_${arg}`)]]) }).catch(() => {});
            }
            case 'rmok': library.unlink(uid, arg); await ack('✅'); return showSubjects(ctx, true);
            case 'rem': {
                const tm = arg === 'off' ? null : `${arg.slice(0, 2)}:${arg.slice(2)}`;
                if (tm && !REMINDER_TIMES.includes(tm)) return ack();
                setReminder(uid, tm);
                await ack('✅');
                return ctx.editMessageText(T(u, 'reminder_saved', { cur: tm || T(u, 'reminder_off') }), { parse_mode: 'HTML' }).catch(() => {});
            }
            case 'prem': await ack(); return ctx.replyWithHTML(T(u, 'reminder_title', { cur: reminderOf(uid) || T(u, 'reminder_off') }), reminderMarkup(u));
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

    // ─── Matn kiritish: imtihon sanasi, guruh nomi, test nomi ──
    bot.on('text', async (ctx, next) => {
        const s = ctx.session || {};
        const text = (ctx.message.text || '').trim();
        if (!s.waitExamDate && !s.waitGroupName && !s.waitRename) return next();
        if (text.startsWith('/') || i18n.isKnownButton(text) || text === '🚫 Bekor qilish') { s.waitExamDate = s.waitGroupName = s.waitRename = null; return next(); }
        const uid = ctx.from.id;
        const u = userOf(uid);
        if (s.waitRename) {
            const tid = s.waitRename;
            if (text.length < 2 || text.length > 80) return ctx.reply(T(u, 'ask_rename'));
            s.waitRename = null;
            library.renameLink(uid, tid, text);
            await ctx.reply(T(u, 'renamed'));
            return showSubject(ctx, `lt_${tid}`, false);
        }
        if (s.waitExamDate) {
            const key = s.waitExamDate;
            const st = state(uid);
            if (text === '0') { delete st.exams[key]; saveState(uid, st); s.waitExamDate = null; return ctx.replyWithHTML(T(u, 'exam_cleared')); }
            const m = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
            const valid = m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12;
            if (!valid) return ctx.replyWithHTML(T(u, 'bad_date'));
            const date = `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}.${m[3]}`;
            const days = daysLeft(date);
            if (days <= 0 || days > 400) return ctx.replyWithHTML(T(u, 'bad_date'));
            st.exams[key] = date; saveState(uid, st);
            s.waitExamDate = null;
            const src = getSource(key, uid);
            await ctx.replyWithHTML(T(u, 'exam_saved', { date, days, perDay: src ? newPerDay(st, src) : '—' }));
            return src ? showSubject(ctx, key, false) : undefined;
        }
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
        publicStats, showMainMenu, showSubjects, showSubject, mainKeyboard, record, reportQuestion, setReminder, profileExtra, profileButtons, streakOf,
        wrongFeedback, getSource, countsForRating,
    };
};
