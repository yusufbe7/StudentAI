'use strict';
// ============================================================
// 🧠 YODLASH TIZIMI
//  • Leitner qutilari: har savol uchun quti (1–5). To'g'ri → keyingi quti, xato → 1-quti.
//    Takrorlash oralig'i: 1-quti bugun, 2 → 1 kun, 3 → 3 kun, 4 → 7 kun, 5 → 16 kun.
//    3-qutiga yetgan savol "yodlangan" hisoblanadi.
//  • 🃏 Kartochka: savol → "Javobni ko'rsat" → "Bildim / Bilmadim"
//  • 🧠 Bugungi takrorlash: muddati kelgan savollar + kunlik yangi savollar
//  • 📅 Imtihon sanasi → kunlik reja, ⏰ kunlik eslatma, 🔥 ketma-ket kunlar
//  • 🎓 Imtihon simulyatsiyasi: 25/50 savol, umumiy vaqt, oxirida baho
//  • 🌍 Umumiy testlar: talaba yuklagan testni universiteti bilan ulashadi,
//    bir xil savollar birlashtiriladi, 3 ta shikoyat → savol yashiriladi
//  • 📊 Reyting: O'zbekiston / universitetim / guruhim
// Ma'lumot: <DATA_DIR>/study/<userId>.json, shared_pools.json, hidden_questions.json, reminders.json
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cron = require('node-cron');
const { Markup } = require('telegraf');
const i18n = require('./i18n');
const U = require('./universities');

const DAY = 24 * 3600 * 1000;
const INTERVALS = [0, 0, 1, 3, 7, 16]; // quti → kun
const LEARNED_BOX = 3;
const DEFAULT_NEW_PER_DAY = 20;
const REMINDER_TIMES = ['07:00', '09:00', '13:00', '18:00', '20:00', '21:00', '22:00'];

i18n.add({
    uz: {
        btn_subjects: '📚 Fanlarim', btn_today: '🧠 Bugungi takrorlash', btn_upload: '📤 Test yuklash', btn_mistakes: '❌ Xatolarim',
        btn_rating: '📊 Reyting', btn_profile: '👤 Profil', btn_settings: '⚙️ Sozlamalar',
        btn_change_name: "📝 Ismni o'zgartirish", btn_change_profile: "🎓 Universitet va yo'nalish", btn_reminder: '⏰ Eslatma vaqti',
        btn_lang: '🌐 Til', btn_group: '👥 Guruhim', btn_back: '⬅️ Orqaga (Fanlar)',
        menu: "👤 <b>{name}</b>\n🎓 {univ}\n📘 {dir} · {kurs} · {sem}\n\n🔥 Ketma-ket: <b>{streak} kun</b>\n🧠 Bugun takrorlash: <b>{today} ta</b>\n\nBo'limni tanlang 👇",
        settings: '⚙️ <b>Sozlamalar</b>',
        subjects_title: '📚 <b>Fanlarim</b>\n\nFanni tanlang:',
        subjects_empty_univ: "\n\n🌍 Universitetingizdan hali test ulashilmagan. Birinchi bo'lib yuklang va ulashing: <b>+100 ball va 7 kun VIP</b> 🎁",
        btn_other_univ: '🌍 Boshqa universitetlar testlari',
        btn_my_tests: '📂 Mening testlarim',
        subject_card: "{icon} <b>{name}</b>\n{meta}\n📝 Savollar: <b>{total} ta</b>\n🧠 Yodlandi: <b>{learned}/{total}</b> ({pct}%)\n[{bar}]\n🔁 Bugun takrorlash: <b>{today} ta</b>",
        exam_line: '\n📅 Imtihon: <b>{date}</b> — {days} kun qoldi, kuniga <b>{perDay} ta</b> yangi savol',
        exam_past: "\n📅 Imtihon sanasi o'tib ketgan ({date}). Yangisini belgilang.",
        btn_cards: '🃏 Kartochka bilan yodlash', btn_blitz: '⚡ Blitz (25)', btn_full: "📝 To'liq test", btn_sim: '🎓 Imtihon simulyatsiyasi',
        btn_wrongs_subj: '❌ Xatolarim ({n})', btn_exam_date: '📅 Imtihon sanasi', btn_back_subjects: '⬅️ Fanlarim', btn_test_settings: '⚙️ Test sozlamalari',
        btn_report_pool: '🌍 Ulashilgan test', verified: '✅ Tasdiqlangan', users_count: '👥 {n} kishi ishlagan', from_univ: '🎓 {univ}',
        fc_head: '🃏 <b>Yodlash</b> · {i}/{n}\n📚 {subject}',
        fc_image: '🖼 (Rasmli savol — rasm testda ko\'rinadi)',
        btn_show: "👀 Javobni ko'rsat", btn_know: '✅ Bildim', btn_dont: '❌ Bilmadim', btn_why: '💡 Tushuntirish', btn_stop: "🛑 To'xtatish",
        fc_answer: "✅ <b>To'g'ri javob:</b> <u>{a}</u>",
        fc_done: "🏁 <b>Takrorlash tugadi!</b>\n\n✅ Bildim: <b>{ok}</b>\n❌ Bilmadim: <b>{bad}</b>\n🔥 Ketma-ket: <b>{streak} kun</b>\n{progress}",
        fc_progress_line: '🧠 {name}: <b>{pct}%</b> yodlandi',
        today_empty: "🎉 <b>Bugungi takrorlash tugadi!</b>\n\n🔥 Ketma-ket: <b>{streak} kun</b>\nErtaga yangi savollar keladi. Hozir test bilan mustahkamlashingiz mumkin 👇",
        today_no_subjects: "📚 Sizda hali fan yo'q. <b>📤 Test yuklash</b> orqali o'z testingizni qo'shing.",
        mistakes_empty: "🎉 Xatolaringiz yo'q! Avval yodlang yoki test ishlang.",
        mistakes_title: '❌ <b>Xatolarim</b>: {n} ta savol\n\nQanday ishlaymiz?',
        btn_as_cards: '🃏 Kartochka', btn_as_test: '📝 Test',
        ask_exam_date: '📅 Imtihon sanasini yozing (masalan: <i>15.01.2027</i>).\n\nO\'chirish uchun: <i>0</i>',
        bad_date: '❌ Sanani KK.OO.YYYY ko\'rinishida yozing, masalan: 15.01.2027',
        exam_saved: '✅ Saqlandi: <b>{date}</b> — {days} kun qoldi. Kuniga <b>{perDay} ta</b> yangi savol yodlaysiz.',
        exam_cleared: "✅ Imtihon sanasi o'chirildi.",
        sim_choose: '🎓 <b>Imtihon simulyatsiyasi</b>\n\nHEMIS kabi: vaqt cheklangan, javob darhol ko\'rsatilmaydi, oxirida baho.\n\nNechta savol?',
        btn_sim25: '25 ta · 25 daqiqa', btn_sim50: '50 ta · 50 daqiqa',
        sim_limit: '🔒 Bepul rejimda kuniga 1 ta simulyatsiya. VIP bilan cheksiz.',
        sim_q: "🎓 <b>IMTIHON</b> · {i}/{n}\n⏱ Qoldi: <b>{left}</b>\n\n❓ <b>{q}</b>\n\n{opts}",
        btn_finish: '🏁 Yakunlash',
        sim_result: '🎓 <b>Imtihon natijasi</b> — {subject}\n\n✅ To\'g\'ri: <b>{ok}/{n}</b> ({pct}%)\n📈 Baho: <b>{grade}</b>\n⏱ Vaqt: <b>{time}</b>{timeout}',
        sim_timeout: '\n⏰ Vaqt tugadi — javob berilmaganlar xato hisoblandi.',
        sim_wrongs: "\n\n⚠️ <b>Xatolar:</b>\n",
        grade5: "5 (a'lo)", grade4: '4 (yaxshi)', grade3: '3 (qoniqarli)', grade2: '2 (qoniqarsiz)',
        btn_wrongs_cards: '🃏 Xatolarni yodlash', btn_share: '📤 Natijani ulashish',
        share_text: '{subject} bo\'yicha imtihon simulyatsiyasida {pct}% oldim! Sen ham sinab ko\'r 👇',
        reminder_title: '⏰ <b>Kunlik eslatma</b>\n\nHozir: <b>{cur}</b>\nQaysi vaqtda eslatay?',
        reminder_off: "o'chirilgan", btn_off: "❌ O'chirish", reminder_saved: '✅ Eslatma: <b>{cur}</b>',
        reminder_msg: "🔔 <b>Takrorlash vaqti!</b>\n\n🔥 Ketma-ket: <b>{streak} kun</b> — uzilib qolmasin!\n🧠 Bugun: <b>{n} ta</b> savol kutmoqda.",
        btn_start_review: '🧠 Boshlash',
        lang_title: '🌐 Tilni tanlang:', lang_saved: '✅ Til saqlandi.',
        rating_title: '📊 <b>Reyting</b>', btn_lb_all: "🇺🇿 O'zbekiston", btn_lb_univ: '🎓 Universitetim', btn_lb_grp: '👥 Guruhim',
        lb_univ: '🎓 <b>{univ}</b> — TOP 10\n\n{rows}\n\nSiz: <b>{rank}</b>-o\'rin ({count} tadan)',
        lb_grp: '👥 <b>{group}</b> — reyting\n\n{rows}',
        lb_empty: "Hozircha reytingda hech kim yo'q.", no_group: "Siz hali guruhda emassiz. 👥 Guruhim bo'limida guruh yarating.",
        group_none: "👥 <b>Guruh</b>\n\nGuruh yarating va havolani guruhdoshlaringiz chatiga tashlang. Havoladan kirganlar universitet, yo'nalish va kursni tanlamaydi — hammasi avtomatik to'ldiriladi. Guruh ichida alohida reyting bo'ladi.",
        btn_group_new: '➕ Guruh yaratish', ask_group_name: '✍️ Guruh nomini yozing (masalan: <i>DI-23-05</i>):',
        group_info: '👥 <b>{name}</b>\n🎓 {univ}\n📘 {dir} · {kurs}\n👤 A\'zolar: <b>{n}</b>\n\n🔗 Havolani guruh chatiga tashlang:\n<code>{link}</code>',
        btn_group_rating: '🏆 Guruh reytingi', btn_group_leave: '🚪 Guruhdan chiqish', btn_group_share: '📤 Havolani ulashish',
        group_left: '✅ Guruhdan chiqdingiz.', group_share_text: "Guruhimiz testlarini birga yodlaymiz 👇",
        profile_extra: "\n\n🔥 Ketma-ket: <b>{streak} kun</b> (rekord: {best})\n🧠 Yodlangan savollar: <b>{learned} ta</b>\n👥 Guruh: {group}",
        btn_share_test: '🌍 Universitetim bilan ulashish',
        share_need_univ: '⚠️ Avval profilda universitetingizni tanlang.',
        shared_ok: "✅ <b>{subject}</b> testi {univ} talabalari bilan ulashildi!\n➕ Yangi savollar: <b>{added} ta</b>{dups}",
        shared_dups: "\n♻️ Takror savollar birlashtirildi: {n} ta",
        shared_reward: "\n\n🎁 Siz bu fanga birinchi bo'lib test yukladingiz: <b>+100 ball va 7 kun VIP!</b>",
        shared_already: '✅ Bu test allaqachon ulashilgan.',
        other_title: "🌍 <b>Boshqa universitetlar testlari</b>\n\nFan nomini yozing (masalan: <i>falsafa</i>):",
        other_results: '🔎 Topilgan testlar:', other_none: "😕 Hech narsa topilmadi.",
        q_hidden_admin: "🙈 <b>Savol yashirildi</b> (3 ta shikoyat)\n\n📚 {sk}\n❓ {q}\n✅ {a}",
        btn_unhide: '↩️ Qaytarish',
        wrong_feedback: "❌ <b>Noto'g'ri!</b>\n\n❓ {q}\n\n😕 Siz: <s>{you}</s>\n✅ To'g'ri: <b>{a}</b>",
        btn_next: '▶️ Keyingi savol', btn_why_correct: "💡 Nega bu javob to'g'ri?",
    },
    ru: {
        btn_subjects: '📚 Мои предметы', btn_today: '🧠 Повторение на сегодня', btn_upload: '📤 Загрузить тест', btn_mistakes: '❌ Мои ошибки',
        btn_rating: '📊 Рейтинг', btn_profile: '👤 Профиль', btn_settings: '⚙️ Настройки',
        btn_change_name: '📝 Изменить имя', btn_change_profile: '🎓 Вуз и направление', btn_reminder: '⏰ Время напоминания',
        btn_lang: '🌐 Язык', btn_group: '👥 Моя группа', btn_back: '⬅️ Назад (Предметы)',
        menu: '👤 <b>{name}</b>\n🎓 {univ}\n📘 {dir} · {kurs} · {sem}\n\n🔥 Серия: <b>{streak} дн.</b>\n🧠 На сегодня: <b>{today}</b> вопросов\n\nВыберите раздел 👇',
        settings: '⚙️ <b>Настройки</b>',
        subjects_title: '📚 <b>Мои предметы</b>\n\nВыберите предмет:',
        subjects_empty_univ: '\n\n🌍 От вашего вуза пока нет общих тестов. Загрузите и поделитесь первым: <b>+100 баллов и 7 дней VIP</b> 🎁',
        btn_other_univ: '🌍 Тесты других вузов',
        btn_my_tests: '📂 Мои тесты',
        subject_card: '{icon} <b>{name}</b>\n{meta}\n📝 Вопросов: <b>{total}</b>\n🧠 Выучено: <b>{learned}/{total}</b> ({pct}%)\n[{bar}]\n🔁 На сегодня: <b>{today}</b>',
        exam_line: '\n📅 Экзамен: <b>{date}</b> — осталось {days} дн., <b>{perDay}</b> новых вопросов в день',
        exam_past: '\n📅 Дата экзамена прошла ({date}). Укажите новую.',
        btn_cards: '🃏 Учить карточками', btn_blitz: '⚡ Блиц (25)', btn_full: '📝 Полный тест', btn_sim: '🎓 Симуляция экзамена',
        btn_wrongs_subj: '❌ Мои ошибки ({n})', btn_exam_date: '📅 Дата экзамена', btn_back_subjects: '⬅️ Мои предметы', btn_test_settings: '⚙️ Настройки теста',
        btn_report_pool: '🌍 Общий тест', verified: '✅ Проверено', users_count: '👥 Решали: {n}', from_univ: '🎓 {univ}',
        fc_head: '🃏 <b>Заучивание</b> · {i}/{n}\n📚 {subject}',
        fc_image: '🖼 (Вопрос с картинкой — картинка видна в тесте)',
        btn_show: '👀 Показать ответ', btn_know: '✅ Знаю', btn_dont: '❌ Не знаю', btn_why: '💡 Объяснение', btn_stop: '🛑 Стоп',
        fc_answer: '✅ <b>Правильный ответ:</b> <u>{a}</u>',
        fc_done: '🏁 <b>Повторение завершено!</b>\n\n✅ Знаю: <b>{ok}</b>\n❌ Не знаю: <b>{bad}</b>\n🔥 Серия: <b>{streak} дн.</b>\n{progress}',
        fc_progress_line: '🧠 {name}: выучено <b>{pct}%</b>',
        today_empty: '🎉 <b>На сегодня всё повторено!</b>\n\n🔥 Серия: <b>{streak} дн.</b>\nЗавтра будут новые вопросы. Сейчас можно закрепить тестом 👇',
        today_no_subjects: '📚 У вас пока нет предметов. Добавьте свой тест через <b>📤 Загрузить тест</b>.',
        mistakes_empty: '🎉 Ошибок нет! Сначала поучите или решите тест.',
        mistakes_title: '❌ <b>Мои ошибки</b>: {n} вопросов\n\nКак будем работать?',
        btn_as_cards: '🃏 Карточки', btn_as_test: '📝 Тест',
        ask_exam_date: '📅 Напишите дату экзамена (например: <i>15.01.2027</i>).\n\nЧтобы удалить: <i>0</i>',
        bad_date: '❌ Формат ДД.ММ.ГГГГ, например: 15.01.2027',
        exam_saved: '✅ Сохранено: <b>{date}</b> — осталось {days} дн. По <b>{perDay}</b> новых вопросов в день.',
        exam_cleared: '✅ Дата экзамена удалена.',
        sim_choose: '🎓 <b>Симуляция экзамена</b>\n\nКак в HEMIS: время ограничено, ответы не показываются сразу, в конце оценка.\n\nСколько вопросов?',
        btn_sim25: '25 вопр. · 25 мин', btn_sim50: '50 вопр. · 50 мин',
        sim_limit: '🔒 Бесплатно — 1 симуляция в день. С VIP без ограничений.',
        sim_q: '🎓 <b>ЭКЗАМЕН</b> · {i}/{n}\n⏱ Осталось: <b>{left}</b>\n\n❓ <b>{q}</b>\n\n{opts}',
        btn_finish: '🏁 Завершить',
        sim_result: '🎓 <b>Результат экзамена</b> — {subject}\n\n✅ Верно: <b>{ok}/{n}</b> ({pct}%)\n📈 Оценка: <b>{grade}</b>\n⏱ Время: <b>{time}</b>{timeout}',
        sim_timeout: '\n⏰ Время вышло — неотвеченные засчитаны как ошибки.',
        sim_wrongs: '\n\n⚠️ <b>Ошибки:</b>\n',
        grade5: '5 (отлично)', grade4: '4 (хорошо)', grade3: '3 (удовл.)', grade2: '2 (неудовл.)',
        btn_wrongs_cards: '🃏 Учить ошибки', btn_share: '📤 Поделиться',
        share_text: 'Набрал {pct}% на симуляции экзамена по предмету «{subject}»! Попробуй и ты 👇',
        reminder_title: '⏰ <b>Ежедневное напоминание</b>\n\nСейчас: <b>{cur}</b>\nВо сколько напоминать?',
        reminder_off: 'выключено', btn_off: '❌ Выключить', reminder_saved: '✅ Напоминание: <b>{cur}</b>',
        reminder_msg: '🔔 <b>Время повторения!</b>\n\n🔥 Серия: <b>{streak} дн.</b> — не прерывайте!\n🧠 Сегодня ждут: <b>{n}</b> вопросов.',
        btn_start_review: '🧠 Начать',
        lang_title: '🌐 Выберите язык:', lang_saved: '✅ Язык сохранён.',
        rating_title: '📊 <b>Рейтинг</b>', btn_lb_all: '🇺🇿 Узбекистан', btn_lb_univ: '🎓 Мой вуз', btn_lb_grp: '👥 Моя группа',
        lb_univ: '🎓 <b>{univ}</b> — ТОП 10\n\n{rows}\n\nВы: <b>{rank}</b>-е место (из {count})',
        lb_grp: '👥 <b>{group}</b> — рейтинг\n\n{rows}',
        lb_empty: 'Пока в рейтинге никого нет.', no_group: 'Вы ещё не в группе. Создайте её в разделе 👥 Моя группа.',
        group_none: '👥 <b>Группа</b>\n\nСоздайте группу и отправьте ссылку в чат одногруппников. Пришедшие по ссылке не выбирают вуз, направление и курс — всё заполняется автоматически. Внутри группы свой рейтинг.',
        btn_group_new: '➕ Создать группу', ask_group_name: '✍️ Напишите название группы (например: <i>DI-23-05</i>):',
        group_info: '👥 <b>{name}</b>\n🎓 {univ}\n📘 {dir} · {kurs}\n👤 Участников: <b>{n}</b>\n\n🔗 Отправьте ссылку в чат группы:\n<code>{link}</code>',
        btn_group_rating: '🏆 Рейтинг группы', btn_group_leave: '🚪 Выйти из группы', btn_group_share: '📤 Поделиться ссылкой',
        group_left: '✅ Вы вышли из группы.', group_share_text: 'Учим тесты нашей группы вместе 👇',
        profile_extra: '\n\n🔥 Серия: <b>{streak} дн.</b> (рекорд: {best})\n🧠 Выучено вопросов: <b>{learned}</b>\n👥 Группа: {group}',
        btn_share_test: '🌍 Поделиться с моим вузом',
        share_need_univ: '⚠️ Сначала выберите вуз в профиле.',
        shared_ok: '✅ Тест <b>{subject}</b> теперь доступен студентам {univ}!\n➕ Новых вопросов: <b>{added}</b>{dups}',
        shared_dups: '\n♻️ Объединено повторов: {n}',
        shared_reward: '\n\n🎁 Вы первым загрузили тест по этому предмету: <b>+100 баллов и 7 дней VIP!</b>',
        shared_already: '✅ Этот тест уже опубликован.',
        other_title: '🌍 <b>Тесты других вузов</b>\n\nНапишите название предмета (например: <i>falsafa</i>):',
        other_results: '🔎 Найденные тесты:', other_none: '😕 Ничего не найдено.',
        wrong_feedback: '❌ <b>Неверно!</b>\n\n❓ {q}\n\n😕 Вы: <s>{you}</s>\n✅ Верно: <b>{a}</b>',
        btn_next: '▶️ Следующий вопрос', btn_why_correct: '💡 Почему этот ответ верный?',
    },
});

const qidOf = (q) => crypto.createHash('sha1').update(U.norm(q)).digest('hex').slice(0, 12);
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
        DATA_DIR, getDb, saveDb, getConfig, esc, ADMIN_ID, isAdmin, isVip, getSubjects, getUploadStore, readJSON, writeJSON,
        onboarding, getLeaderboard, runQuiz, startBuiltinTest, getHandleExplanation, extraMenuRows = () => [], giveVipDays,
    } = deps;
    const L = (u) => u?.lang || 'uz';
    const T = (u, k, v) => i18n.t(L(u), k, v);
    const userOf = (id) => getDb().users[id];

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
        const id = q._id || qidOf(q.q);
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
        c.due = now + INTERVALS[c.box] * DAY - (c.box === 1 ? 0 : 3600 * 1000); // bir soat oldinroq — kun boshida chiqsin
        touchStreak(st);
        saveState(uid, st);
    }

    // ─── Savol manbalari ───────────────────────────────────────
    const poolsPath = path.join(DATA_DIR, 'shared_pools.json');
    const hiddenPath = path.join(DATA_DIR, 'hidden_questions.json');
    const getPools = () => readJSON(poolsPath, {});
    const savePools = (p) => writeJSON(poolsPath, p);
    const getHidden = () => readJSON(hiddenPath, {});
    const saveHidden = (h) => writeJSON(hiddenPath, h);

    const engineQ = (q, key) => ({ q: q.q, options: q.options, a: q.a, image: q.image, hint: q.hint || '', _id: q._id || qidOf(q.q), _sk: key, _ut: q._ut });

    function poolQuestions(pool, hidden = getHidden()) {
        const store = getUploadStore();
        const seen = new Set();
        const out = [];
        for (const tid of pool.testIds || []) {
            const t = store?.get(tid);
            if (!t || t.status !== 'ready') continue;
            for (const q of t.questions) {
                if (q.correct === null || q.correct === undefined) continue;
                const id = qidOf(q.q);
                if (seen.has(id) || hidden[id]?.hidden) continue;
                seen.add(id);
                out.push({ q: q.q, options: q.options, a: q.options[q.correct], hint: q.hint || '', _id: id });
            }
        }
        return out;
    }

    // key: builtin fan kaliti | sh_<poolId> | ut_<testId>
    function getSource(key, uid) {
        const hidden = getHidden();
        if (key.startsWith('sh_')) {
            const p = getPools()[key.slice(3)];
            if (!p) return null;
            return { key, kind: 'shared', name: p.subject, icon: '🌍', pool: p, questions: poolQuestions(p, hidden).map((q) => engineQ(q, key)) };
        }
        if (key.startsWith('ut_')) {
            const t = getUploadStore()?.get(key.slice(3));
            if (!t || (uid && t.ownerId !== String(uid) && !isAdmin(Number(uid)))) return null;
            const qs = t.questions.map((q, i) => ({ q: q.aiGuess ? `🤖 ${q.q}` : q.q, options: q.options, a: q.options[q.correct], hint: q.hint || '', _ut: i, _id: qidOf(q.q), ok: q.correct !== null }))
                .filter((q) => q.ok).map((q) => engineQ(q, key));
            return { key, kind: 'personal', name: t.subject || 'Test', icon: '📂', test: t, questions: qs };
        }
        const s = getSubjects()[key];
        if (!s?.questions?.length) return null;
        const meta = builtinCatalog().find((x) => x.key === key);
        return {
            key, kind: 'builtin', name: meta?.name || s.name || key, icon: meta?.icon || '📘',
            questions: s.questions.filter((q) => q?.q && !hidden[qidOf(q.q)]?.hidden).map((q) => engineQ(q, key)),
        };
    }

    // Hamma uchun ochiq tayyor fanlar (bot_config.json → globalSubjects)
    function builtinCatalog() {
        const cfg = getConfig();
        return (cfg.globalSubjects || []).filter((x) => getSubjects()[x.key]?.questions?.length);
    }
    function userSourceKeys(uid) {
        const u = userOf(uid) || {};
        const keys = builtinCatalog().map((x) => x.key);
        // Admin yo'nalishga qo'shgan qo'shimcha fanlar (eski tizim)
        const cfg = getConfig();
        const dirSubs = Object.entries(cfg.subjectsByDirection || {}).find(([d]) => U.norm(d) === U.norm(u.yonalish))?.[1];
        const semList = dirSubs ? (Array.isArray(dirSubs) ? dirSubs : dirSubs[u.semester] || []) : [];
        for (const x of semList) if (getSubjects()[x.key]?.questions?.length && !keys.includes(x.key)) keys.push(x.key);
        const univId = onboarding.univIdOf(u);
        const pools = Object.values(getPools()).filter((p) => p.univId && p.univId === univId).sort((a, b) => (b.users?.length || 0) - (a.users?.length || 0));
        for (const p of pools) keys.push(`sh_${p.id}`);
        const st = state(uid);
        for (const k of st.extraKeys || []) if (!keys.includes(k)) keys.push(k);
        const store = getUploadStore();
        // Shaxsiy testlar (ulashilgani umumiy ro'yxatda turadi — takrorlanmasin)
        for (const t of store ? store.listByOwner(uid) : []) if (!(t.sharedPool && keys.includes(`sh_${t.sharedPool}`))) keys.push(`ut_${t.id}`);
        return keys;
    }

    // ─── Statistika ────────────────────────────────────────────
    function newPerDay(st, src) {
        const date = st.exams[src.key];
        const unseen = src.questions.filter((q) => !st.cards[src.key]?.[q._id]).length;
        if (date) {
            const days = daysLeft(date);
            if (days > 0) return Math.max(5, Math.min(100, Math.ceil(unseen / days)));
        }
        return Math.min(DEFAULT_NEW_PER_DAY, unseen);
    }
    function daysLeft(date) {
        const [d, m, y] = date.split('.').map(Number);
        const exam = Date.UTC(y, m - 1, d);
        const today = Date.parse(`${tashkentDate()}T00:00:00Z`);
        return Math.round((exam - today) / DAY);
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
        const total = src.questions.length;
        return { total, learned, due, fresh, today: due + fresh, wrongs, pct: total ? Math.round((learned / total) * 100) : 0 };
    }
    function todayCount(uid) {
        return userSourceKeys(uid).reduce((n, k) => { const s = getSource(k, uid); return s ? n + subjectStats(uid, s).today : n; }, 0);
    }
    function learnedTotal(uid) {
        const st = state(uid);
        return Object.values(st.cards).reduce((n, cards) => n + Object.values(cards).filter((c) => c.box >= LEARNED_BOX).length, 0);
    }

    // Takrorlash navbati: avval muddati kelganlar, keyin kunlik yangi savollar (asl tartibda)
    function buildQueue(uid, keys, { onlyWrongs = false, max = 100 } = {}) {
        const st = state(uid);
        const now = Date.now();
        const due = [], fresh = [];
        for (const key of keys) {
            const src = getSource(key, uid);
            if (!src) continue;
            const cards = st.cards[key] || {};
            if (onlyWrongs) {
                for (const q of src.questions) { const c = cards[q._id]; if (c && c.wrong > 0 && c.box <= 2) due.push(q); }
                continue;
            }
            const stats = subjectStats(uid, src);
            for (const q of src.questions) { const c = cards[q._id]; if (c && c.due <= now) due.push(q); }
            fresh.push(...src.questions.filter((q) => !cards[q._id]).slice(0, stats.fresh));
        }
        return [...shuffle(due), ...fresh].slice(0, max);
    }

    // ─── Asosiy menyu ──────────────────────────────────────────
    function mainKeyboard(ctx, u) {
        const b = (k) => T(u, k);
        const rows = [
            ...extraMenuRows(ctx),
            [b('btn_subjects'), b('btn_today')],
            [b('btn_upload'), b('btn_mistakes')],
            [b('btn_rating'), b('btn_profile')],
            [b('btn_settings')],
        ];
        return Markup.keyboard(rows).resize();
    }
    async function showMainMenu(ctx) {
        const u = userOf(ctx.from.id);
        if (!u?.isRegistered) return ctx.reply('⚠️ /start');
        const text = T(u, 'menu', {
            name: esc(u.name || ctx.from.first_name || ''), univ: esc(u.univ || '—'), dir: esc(u.yonalish || '—'),
            kurs: esc(u.kurs ? onboarding.kursLabel(u) : '—'), sem: esc(u.semester || ''), streak: streakOf(ctx.from.id), today: todayCount(ctx.from.id),
        });
        return ctx.replyWithHTML(text, mainKeyboard(ctx, u));
    }

    // ─── 📚 Fanlarim ───────────────────────────────────────────
    async function showSubjects(ctx, isEdit = false) {
        const uid = ctx.from.id;
        const u = userOf(uid) || {};
        const keys = userSourceKeys(uid);
        const rows = [];
        let hasShared = false;
        for (const k of keys) {
            const src = getSource(k, uid);
            if (!src || !src.questions.length) continue;
            if (src.kind === 'shared') hasShared = true;
            const s = subjectStats(uid, src);
            rows.push([Markup.button.callback(`${src.icon} ${src.name} · ${s.pct}%`.slice(0, 60), `st:s:${k}`)]);
        }
        rows.push([Markup.button.callback(T(u, 'btn_other_univ'), 'st:other')]);
        let text = T(u, 'subjects_title');
        if (!hasShared) text += T(u, 'subjects_empty_univ');
        const m = Markup.inlineKeyboard(rows);
        if (isEdit) return ctx.editMessageText(text, { parse_mode: 'HTML', ...m }).catch(() => ctx.replyWithHTML(text, m));
        return ctx.replyWithHTML(text, m);
    }

    function subjectCard(uid, src) {
        const u = userOf(uid) || {};
        const s = subjectStats(uid, src);
        const meta = [];
        if (src.kind === 'shared') {
            meta.push(T(u, 'from_univ', { univ: esc(src.pool.univName || '') }));
            meta.push(T(u, 'users_count', { n: src.pool.users?.length || 0 }));
            if (src.pool.verified) meta.push(T(u, 'verified'));
        }
        let text = T(u, 'subject_card', { icon: src.icon, name: esc(src.name), meta: meta.join(' · '), total: s.total, learned: s.learned, pct: s.pct, bar: bar(s.pct), today: s.today });
        const date = state(uid).exams[src.key];
        if (date) {
            const days = daysLeft(date);
            text += days > 0 ? T(u, 'exam_line', { date, days, perDay: newPerDay(state(uid), src) }) : T(u, 'exam_past', { date });
        }
        const k = src.key;
        const rows = [
            [Markup.button.callback(`${T(u, 'btn_cards')} (${s.today})`, `st:c:${k}`)],
            [Markup.button.callback(T(u, 'btn_blitz'), `st:b:${k}`), Markup.button.callback(T(u, 'btn_full'), `st:f:${k}`)],
            [Markup.button.callback(T(u, 'btn_sim'), `st:e:${k}`)],
            [Markup.button.callback(T(u, 'btn_wrongs_subj', { n: s.wrongs }), `st:w:${k}`), Markup.button.callback(T(u, 'btn_exam_date'), `st:d:${k}`)],
        ];
        if (src.kind === 'personal') rows.push([Markup.button.callback(T(u, 'btn_test_settings'), `ut:open:${src.test.id}`)]);
        rows.push([Markup.button.callback(T(u, 'btn_back_subjects'), 'st:list')]);
        return { text, markup: Markup.inlineKeyboard(rows) };
    }
    async function showSubject(ctx, key, isEdit = true) {
        const src = getSource(key, ctx.from.id);
        if (!src) return ctx.reply('⚠️ Fan topilmadi.');
        const { text, markup } = subjectCard(ctx.from.id, src);
        if (isEdit) return ctx.editMessageText(text, { parse_mode: 'HTML', ...markup }).catch(() => ctx.replyWithHTML(text, markup));
        return ctx.replyWithHTML(text, markup);
    }

    // ─── 🃏 Kartochka ──────────────────────────────────────────
    async function startCards(ctx, queue, title) {
        const u = userOf(ctx.from.id);
        if (!queue.length) {
            return ctx.replyWithHTML(T(u, 'today_empty', { streak: streakOf(ctx.from.id) }), Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_subjects'), 'st:list')]]));
        }
        ctx.session.fc = { queue: queue.map((q) => ({ k: q._sk, id: q._id })), i: 0, ok: 0, bad: 0, retried: [], title, keys: [...new Set(queue.map((q) => q._sk))] };
        return sendCard(ctx, false, true);
    }
    function findQ(uid, k, id) {
        const src = getSource(k, uid);
        return src?.questions.find((q) => q._id === id) || null;
    }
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
        if (!showAnswer) {
            rows = [[Markup.button.callback(T(u, 'btn_show'), 'fc:show')], [Markup.button.callback(T(u, 'btn_stop'), 'fc:stop')]];
        } else {
            text += `\n\n${T(u, 'fc_answer', { a: esc(q.a) })}`;
            rows = [
                [Markup.button.callback(T(u, 'btn_know'), 'fc:y'), Markup.button.callback(T(u, 'btn_dont'), 'fc:n')],
                [Markup.button.callback(T(u, 'btn_why'), 'fc:x'), Markup.button.callback(T(u, 'btn_stop'), 'fc:stop')],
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
        const text = T(u, 'fc_done', { ok: fc.ok, bad: fc.bad, streak: streakOf(uid), progress: lines.join('\n') });
        const rows = [[Markup.button.callback(T(u, 'btn_subjects'), 'st:list')]];
        if (fc.keys[0]) rows.unshift([Markup.button.callback(T(u, 'btn_blitz'), `st:b:${fc.keys[0]}`)]);
        return ctx.editMessageText(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) }).catch(() => ctx.replyWithHTML(text, Markup.inlineKeyboard(rows)));
    }

    bot.action(/^fc:(\w+)$/, async (ctx) => {
        const act = ctx.match[1];
        const fc = ctx.session.fc;
        if (!fc) { await ctx.answerCbQuery('⚠️').catch(() => {}); return showMainMenu(ctx); }
        const item = fc.queue[fc.i];
        if (act === 'stop') { await ctx.answerCbQuery().catch(() => {}); return finishCards(ctx); }
        if (act === 'show') { await ctx.answerCbQuery().catch(() => {}); return sendCard(ctx, true); }
        if (act === 'x') {
            const q = item && findQ(ctx.from.id, item.k, item.id);
            if (!q) return ctx.answerCbQuery();
            const s = ctx.session;
            const keep = { activeList: s.activeList, index: s.index, isTurbo: s.isTurbo, currentSubject: s.currentSubject, personalTestId: s.personalTestId };
            Object.assign(s, { activeList: [q], index: 0, isTurbo: true, currentSubject: item.k, personalTestId: item.k.startsWith('ut_') ? item.k.slice(3) : null });
            try { await getHandleExplanation()(ctx); } finally { Object.assign(s, keep); }
            return;
        }
        if (act === 'y' || act === 'n') {
            const q = item && findQ(ctx.from.id, item.k, item.id);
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
    const exams = new Map(); // uid → holat (xotirada)
    const fmtTime = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
    const tgFor = (u) => (u?.lang === 'uzc' ? i18n.wrapTelegram(bot.telegram) : bot.telegram);

    function simAllowed(uid) {
        if (isAdmin(uid) || isVip(uid)) return true;
        const st = state(uid);
        return st.simDate !== tashkentDate();
    }
    async function startSim(ctx, key, n) {
        const uid = ctx.from.id;
        const u = userOf(uid);
        const src = getSource(key, uid);
        if (!src?.questions.length) return ctx.reply('⚠️');
        if (!simAllowed(uid)) {
            return ctx.replyWithHTML(T(u, 'sim_limit'), Markup.inlineKeyboard([[Markup.button.callback('💎 VIP ✨', 'buy_vip')]]));
        }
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
        const m = Markup.inlineKeyboard([
            q.options.map((_, i) => Markup.button.callback(LABELS[i], `ex:a:${ex.i}:${i}`)),
            [Markup.button.callback(T(u, 'btn_finish'), 'ex:stop')],
        ]);
        if (isNew) { const msg = await ctx.replyWithHTML(text, m); ex.msgId = msg?.message_id; return msg; }
        return ctx.editMessageText(text, { parse_mode: 'HTML', ...m }).catch(() => ctx.replyWithHTML(text, m));
    }
    async function finishSim(uid, ctx, timeout = false) {
        const ex = exams.get(uid);
        if (!ex) return;
        exams.delete(uid);
        if (ex.timer) clearTimeout(ex.timer);
        const u = userOf(uid);
        // Javobsiz qolganlar xato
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
        rows.push([Markup.button.callback(T(u, 'btn_back_subjects'), `st:s:${ex.key}`)]);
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
        const qi = parseInt(ctx.match[2], 10);
        if (qi !== ex.i) return ctx.answerCbQuery().catch(() => {});
        await ctx.answerCbQuery().catch(() => {});
        if (Date.now() >= ex.endAt) return finishSim(uid, ctx, true);
        const q = ex.list[ex.i];
        const chosen = q.options[parseInt(ctx.match[3], 10)];
        const ok = chosen === q.a;
        if (ok) ex.ok++; else ex.wrongs.push({ q, you: chosen });
        record(uid, ex.key, q, ok);
        ex.i++;
        return sendSimQ(ctx, uid);
    });

    // ─── Umumiy (ulashilgan) testlar ───────────────────────────
    const poolIdOf = (univId, subject) => crypto.createHash('sha1').update(`${univId}|${U.norm(subject)}`).digest('hex').slice(0, 10);
    function shareTest(ctx, testId) {
        const uid = ctx.from.id;
        const db = getDb();
        const u = db.users[uid];
        const store = getUploadStore();
        const t = store.get(testId);
        if (!t || t.ownerId !== String(uid) || t.status !== 'ready') return { error: '⚠️' };
        const univId = onboarding.univIdOf(u);
        if (!univId) return { error: T(u, 'share_need_univ') };
        if (t.sharedPool) return { error: T(u, 'shared_already') };
        const pools = getPools();
        const pid = poolIdOf(univId, t.subject);
        const pool = pools[pid] ||= { id: pid, univId, univName: u.univ, subject: t.subject, testIds: [], users: [], verified: false, createdAt: Date.now(), by: String(uid) };
        const before = poolQuestions(pool);
        const beforeIds = new Set(before.map((q) => q._id));
        pool.testIds.push(t.id);
        const after = poolQuestions(pool);
        const answered = t.questions.filter((q) => q.correct !== null).length;
        const added = after.length - before.length;
        savePools(pools);
        t.sharedPool = pid;
        store.save(t);
        let reward = false;
        if (!beforeIds.size && added >= 20 && !u.firstShareRewarded) {
            u.firstShareRewarded = true;
            u.score = (u.score || 0) + 100;
            saveDb(db);
            giveVipDays(uid, 7);
            reward = true;
        }
        // Admin: tekshirish uchun
        bot.telegram.sendMessage(ADMIN_ID, `🌍 <b>Yangi umumiy test</b>\n\n📚 ${esc(t.subject)}\n🎓 ${esc(u.univ)}\n➕ ${added} ta yangi savol (${t.questions.length} tadan)\n👤 ${esc(u.name || '')} (<code>${uid}</code>)`, {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([[Markup.button.callback('✅ Tasdiqlash', `st:pv:${pid}`), Markup.button.callback("🗑 Testni olib tashlash", `st:pr:${pid}:${t.id}`)]]),
        }).catch(() => {});
        const dups = answered - added;
        return { text: T(u, 'shared_ok', { subject: esc(t.subject), univ: esc(u.univ), added, dups: dups > 0 ? T(u, 'shared_dups', { n: dups }) : '' }) + (reward ? T(u, 'shared_reward') : ''), pid };
    }

    function notePoolUser(key, uid) {
        if (!key?.startsWith('sh_')) return;
        const pools = getPools();
        const p = pools[key.slice(3)];
        if (!p) return;
        p.users ||= [];
        if (!p.users.includes(String(uid))) { p.users.push(String(uid)); savePools(pools); }
    }

    // Shikoyat: 3 xil foydalanuvchi → savol yashiriladi
    function reportQuestion(uid, key, q) {
        if (!q?.q) return false;
        const id = q._id || qidOf(q.q);
        const h = getHidden();
        const e = h[id] ||= { reports: [], hidden: false, q: q.q, a: q.a, sk: key || '' };
        if (!e.reports.includes(String(uid))) e.reports.push(String(uid));
        let justHidden = false;
        if (!e.hidden && !e.restored && e.reports.length >= 3) { e.hidden = true; justHidden = true; }
        saveHidden(h);
        if (justHidden) {
            bot.telegram.sendMessage(ADMIN_ID, i18n.t('uz', 'q_hidden_admin', { sk: esc(e.sk), q: esc(e.q), a: esc(e.a) }), {
                parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback(i18n.t('uz', 'btn_unhide'), `st:uh:${id}`)]]),
            }).catch(() => {});
        }
        return justHidden;
    }

    // ─── Reyting ───────────────────────────────────────────────
    function topRows(users, uid) {
        const medals = ['🥇', '🥈', '🥉'];
        return users.slice(0, 10).map((x, i) => `${medals[i] || `${i + 1}.`} <b>${esc(x.name || '—')}</b>${String(x.id) === String(uid) ? ' ⬅️' : ''} — ${parseFloat(x.score || 0).toFixed(1)}`).join('\n');
    }
    function ratingKeyboard(u) {
        return Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_lb_all'), 'st:lb:all'), Markup.button.callback(T(u, 'btn_lb_univ'), 'st:lb:univ'), Markup.button.callback(T(u, 'btn_lb_grp'), 'st:lb:grp')]]);
    }
    function ratingText(uid, scope) {
        const db = getDb();
        const u = db.users[uid] || {};
        if (scope === 'all') return getLeaderboard(uid);
        const all = Object.values(db.users || {}).filter((x) => x?.isRegistered && x.name);
        if (scope === 'univ') {
            const id = onboarding.univIdOf(u);
            const list = all.filter((x) => onboarding.univIdOf(x) === id).sort((a, b) => (b.score || 0) - (a.score || 0));
            if (!list.length) return T(u, 'lb_empty');
            const rank = list.findIndex((x) => String(x.id) === String(uid)) + 1;
            return T(u, 'lb_univ', { univ: esc(u.univ || ''), rows: topRows(list, uid), rank: rank || '—', count: list.length });
        }
        const g = onboarding.getGroups()[u.groupCode];
        if (!g) return T(u, 'no_group');
        const list = g.members.map((m) => db.users[m]).filter(Boolean).sort((a, b) => (b.score || 0) - (a.score || 0));
        return T(u, 'lb_grp', { group: esc(g.name), rows: topRows(list, uid) || T(u, 'lb_empty') });
    }

    // ─── Guruh ─────────────────────────────────────────────────
    function groupScreen(ctx) {
        const u = userOf(ctx.from.id) || {};
        const g = onboarding.getGroups()[u.groupCode];
        if (!g) return { text: T(u, 'group_none'), markup: Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_group_new'), 'st:gnew')]]) };
        const botName = bot.botInfo?.username || '';
        const link = `https://t.me/${botName}?start=grp_${g.code}`;
        const kursLbl = g.kurs ? onboarding.kursLabel({ ...u, kurs: g.kurs }) : '—';
        const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(i18n.t(L(u), 'group_share_text'))}`;
        return {
            text: T(u, 'group_info', { name: esc(g.name), univ: esc(g.univ || '—'), dir: esc(g.yonalish || '—'), kurs: esc(kursLbl), n: g.members.length, link }),
            markup: Markup.inlineKeyboard([
                [Markup.button.url(T(u, 'btn_group_share'), share)],
                [Markup.button.callback(T(u, 'btn_group_rating'), 'st:lb:grp'), Markup.button.callback(T(u, 'btn_group_leave'), 'st:gleave')],
            ]),
        };
    }

    // ─── Sozlamalar ────────────────────────────────────────────
    const remPath = path.join(DATA_DIR, 'reminders.json');
    function setReminder(uid, time) {
        const r = readJSON(remPath, {});
        if (time) r[String(uid)] = time; else delete r[String(uid)];
        writeJSON(remPath, r);
    }
    const reminderOf = (uid) => readJSON(remPath, {})[String(uid)] || null;
    function settingsKeyboard(u) {
        const b = (k) => T(u, k);
        return Markup.keyboard([[b('btn_change_name'), b('btn_change_profile')], [b('btn_reminder'), b('btn_lang')], [b('btn_group')], [b('btn_back')]]).resize();
    }
    function reminderMarkup(u) {
        const rows = [];
        for (let i = 0; i < REMINDER_TIMES.length; i += 4) rows.push(REMINDER_TIMES.slice(i, i + 4).map((tm) => Markup.button.callback(tm, `st:rem:${tm.replace(':', '')}`)));
        rows.push([Markup.button.callback(T(u, 'btn_off'), 'st:rem:off')]);
        return Markup.inlineKeyboard(rows);
    }

    // Kunlik eslatma (Toshkent vaqti)
    cron.schedule('* * * * *', async () => {
        const now = new Date(Date.now() + 5 * 3600 * 1000);
        const hm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
        const due = Object.entries(readJSON(remPath, {})).filter(([, tm]) => tm === hm).map(([id]) => id);
        if (!due.length) return;
        const today = tashkentDate();
        for (const id of due) {
            try {
                const u = userOf(id);
                if (!u?.isRegistered) continue;
                if (state(id).streak.last === today) continue; // bugun allaqachon o'qigan
                const n = todayCount(id);
                if (!n) continue;
                await tgFor(u).sendMessage(id, T(u, 'reminder_msg', { streak: streakOf(id), n }), {
                    parse_mode: 'HTML', ...Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_start_review'), 'st:today')]]),
                });
            } catch (e) {
                if (/blocked|deactivated|chat not found/i.test(e.message)) setReminder(id, null);
            }
            await new Promise((r) => setTimeout(r, 50));
        }
    }, { timezone: 'UTC' });

    // ─── Menyu tugmalari ───────────────────────────────────────
    const hears = (key, fn) => bot.hears(i18n.t('uz', key), fn);
    hears('btn_subjects', (ctx) => showSubjects(ctx));
    hears('btn_today', (ctx) => {
        const keys = userSourceKeys(ctx.from.id);
        if (!keys.length) return ctx.replyWithHTML(T(userOf(ctx.from.id), 'today_no_subjects'));
        return startCards(ctx, buildQueue(ctx.from.id, keys), 'today');
    });
    hears('btn_mistakes', (ctx) => {
        const u = userOf(ctx.from.id);
        const q = buildQueue(ctx.from.id, userSourceKeys(ctx.from.id), { onlyWrongs: true });
        if (!q.length) return ctx.reply(T(u, 'mistakes_empty'));
        return ctx.replyWithHTML(T(u, 'mistakes_title', { n: q.length }), Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_as_cards'), 'st:mw:c'), Markup.button.callback(T(u, 'btn_as_test'), 'st:mw:t')]]));
    });
    hears('btn_rating', (ctx) => ctx.replyWithHTML(ratingText(ctx.from.id, 'univ'), ratingKeyboard(userOf(ctx.from.id))));
    hears('btn_settings', (ctx) => ctx.replyWithHTML(T(userOf(ctx.from.id), 'settings'), settingsKeyboard(userOf(ctx.from.id))));
    hears('btn_change_profile', (ctx) => onboarding.restartProfile(ctx));
    hears('btn_reminder', (ctx) => {
        const u = userOf(ctx.from.id);
        return ctx.replyWithHTML(T(u, 'reminder_title', { cur: reminderOf(ctx.from.id) || T(u, 'reminder_off') }), reminderMarkup(u));
    });
    hears('btn_lang', (ctx) => ctx.replyWithHTML(T(userOf(ctx.from.id), 'lang_title'), Markup.inlineKeyboard(i18n.LANGS.map((l) => [Markup.button.callback(i18n.LANG_LABELS[l], `st:lang:${l}`)]))));
    hears('btn_group', (ctx) => { const g = groupScreen(ctx); return ctx.replyWithHTML(g.text, g.markup); });

    // ─── Inline: st:<amal>:<arg> ───────────────────────────────
    bot.action(/^st:(\w+)(?::(.+))?$/, async (ctx) => {
        const [, act, arg] = ctx.match;
        const uid = ctx.from.id;
        const u = userOf(uid);
        const ack = (t, alert) => ctx.answerCbQuery(t, alert ? { show_alert: true } : undefined).catch(() => {});
        if (['pv', 'pr', 'uh'].includes(act)) return adminAction(ctx, act, arg);
        if (!u?.isRegistered) { await ack('/start'); return; }
        switch (act) {
            case 'list': await ack(); return showSubjects(ctx, true);
            case 's': await ack(); return showSubject(ctx, arg);
            case 'c': {
                await ack();
                notePoolUser(arg, uid);
                return startCards(ctx, buildQueue(uid, [arg]), arg);
            }
            case 'b':
            case 'f': {
                await ack();
                const src = getSource(arg, uid);
                if (!src?.questions.length) return ctx.reply('⚠️');
                notePoolUser(arg, uid);
                const mode = act === 'b' ? 'blitz' : 'full';
                if (src.kind === 'builtin') return startBuiltinTest(ctx, arg, mode);
                let list = shuffle(src.questions);
                if (mode === 'blitz') list = list.slice(0, 25);
                return runQuiz(ctx, arg, list);
            }
            case 'e':
                await ack();
                return ctx.replyWithHTML(T(u, 'sim_choose'), Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_sim25'), `st:e25:${arg}`)], [Markup.button.callback(T(u, 'btn_sim50'), `st:e50:${arg}`)]]));
            case 'e25':
            case 'e50':
                await ack();
                notePoolUser(arg, uid);
                return startSim(ctx, arg, act === 'e25' ? 25 : 50);
            case 'w': {
                await ack();
                const q = buildQueue(uid, [arg], { onlyWrongs: true });
                if (!q.length) return ctx.reply(T(u, 'mistakes_empty'));
                return startCards(ctx, q, 'wrongs');
            }
            case 'mw': {
                await ack();
                const q = buildQueue(uid, userSourceKeys(uid), { onlyWrongs: true });
                if (!q.length) return ctx.reply(T(u, 'mistakes_empty'));
                if (arg === 't') return runQuiz(ctx, 'xatolar', shuffle(q).slice(0, 50));
                return startCards(ctx, q, 'wrongs');
            }
            case 'today': {
                await ack();
                return startCards(ctx, buildQueue(uid, userSourceKeys(uid)), 'today');
            }
            case 'd':
                await ack();
                ctx.session.waitExamDate = arg;
                return ctx.replyWithHTML(T(u, 'ask_exam_date'));
            case 'rem': {
                const tm = arg === 'off' ? null : `${arg.slice(0, 2)}:${arg.slice(2)}`;
                if (tm && !REMINDER_TIMES.includes(tm)) return ack();
                setReminder(uid, tm);
                await ack('✅');
                return ctx.editMessageText(T(u, 'reminder_saved', { cur: tm || T(u, 'reminder_off') }), { parse_mode: 'HTML' }).catch(() => {});
            }
            case 'lang': {
                if (!i18n.LANGS.includes(arg)) return ack();
                const db = getDb(); db.users[uid].lang = arg; saveDb(db);
                await ack('✅');
                await ctx.deleteMessage().catch(() => {});
                return showMainMenu(ctx);
            }
            case 'lb': await ack(); return ctx.editMessageText(ratingText(uid, arg), { parse_mode: 'HTML', ...ratingKeyboard(u) }).catch(() => {});
            case 'grp': { await ack(); const g = groupScreen(ctx); return ctx.replyWithHTML(g.text, g.markup); }
            case 'gnew': await ack(); ctx.session.waitGroupName = true; return ctx.replyWithHTML(T(u, 'ask_group_name'));
            case 'gleave': {
                const db = getDb(); onboarding.leaveGroup(db.users[uid]); saveDb(db);
                await ack('✅');
                return ctx.editMessageText(T(u, 'group_left')).catch(() => {});
            }
            case 'share': {
                const r = shareTest(ctx, arg);
                if (r.error) return ack(r.error.replace(/<[^>]+>/g, ''), true);
                await ack('✅');
                return ctx.replyWithHTML(r.text, Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_subjects'), 'st:list')]]));
            }
            case 'other': await ack(); ctx.session.waitOtherSearch = true; return ctx.replyWithHTML(T(u, 'other_title'));
            case 'add': {
                const st = state(uid); st.extraKeys = [...new Set([...(st.extraKeys || []), arg])]; saveState(uid, st);
                await ack('✅');
                return showSubject(ctx, arg, false);
            }
            default: return ack();
        }
    });

    async function adminAction(ctx, act, arg) {
        if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q");
        if (act === 'pv') {
            const pools = getPools(); if (pools[arg]) { pools[arg].verified = true; savePools(pools); }
            await ctx.answerCbQuery('✅ Tasdiqlandi');
            return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        }
        if (act === 'pr') {
            const [pid, tid] = arg.split(':');
            const pools = getPools();
            if (pools[pid]) { pools[pid].testIds = pools[pid].testIds.filter((x) => x !== tid); if (!pools[pid].testIds.length) delete pools[pid]; savePools(pools); }
            const store = getUploadStore(); const t = store.get(tid); if (t) { delete t.sharedPool; store.save(t); }
            await ctx.answerCbQuery('🗑 Olib tashlandi');
            return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        }
        if (act === 'uh') {
            const h = getHidden(); if (h[arg]) { h[arg].hidden = false; h[arg].restored = true; saveHidden(h); }
            await ctx.answerCbQuery('↩️ Qaytarildi');
            return ctx.editMessageReplyMarkup({ inline_keyboard: [] }).catch(() => {});
        }
    }

    // ─── Matn kiritish: imtihon sanasi, guruh nomi, qidiruv ────
    bot.on('text', async (ctx, next) => {
        const s = ctx.session || {};
        const text = (ctx.message.text || '').trim();
        if (!s.waitExamDate && !s.waitGroupName && !s.waitOtherSearch) return next();
        if (text.startsWith('/') || i18n.isKnownButton(text) || text === '🚫 Bekor qilish') {
            s.waitExamDate = s.waitGroupName = s.waitOtherSearch = null;
            return next();
        }
        const uid = ctx.from.id;
        const u = userOf(uid);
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
        if (s.waitOtherSearch) {
            s.waitOtherSearch = null;
            const pools = Object.values(getPools()).map((p) => ({ ...p, name: `${p.subject} ${p.univName}`, alias: '' }));
            const hits = U.search(pools, text, 10);
            if (!hits.length) return ctx.reply(T(u, 'other_none'));
            return ctx.replyWithHTML(T(u, 'other_results'), Markup.inlineKeyboard(hits.map((p) => [Markup.button.callback(`🌍 ${p.subject} · ${p.univName}`.slice(0, 60), `st:add:sh_${p.id}`)])));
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
            text: T(u, 'wrong_feedback', { q: esc(q.q), you: esc(you || '—'), a: esc(q.a) }),
            markup: Markup.inlineKeyboard([[Markup.button.callback(T(u, 'btn_next'), 'next_q')], [Markup.button.callback(T(u, 'btn_why_correct'), 'show_explanation')]]),
        };
    }

    return {
        showMainMenu, showSubjects, showSubject, mainKeyboard, record, reportQuestion, setReminder, profileExtra, streakOf, wrongFeedback,
        shareButton: (u, testId) => Markup.button.callback(T(u, 'btn_share_test'), `st:share:${testId}`), notePoolUser, getSource, qidOf, settingsKeyboard,
    };
};
