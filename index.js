'use strict';

const { Telegraf, Markup } = require('telegraf');
const LocalSession = require('telegraf-session-local');
const fs   = require('fs');
const path = require('path');
const express = require('express');
const cron    = require('node-cron');
const i18n    = require('./lib/i18n');

// ============================================================
// SOZLAMALAR
// ============================================================
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID  = parseInt(process.env.ADMIN_ID);
const PORT      = process.env.PORT || 3000;

const REQUIRED_CHANNELS = [
    { id: '@yusufbe_dev',   name: 'Yusufbe Dev',        link: 'https://t.me/yusufbe_dev',   type: 'verify' },
    { id: '@student_aitex', name: 'AI Simulyator News', link: 'https://t.me/student_aitex', type: 'verify' },
];

if (!BOT_TOKEN) throw new Error("BOT_TOKEN env o'zgaruvchisi topilmadi!");
if (!ADMIN_ID)  throw new Error("ADMIN_ID env o'zgaruvchisi topilmadi!");

// ============================================================
// FAYL YO'LLARI
// ============================================================
// DATA_DIR env (Render + Postgres sinxron uchun) → /data (Railway Volume) → loyiha papkasi
const DATA_DIR = process.env.DATA_DIR || (fs.existsSync('/data') ? '/data' : __dirname);
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const PATHS = {
    db:       path.join(DATA_DIR, 'ranking_db.json'),
    settings: path.join(DATA_DIR, 'settings.json'),
    vip:      path.join(DATA_DIR, 'vip_users.json'),
    session:  path.join(DATA_DIR, 'session.json'),

    // SUBJECTS
    subjects: path.join(DATA_DIR, 'subjects.json'),

    customQ:  path.join(DATA_DIR, 'custom_questions.json'),
    photos:   path.join(DATA_DIR, 'user_photos.json'),
    sessions: path.join(DATA_DIR, 'test_sessions.json'),
    follows:  path.join(DATA_DIR, 'follows.json'),
    blocked:  path.join(DATA_DIR, 'blocked_users.json'),
    config:   path.join(DATA_DIR, 'bot_config.json'),
};

fs.copyFileSync(
    path.join(__dirname, 'subjects.json'),
    PATHS.subjects
);

// Faollik statistikasi (admin panel dashboard)
const stats = require('./lib/stats').createStats(DATA_DIR);

console.log('✅ subjects.json uiipdated');

// ============================================================
// BOT KONFIGURATSIYASI (dinamik: universitetlar, yo'nalishlar, fanlar)
// ============================================================
const DEFAULT_CONFIG = {
    universities: [
        'Alfraganus Universiteti', 'Perfect Universiteti', 'TATU', 'TDPU',
        'Toshkent Davlat Iqtisodiyot Universiteti'
    ],
    directionsByUniv: {
        'Alfraganus Universiteti': {
            '1-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '2-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '3-kurs': ['Magistratura', 'Boshqa'],
            '4-kurs': ['Magistratura', 'Boshqa']
        },
        'Perfect Universiteti': {
            '1-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '2-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '3-kurs': ['Magistratura', 'Boshqa'],
            '4-kurs': ['Magistratura', 'Boshqa']
        },
        'TATU': {
            '1-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '2-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '3-kurs': ['Magistratura', 'Boshqa'],
            '4-kurs': ['Magistratura', 'Boshqa']
        },
        'TDPU': {
            '1-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '2-kurs': [
                "Dasturiy Injiniring",
                "Kiberxavfsizlik",
                "Sun'iy intelekt"
            ],
            '3-kurs': ['Magistratura', 'Boshqa'],
            '4-kurs': ['Magistratura', 'Boshqa']
        },
        "Toshkent Davlat Iqtisodiyot Universiteti": {
            '1-kurs': ["Moliya va moliyaviy texnologiyalar yo'nalishi"],
            '2-kurs': ["Moliya va moliyaviy texnologiyalar yo'nalishi"],
            '3-kurs': ["Moliya va moliyaviy texnologiyalar yo'nalishi"],
            '4-kurs': ["Moliya va moliyaviy texnologiyalar yo'nalishi"]
        }
    },
    vipPrice: 10000, // Pullik VIP narxi (so'mda)
    requiredChannels: REQUIRED_CHANNELS, // Majburiy obuna kanallari (admin paneldan boshqariladi)
    semesters: ['2-semestr'],
    activeSemesters: ['2-semestr'],
    subjectsByDirection: {
 
        // ══════════════════════════════════════════
        // DASTURIY INJINIRING — faqat 2-semestr fanlari
        // ══════════════════════════════════════════
        "Dasturiy Injiniring": {
   "2-semestr": [
      { name: 'Dasturlash 2', icon:'💡', key:'dasturiy_injiniring_dasturlash2' },
      { name: 'Dinshunoslik', icon:'🕌', key:'dasturiy_injiniring_dinshunoslik' },
      { name: 'Falsafa', icon:'💭', key:'dasturiy_injiniring_falsafa' },
      { name: 'Fizika 2', icon: '⚡', key: 'dasturiy_injiniring_fizika2' },
      { name: 'Hisob', icon: '🔢', key: 'dasturiy_injiniring_hisob' },
      { name: "Ma'lumotlar tuzilmasi",  icon: '🗄️', key: 'dasturiy_injiniring_malumotlar_tuzilmasi' },
      { name: 'English', icon: '🌐', key: 'dasturiy_injiniring_english2' }
   ]
},
 
        // ══════════════════════════════════════════
        // KIBERXAVFSIZLIK — faqat 2-semestr fanlari
        // ══════════════════════════════════════════
        "Kiberxavfsizlik": {
   "2-semestr": [
      { name: 'Dasturlash 2', icon:'💡', key:'dasturiy_injiniring_dasturlash2' },
      { name: 'Dinshunoslik', icon:'🕌', key:'dasturiy_injiniring_dinshunoslik' },
      { name: 'Falsafa', icon:'💭', key:'dasturiy_injiniring_falsafa' },
      { name: 'Fizika 2', icon: '⚡', key: 'dasturiy_injiniring_fizika2' },
      { name: 'Hisob', icon: '🔢', key: 'kiberxavfsizlik_hisob' },
      { name: "Ma'lumotlar tuzilmasi",  icon: '🗄️', key: 'dasturiy_injiniring_malumotlar_tuzilmasi' },
      { name: 'English',                icon: '🌐', key: 'dasturiy_injiniring_english2' }
        ],
    },
 
        // ══════════════════════════════════════════
        // SUN'IY INTELEKT — faqat 2-semestr fanlari
        // ════════════════════
        "Sun'iy intelekt": {
         "2-semestr": [
            { name: 'Dasturlash 2', icon:'💡', key:'dasturiy_injiniring_dasturlash2' },
            { name: 'Dinshunoslik', icon:'🕌', key:'dasturiy_injiniring_dinshunoslik' },
            { name: 'Falsafa',                icon: '💭', key: 'dasturiy_injiniring_falsafa' },
            { name: 'Fizika 2',               icon: '⚡', key: 'dasturiy_injiniring_fizika2' },
            { name: 'Hisob',                  icon: '🔢', key: 'suniy_intelekt_hisob' },
            { name: "Ma'lumotlar tuzilmasi",  icon: '🗄️', key: 'dasturiy_injiniring_malumotlar_tuzilmasi' },
            { name: 'English',                icon: '🌐', key: 'dasturiy_injiniring_english2' }
        ],
    },
 
        // ══════════════════════════════════════════
        // MAGISTRATURA va BOSHQA
        // ══════════════════════════════════════════
        "Magistratura": {
   "2-semestr": [
      { name: 'Dasturlash 2', icon:'💡', key:'dasturiy_injiniring_dasturlash2' },
      { name: 'Dinshunoslik', icon:'🕌', key:'dasturiy_injiniring_dinshunoslik' },
      { name: 'Falsafa', icon:'💭', key:'dasturiy_injiniring_falsafa' },
      { name: 'Fizika 2', icon: '⚡', key: 'dasturiy_injiniring_fizika2' },
      { name: 'Hisob', icon: '🔢', key: 'suniy_intelekt_hisob' }
   ]
},
        "Boshqa": {
   "2-semestr": [
      { name: 'Dasturlash 2', icon:'💡', key:'dasturiy_injiniring_dasturlash2' },
      { name: 'Dinshunoslik', icon:'🕌', key:'dasturiy_injiniring_dinshunoslik' },
      { name: 'Falsafa', icon:'💭', key:'dasturiy_injiniring_falsafa' },
      { name: 'Fizika 2', icon: '⚡', key: 'dasturiy_injiniring_fizika2' }
   ]
},
 

    }
};

function getSubjectsBySemester(cfg, yonalish, semester) {
    const dirSubs = cfg.subjectsByDirection?.[yonalish];

    if (!dirSubs) return [];

    // Agar oddiy array bo‘lsa
    if (Array.isArray(dirSubs)) {
        return dirSubs;
    }

    // Semestr bo‘yicha olish
    return dirSubs[semester] || dirSubs['2-semestr'] || [];
}



const getConfig = () => {
    const c = readJSON(PATHS.config, null);
    return c || DEFAULT_CONFIG;
};

const saveConfig = (c) => writeJSON(PATHS.config, c);

// ─── Majburiy kanallar (dinamik) ──────────────────────────
// Kanallar bot_config.json ichida saqlanadi va admin paneldan boshqariladi.
function getRequiredChannels() {
    const cfg = getConfig();
    if (!Array.isArray(cfg.requiredChannels)) {
        cfg.requiredChannels = REQUIRED_CHANNELS.slice();
        saveConfig(cfg);
    }
    return cfg.requiredChannels;
}
function saveRequiredChannels(arr) {
    const cfg = getConfig();
    cfg.requiredChannels = Array.isArray(arr) ? arr : [];
    saveConfig(cfg);
}

// Kanal linki / @username / chat_id ni { id, name, link } ko'rinishiga keltiradi
function parseChannelInput(input) {
    let raw = (input || '').trim();
    if (!raw) return null;

    // 1) @username
    if (raw.startsWith('@')) {
        const uname = raw.slice(1).split(/[?\/\s]/)[0];
        if (!uname) return null;
        return { id: '@' + uname, name: uname, link: 'https://t.me/' + uname };
    }

    // 2) t.me / telegram.me linklari
    if (/t(?:elegram)?\.me\//i.test(raw)) {
        const m = raw.match(/t(?:elegram)?\.me\/(.+)$/i);
        let part = (m ? m[1] : '').replace(/\/+$/, '');
        // Maxfiy (invite) link: t.me/+xxxx yoki t.me/joinchat/xxxx
        if (part.startsWith('+') || /^joinchat/i.test(part)) {
            const link = raw.startsWith('http') ? raw : 'https://' + raw;
            return { id: null, name: 'Maxfiy kanal', link };
        }
        const uname = part.split(/[?\/\s]/)[0];
        if (!uname) return null;
        return { id: '@' + uname, name: uname, link: 'https://t.me/' + uname };
    }

    // 3) Raqamli chat id (masalan -1001234567890)
    if (/^-?\d+$/.test(raw)) {
        return { id: raw, name: 'Kanal', link: null };
    }

    // 4) @ siz username deb qabul qilamiz
    const uname = raw.replace(/^@/, '').split(/[?\/\s]/)[0];
    if (!uname) return null;
    return { id: '@' + uname, name: uname, link: 'https://t.me/' + uname };
}

// saveConfig(DEFAULT_CONFIG);
if (!fs.existsSync(PATHS.config)) {
    saveConfig(DEFAULT_CONFIG);
}

const CHAT_MSGS_PATH    = path.join(DATA_DIR, 'chat_messages.json');
const WEB_SCORES_PATH   = path.join(DATA_DIR, 'web_scores.json');
const WEB_USERS_PATH    = path.join(DATA_DIR, 'web_users.json');

// ============================================================
// BOT VA APP
// ============================================================
const bot = new Telegraf(BOT_TOKEN);
const app = express();
const http = require('http');
const { Server } = require('socket.io');
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*', methods: ['GET','POST'] },
    transports: ['websocket','polling'],
});
// Bosh sahifa → Reyting WebApp'i (eski web ilova endi /app manzilida)
app.get('/', (req, res) => res.redirect(302, '/leaderboard/'));
app.use(express.static(path.join(__dirname, 'public')));
// Savol rasmlarini web/mobil ilova uchun ochish (/images/<fayl>.png)
app.use('/images', express.static(path.join(__dirname, 'images')));
app.use(express.json({ limit: '10mb' }));

// ─── Online foydalanuvchilar: name → socket.id ─────────────
const onlineUsers = new Map(); // name.toLowerCase() → { socketId, name }

// ============================================================
// MA'LUMOTLAR BAZASI — yagona funksiyalar
// ============================================================
// Fayl buzilgan bo'lsa: nusxasi <fayl>.corrupt-<vaqt> ga saqlanadi (keyingi yozish uni yo'qotmasin),
// xato logga yoziladi va standart qiymat qaytadi.
const corruptBackedUp = new Set();
function readJSON(filePath, defaultValue) {
    let raw;
    try {
        if (!fs.existsSync(filePath)) { writeJSON(filePath, defaultValue); return defaultValue; }
        raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
    } catch (err) {
        console.error(`[DB] ${filePath}:`, err.message);
        if (raw !== undefined && raw.trim() && !corruptBackedUp.has(filePath)) {
            corruptBackedUp.add(filePath);
            try { fs.copyFileSync(filePath, `${filePath}.corrupt-${Date.now()}`); console.error(`[DB] ⚠️ Buzilgan fayl nusxalandi: ${filePath}.corrupt-*`); } catch {}
        }
        return defaultValue;
    }
}
// Atomar yozish: avval vaqtinchalik faylga, keyin nomini almashtirish (yarim yozilgan fayl qolmaydi)
function writeJSON(filePath, data) {
    const tmp = `${filePath}.${process.pid}.tmp`;
    try { fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8'); fs.renameSync(tmp, filePath); }
    catch (err) { console.error(`[DB] write ${filePath}:`, err.message); try { fs.unlinkSync(tmp); } catch {} }
}

const getDb        = () => readJSON(PATHS.db, { users: {}, settings: {} });
const saveDb       = (d) => writeJSON(PATHS.db, d);
const getSettings  = () => readJSON(PATHS.settings, { timeLimit: 30 });
const saveSettings = (s) => writeJSON(PATHS.settings, s);
const getPhotos    = () => readJSON(PATHS.photos, {});
const savePhotos   = (d) => writeJSON(PATHS.photos, d);
const getSessions  = () => readJSON(PATHS.sessions, []);
const saveSessions = (d) => writeJSON(PATHS.sessions, d);
const getFollows   = () => readJSON(PATHS.follows, {});
const getBlocked  = () => readJSON(PATHS.blocked, []);
const saveBlocked = (d) => writeJSON(PATHS.blocked, d);
const saveFollows  = (d) => writeJSON(PATHS.follows, d);
const getChatMsgs   = () => readJSON(CHAT_MSGS_PATH, {});
const saveChatMsgs  = (d) => writeJSON(CHAT_MSGS_PATH, d);
const getWebScores = () => readJSON(WEB_SCORES_PATH, {});
const saveWebScores = (d) => writeJSON(WEB_SCORES_PATH, d);
const getWebUsers  = () => readJSON(WEB_USERS_PATH, {});
const saveWebUsers = (d) => writeJSON(WEB_USERS_PATH, d);

// ============================================================
// KONFIGURATSIYA MIGRATSIYALARI (bir marta bajariladi, cfg.migrations da belgilanadi)
// ============================================================
const ALF = 'Alfraganus Universiteti';
const BASE_DIRS = ['Dasturiy Injiniring', 'Kiberxavfsizlik', "Sun'iy intelekt"];
(function runConfigMigrations() {
    const cfg = getConfig();
    cfg.migrations ||= [];
    if (!cfg.migrations.includes('alfraganus_2kurs_v1')) {
        // Hozircha faqat Alfraganus; boshqa universitetlar ma'lumoti o'chirilmaydi (keyin qaytarish oson)
        cfg.universities = [ALF];
        cfg.directionsByUniv ||= {};
        cfg.directionsByUniv[ALF] = { '1-kurs': [...BASE_DIRS], '2-kurs': [...BASE_DIRS] };
        // Kurs → semestr (ro'yxatdan o'tishda avtomatik)
        cfg.kursSemester = { '1-kurs': '2-semestr', '2-kurs': '3-semestr' };
        cfg.semesters = [...new Set([...(cfg.semesters || []), '1-semestr', '2-semestr', '3-semestr'])].sort((a, b) => parseInt(a) - parseInt(b));
        cfg.activeSemesters = [...new Set([...(cfg.activeSemesters || []), '2-semestr', '3-semestr'])];
        // 2-kurs, 3-semestr: Kompyuter tarmoqlari (uchala yo'nalishda bitta savollar bazasi)
        cfg.subjectsByDirection ||= {};
        for (const dir of BASE_DIRS) {
            let d = cfg.subjectsByDirection[dir];
            if (!d || Array.isArray(d)) d = cfg.subjectsByDirection[dir] = { '2-semestr': Array.isArray(d) ? d : [] };
            d['3-semestr'] ||= [];
            if (!d['3-semestr'].some((x) => x.key === 'kompyuter_tarmoqlari')) {
                d['3-semestr'].push({ name: 'Kompyuter tarmoqlari', icon: '🌐', key: 'kompyuter_tarmoqlari' });
            }
        }
        cfg.migrations.push('alfraganus_2kurs_v1');
        saveConfig(cfg);
        // Mavjud 2-kurs talabalarini 3-semestrga o'tkazish
        const db = getDb();
        let moved = 0;
        for (const u of Object.values(db.users || {})) {
            if (u.kurs === '2-kurs' && u.semester !== '3-semestr') { u.semester = '3-semestr'; moved++; }
        }
        if (moved) saveDb(db);
        console.log(`✅ [Migratsiya] Alfraganus + 2-kurs/3-semestr (Kompyuter tarmoqlari). ${moved} ta 2-kurs talabasi 3-semestrga o'tkazildi`);
    }
})();

// Faqat "Kompyuter tarmoqlari" — hamma universitet va yo'nalishlar uchun umumiy fan.
// Eski yo'nalish-fanlar ro'yxati tozalanadi (zaxira nusxa: subjectsByDirectionBackup).
(function migrateOnlyComputerNetworks() {
    const cfg = getConfig();
    cfg.migrations ||= [];
    if (cfg.migrations.includes('only_kt_v1')) return;
    cfg.subjectsByDirectionBackup = cfg.subjectsByDirection || {};
    cfg.subjectsByDirection = {};
    cfg.globalSubjects = [{ key: 'kompyuter_tarmoqlari', name: 'Kompyuter tarmoqlari', icon: '🌐' }];
    cfg.migrations.push('only_kt_v1');
    saveConfig(cfg);
    console.log('✅ [Migratsiya] Faqat Kompyuter tarmoqlari fani qoldirildi');
})();

// Ro'yxatdan o'tish: kurs bo'yicha semestr va mavjud kurslar
const semesterForKurs = (kurs) => getConfig().kursSemester?.[kurs] || '2-semestr';
function kursOptions(univ) {
    const map = getConfig().directionsByUniv?.[univ] || {};
    const list = ['1-kurs', '2-kurs', '3-kurs', '4-kurs'].filter((k) => (map[k] || []).length);
    return list.length ? list : ['1-kurs', '2-kurs', '3-kurs', '4-kurs'];
}
// Universitet bitta bo'lsa — so'ramasdan qo'yamiz va kursga o'tamiz
async function askUnivOrKurs(ctx, cu, db, greeting = '') {
    const cfg = getConfig();
    if ((cfg.universities || []).length === 1) {
        cu.univ = cfg.universities[0];
        cu.step = 'wait_kurs';
        saveDb(db);
        const ks = kursOptions(cu.univ);
        const rows = []; for (let i = 0; i < ks.length; i += 2) rows.push(ks.slice(i, i + 2));
        return ctx.reply(`${greeting}🎓 ${cu.univ}

Nechanchi kursda o'qiysiz?`, Markup.keyboard(rows).oneTime().resize());
    }
    cu.step = 'wait_univ';
    saveDb(db);
    const univRows = [];
    for (let i = 0; i < cfg.universities.length; i += 2) { const r = [cfg.universities[i]]; if (cfg.universities[i + 1]) r.push(cfg.universities[i + 1]); univRows.push(r); }
    return ctx.reply(`${greeting}O'qish joyingizni tanlang:`, Markup.keyboard(univRows).oneTime().resize());
}

// ============================================================
// XOTIRA
// ============================================================
let SUBJECTS    = readJSON(PATHS.subjects, {});
const customQ   = readJSON(PATHS.customQ, null);
if (customQ) Object.assign(SUBJECTS, customQ);

let vipUsers    = readJSON(PATHS.vip, []);
let botSettings = getSettings();
// AI modellari bir marta yangi standartga o'tkaziladi (extract/explain: Haiku 5.5, solve: Sonnet 5.5).
// Keyin admin paneldan istalgancha o'zgartirish mumkin.
(function migrateAiModels() {
    const st = getSettings();
    if (st.ai?.modelsMigratedV2) return;
    st.ai ||= {};
    delete st.ai.models;
    st.ai.modelsMigratedV2 = true;
    saveSettings(st);
})();
// Pullik rejim fayldan yuklanadi (bot restart bo'lsa ham saqlanadi)
let isBotPaidMode = !!(readJSON(PATHS.settings, {}).isPaidMode);
const timers    = {};

console.log(`✅ Savollar bazasi: ${Object.keys(SUBJECTS).length} ta fan`);

// ============================================================
// YORDAMCHI FUNKSIYALAR
// ============================================================
const isAdmin = (id) => id === ADMIN_ID;

function escapeHTML(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, m =>
        ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' }[m])
    );
}

function getProgressBar(current, total) {
    const filled = Math.min(Math.round((current / total) * 10), 10);
    return '█'.repeat(filled) + '░'.repeat(10 - filled);
}

const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
function saveVip() { writeJSON(PATHS.vip, vipUsers); }

// ✅ Yagona chatId funksiyasi
function chatId(n1, n2) {
    return [n1.toLowerCase().trim(), n2.toLowerCase().trim()].sort().join('__CHAT__');
}

const FAKE_NAMES = [
    'ismsiz','ismsz','ism yoq',"ism yo'q",'ism kiritilmagan','nomalum',"noma'lum",
    'нет имени','без имени','noname','no name','anonymous','anonimus','anonim',
    'name','ism','ismi','фамилия','имя','ismi yoq','unknown','test','testt',
];

function isValidName(name) {
    if (!name || name.trim().length < 3) return false;
    const lower = name.trim().toLowerCase();
    if (/^\d+$/.test(lower)) return false;
    if (/^[^a-zA-Zа-яА-ЯёЁÀ-ÿ]+$/.test(lower)) return false;
    if (FAKE_NAMES.some(fake => lower.includes(fake))) return false;
    return true;
}
function getBaseYonalishKey(yonalish) {
    // "Dasturiy Injiniring 2-semestr" → "dasturiy_injiniring"
    // "Kiberxavfsizlik 1-semestr"     → "kiberxavfsizlik"
    // "Sun'iy intelekt 2-semestr"     → "suniy_intelekt"
    // "Dasturiy Injiniring"           → "dasturiy_injiniring"  (eski)
    return (yonalish || '')
        .replace(/\s+[12]-semestr$/i, '')
        .toLowerCase()
        .trim()
        .replace(/'/g, '')
        .replace(/ /g, '_');
}

function getLeaderboard(requesterId = null) {
    const db  = getDb();
    const wu  = getWebUsers();
    const ws  = getWebScores();

    // 1. Bot (Telegram) foydalanuvchilari — score > 0
    const botUsers = Object.values(db.users)
        .filter(u => u && u.name && isValidName(u.name) && (u.score||0) > 0)
        .map(u => ({ name: u.name, score: u.score||0, username: u.username||'' }));

    const seenNames = new Set(botUsers.map(u => (u.name||'').toLowerCase().trim()));

    // 2. web_users.json — score > 0 YOKI web-only (Mercury kabi)
    const webUsers = Object.values(wu)
        .filter(u => {
            if (!u || !u.name) return false;
            if (seenNames.has((u.name||'').toLowerCase().trim())) return false;
            // Web-only har doim ko'rinadi (score = 0 bo'lsa ham)
            if (u.isWebOnly) return true;
            // Odatiy web user — faqat score > 0 bo'lsa
            return (u.score||0) > 0;
        })
        .map(u => {
            seenNames.add((u.name||'').toLowerCase().trim());
            return { name: u.name, score: u.score||0, username: u.nickname||u.username||'' };
        });

    // 3. web_scores.json — admin qo'shgan, boshqa joyda yo'qlar
    const webScores = Object.values(ws)
        .filter(u => u && u.name && (u.score||0) > 0 && !seenNames.has((u.name||'').toLowerCase().trim()))
        .map(u => ({ name: u.name, score: u.score||0, username: u.nickname||u.username||'' }));

    const all = [...botUsers, ...webUsers, ...webScores]
        .sort((a, b) => (b.score||0) - (a.score||0))
        .slice(0, 10);

    if (!all.length) return '🏆 Hozircha reytingda hech kim yoq.';

    const isReqAdmin = requesterId === ADMIN_ID;
    let res = '🏆 <b>TOP 10 REYTING</b>\n\n';
    const medals = ['🥇','🥈','🥉'];
    all.forEach((u, i) => {
        const medal = medals[i] || '🔹';
        const link = (isReqAdmin && u.username && u.username !== 'Lichka yopiq')
            ? ` (<code>${escapeHTML(u.username)}</code>)` : '';
        res += `${medal} <b>${escapeHTML((u.name||'').trim())}</b>${link} — <b>${parseFloat(u.score||0).toFixed(1)}</b> ball\n`;
    });
    return res;
}

// Link-tur (majburiy emas) kanallar uchun "imzo" — ro'yxat o'zgarsa o'zgaradi.
// Shu imzo orqali foydalanuvchidan bir marta so'raymiz; admin yangi kanal qo'shsa qayta so'raladi.
function linkChannelsSignature(channels) {
    const linkChs = (channels || []).filter(c => c.type === 'link');
    if (!linkChs.length) return '';
    return linkChs.map(c => String(c.id || c.link || '')).sort().join('|');
}

// Faqat 🔒 majburiy kanallarni jonli tekshiradi (link-turdagilarni tekshirmaydi)
async function checkVerifyChannels(ctx) {
    const channels = getRequiredChannels();
    for (const ch of channels) {
        if (ch.type === 'link') continue;
        const idStr = String(ch.id || '');
        if (!ch.id || (!idStr.startsWith('@') && !/^-?\d+$/.test(idStr))) continue;
        try {
            const m = await ctx.telegram.getChatMember(ch.id, ctx.from.id);
            if (['left','kicked'].includes(m.status)) return false;
        } catch { return false; }
    }
    return true;
}

async function checkSubscription(ctx) {
    // 1) Majburiy kanallar — har safar jonli tekshiriladi
    const verifyOk = await checkVerifyChannels(ctx);
    if (!verifyOk) return false;
    // 2) Majburiy emas (link) kanallar — bir marta so'raymiz (imzo orqali)
    const channels = getRequiredChannels();
    const sig = linkChannelsSignature(channels);
    if (sig && ctx.session?.channelsAck !== sig) return false;
    return true;
}

async function getSubKeyboard(ctx) {
    const channels = getRequiredChannels();
    const buttons = [];
    for (const ch of channels) {
        const link = ch.link || (ch.id && String(ch.id).startsWith('@') ? 'https://t.me/' + String(ch.id).slice(1) : null);
        if (!link) continue;
        // 🔓 Majburiy emas — har doim ko'rsatamiz (tekshirib bo'lmaydi)
        if (ch.type === 'link') { buttons.push([Markup.button.url(`🔗 ${ch.name || 'Havola'}`, link)]); continue; }
        const idStr = String(ch.id || '');
        const canCheck = ch.id && (idStr.startsWith('@') || /^-?\d+$/.test(idStr));
        if (!canCheck) { buttons.push([Markup.button.url(`📢 ${ch.name || 'Kanal'}`, link)]); continue; }
        try {
            const m = await ctx.telegram.getChatMember(ch.id, ctx.from.id);
            if (['left','kicked'].includes(m.status)) buttons.push([Markup.button.url(`📢 ${ch.name || 'Kanal'}`, link)]);
        } catch { buttons.push([Markup.button.url(`📢 ${ch.name || 'Kanal'}`, link)]); }
    }
    buttons.push([Markup.button.callback('🟢 Tekshirish','check_sub')]);
    return Markup.inlineKeyboard(buttons);
}

// ✅ TO'G'RI: user.score ga yozadi (user.scores emas!)
function updateGlobalScore(userId, name, username, score, totalInTest, wrongCount, subjectKey) {
    try {
        const db = getDb();
        if (!db.users[userId]) {
            db.users[userId] = { name: name||'Foydalanuvchi', username: username||'Lichka yopiq', score:0, totalTests:0, totalCorrect:0, totalWrong:0, subjects:{} };
        }
        const u = db.users[userId];
        u.totalTests   = (u.totalTests   || 0) + 1;
        u.score        = (u.score        || 0) + score;
        u.totalCorrect = (u.totalCorrect || 0) + score;
        u.totalWrong   = (u.totalWrong   || 0) + (wrongCount || 0);
        u.weeklyTests   = (u.weeklyTests  || 0) + 1;
        u.weeklyCorrect = (u.weeklyCorrect|| 0) + score;
        u.weeklyWrong   = (u.weeklyWrong  || 0) + (wrongCount || 0);
        u.lastTestAt   = Date.now();
        if (name && isValidName(name)) u.name = name;
        if (username) u.username = username;
        if (subjectKey) {
            if (!u.subjects) u.subjects = {};
            if (!u.subjects[subjectKey]) u.subjects[subjectKey] = { tests:0, correct:0, wrong:0 };
            u.subjects[subjectKey].tests++;
            u.subjects[subjectKey].correct += score;
            u.subjects[subjectKey].wrong   += (wrongCount || 0);
        }
        saveDb(db);
    } catch (err) { console.error('[Score]', err.message); }
}

function prepareTournamentQuestions(count) {
    let all = [];
    Object.values(SUBJECTS).forEach(sub => { if (sub.questions) all = all.concat(sub.questions); });
    return shuffle(all).slice(0, count);
}

// ============================================================
// MENYU
// ============================================================
function adminMainKeyboard(db) {
    const s = db.settings || {};
    const statusBtn = s.isMaintenance ? '🟢 Botni Yoqish' : "🛑 Botni To'xtatish";
    const turboBtn  = s.turboMode ? "🚀 Turbo (O'chirish)" : '🚀 Turbo (Yoqish)';
    const tl = botSettings?.timeLimit || 30;
    return Markup.keyboard([
        ['💰 Pullik versiya','🆓 Bepul versiya'],
        ['🏆 Haftalik musobaqa','🚀 Musobaqani start berish'],
        ['📢 Musobaqa natijalari','👥 Musobaqani boshqarish'],
        ['📈 Bot statistikasi', statusBtn],
        [turboBtn, `⏱ Vaqt: ${tl}s`],
        ['🏛 Universitetlar','🎓 Yo\'nalishlar'],
        ['📡 Majburiy kanallar'],
        ['📖 Fanlar boshqaruvi','📅 Semestrlar'],
        ['➕ Yangi fan qoshish',"🗑 Botni Restart qilish"],
        ['🧹 Reytingni tozalash','📣 Xabar tarqatish'],
        ["🎭 Sohta ball qo'shish",'⬅️ Orqaga (Fanlar)'],
        ['🚫 Bloklash','🔓 Blokdan chiqarish'],
        ['💎 VIP berish','❌ VIP dan chiqarish'],
        ['💰 VIP narxini o\'zgartirish','📋 Hisobot'],
        ["🗑 Foydalanuvchini o'chirish",'🧹 VIP larni tozalash'],
        ['➕ Savol qo\'shish (bot)'],
    ]).resize();
}

// Asosiy menyu (lib/study.js): Test yuklash, Mening testlarim, Statistika, Profil, Premium
function showSubjectMenu(ctx) {
    try {
        const user = getDb().users[ctx.from.id];
        if (!user || !user.isRegistered) return ctx.reply("⚠️ Iltimos, avval /start bosing va ro'yxatdan o'ting.");
        return study.showMainMenu(ctx);
    } catch (err) {
        console.error('[Menu Error]', err);
        return ctx.reply('❌ Menyuni yuklashda xatolik. Qaytadan /start bosing.');
    }
}
async function showProfile(ctx) {
    const db = getDb();
    const userId = ctx.from.id;
    const user = db.users[userId];
    if (!user) return ctx.reply('Avval test yechib ko\'ring!');
    const usersArr = Object.values(db.users).sort((a,b) => (b.score||0) - (a.score||0));
    const rank = usersArr.findIndex(u => String(u.id) === String(userId)) + 1;
    const vipStatus = (user.isVip || vipUsers.includes(userId)) ? '💎 VIP' : '🆓 Oddiy';
    const pu = payments.premiumUntil(userId);
    const vipStatusNew = pu ? `⭐ Premium (${pu === Infinity ? 'muddatsiz' : new Date(pu + 5 * 3600 * 1000).toISOString().slice(0, 10).split('-').reverse().join('.') + ' gacha'})` : '🆓 Bepul';
    const phone = user.phone ? user.phone.replace(/^(\+?\d{3,5})\d+(\d{2})$/, '$1•••••$2') : '—';
    const univTxt = user.univ || (user.universityRaw ? `${user.universityRaw} (tasdiqlanmoqda)` : '—');
    let msg = `👤 <b>SIZNING PROFILINGIZ</b>\n\n🆔 <b>ID:</b> <code>${userId}</code>\n👤 <b>Ism:</b> ${escapeHTML(user.name||'Kiritilmagan')}\n📱 <b>Telefon:</b> ${escapeHTML(phone)}\n🎓 <b>OTM:</b> ${escapeHTML(univTxt)}\n🏆 <b>Umumiy ball:</b> ${parseFloat(user.score||0).toFixed(1)}\n📈 <b>Reyting o'rni:</b> ${rank>0?rank+'-o\'rin':'—'} (${usersArr.length} tadan)\n⭐ <b>Tarif:</b> ${vipStatusNew}\n\n`;
    msg += rank<=3 ? '🌟 Siz TOP-3 talaba siz! Zo\'r!' : rank<=10 ? '🚀 TOP-10 dasiiz! Davom eting!' : '💪 TOP-10 ga kirish uchun ko\'proq mashq qiling!';
    const botUsername = ctx.botInfo?.username || 'StudentAIbot';
    const refCount = user.referralCount || 0;
    const refLeft = Math.max(0, 20 - refCount);
    const refVipDone = user.referralVipGiven ? ' ✅ (VIP olindi)' : '';
    msg += `\n\n🔗 <b>Referral:</b> <b>${refCount}/20</b> do'st taklif qilindi${refVipDone}`;
    if (!user.referralVipGiven && refLeft > 0) msg += `\n<i>Yana ${refLeft} ta taklif → 1 oylik VIP 🎁</i>`;
    msg += `\n<code>https://t.me/${botUsername}?start=ref_${userId}</code>`;
    msg += study.profileExtra(userId);
    return ctx.replyWithHTML(msg, study.profileButtons(user));
}

// ============================================================
// TEST YUBORISH
// ============================================================
async function sendQuestion(ctx, isNew = false) {
    const s = ctx.session;
    const userId = ctx.from.id;
    if (timers[userId]) clearTimeout(timers[userId]);

    if (!s.activeList || s.index >= s.activeList.length) {
        if (s.personalTestId && s.currentSubject === `ut_${s.personalTestId}`) return uploadFeature.finishPersonalTest(ctx, s);
        const wrongCount = (s.wrongs || []).length;
        // Umumiy reytingga faqat tayyor (admin) fanlar ta'sir qiladi; ulashilgan/shaxsiy testlar va xatolar — yo'q
        const countsForRating = study.countsForRating(s.currentSubject);
        if (!s.isTurbo) {
            if (countsForRating) updateGlobalScore(userId, s.userName, ctx.from.username||'Lichka yopiq', s.score, s.activeList?.length||0, wrongCount, s.currentSubject||null);
            else { const dbT = getDb(); if (dbT.users[userId]) { dbT.users[userId].totalTests = (dbT.users[userId].totalTests||0) + 1; saveDb(dbT); } }
            stats.testFinished();
        }
        const total = s.activeList?.length || 1;
        const percent = ((s.score / total) * 100).toFixed(1);
        let resultMsg = s.isTurbo
            ? '🏁 <b>Turbo yodlash yakunlandi!</b>'
            : `🏁 <b>Test yakunlandi, ${escapeHTML(s.userName)}!</b>\n\n✅ To'g'ri: <b>${s.score} ta</b>\n❌ Xato: <b>${(s.wrongs||[]).length} ta</b>\n📊 Natija: <b>${percent}%</b>\n_________________________\n\n`;
        if (!s.isTurbo && s.wrongs?.length > 0) {
            resultMsg += `⚠️ <b>Xatolar tahlili:</b>\n\n`;
            for (let i = 0; i < s.wrongs.length; i++) {
                const x = s.wrongs[i];
                const block = `<b>${i+1}.</b> ${escapeHTML(x.q)}\n❌ Siz: <s>${escapeHTML(x.userAnswer||'Vaqt tugadi')}</s>\n✅ To'g'ri: <u>${escapeHTML(x.a)}</u>\n_________________________\n\n`;
                if ((resultMsg+block).length > 3900) { resultMsg += '...(qolgan xatolar sig\'madi)'; break; }
                resultMsg += block;
            }
        } else if (!s.isTurbo) resultMsg += '🌟 <b>Ajoyib! Hech qanday xato qilmadingiz!</b>';
        s.isTurbo = false;
        const wrongsForRetry = [...(s.wrongs||[])];
        const nextRows = [];
        if (wrongsForRetry.length > 0) nextRows.push([Markup.button.callback('❌ Xatolardan qayta test','retry_wrongs')]);
        if (s.currentSubject && study.getSource(s.currentSubject, userId)) nextRows.push([Markup.button.callback('⚡ Yana Blitz','st:b:'+s.currentSubject), Markup.button.callback('📚 Fan sahifasi','st:s:'+s.currentSubject)]);
        try {
            await ctx.replyWithHTML(resultMsg, study.mainKeyboard(ctx, getDb().users[userId]));
            if (nextRows.length) await ctx.replyWithHTML('👇 Keyingi qadam:', Markup.inlineKeyboard(nextRows));
        }
        catch { await ctx.reply(`Test yakunlandi! To'g'ri: ${s.score}, Xato: ${wrongsForRetry.length}`); }
        s.lastWrongs = wrongsForRetry;
        return;
    }

    s.awaitNext = false;
    const qData = s.activeList[s.index];
    if (!qData?.q) { s.index++; return sendQuestion(ctx, true); }

    const safe = escapeHTML(qData.q);
    const progress = getProgressBar(s.index+1, s.activeList.length);
    let imageSource = null;
    let hasImage = false;
    if (qData.image) {
        if (qData.image.startsWith('data:')) {
            const base64Data = qData.image.split(',')[1];
            if (base64Data) { imageSource = Buffer.from(base64Data, 'base64'); hasImage = true; }
        } else {
            const imagePath = path.join(__dirname, 'images', qData.image);
            if (fs.existsSync(imagePath)) { imageSource = imagePath; hasImage = true; }
        }
    }

    if (s.isTurbo) {
        const turboTitle = (s.personalTestId && s.currentSubject === `ut_${s.personalTestId}`) ? '🧠 <b>YODLASH REJIMI</b>' : '🚀 <b>TURBO YODLASH</b>';
        const turboText = `${turboTitle}\n📊 [${progress}]\n🔢 Savol: <b>${s.index+1}/${s.activeList.length}</b>\n_________________________\n\n❓ <b>${safe}</b>\n\n✅ <b>TO'G'RI JAVOB:</b>\n<code>${escapeHTML(qData.a)}</code>\n_________________________\n👇 Keyingi savol:`;
        const turboBtn = Markup.inlineKeyboard([[Markup.button.callback('▶️ Keyingi savol','next_turbo_q')],[Markup.button.callback('🛑 To\'xtatish','stop_test')]]);
        if (hasImage) return ctx.replyWithPhoto({source:imageSource},{caption:turboText,parse_mode:'HTML',...turboBtn});
        try { return isNew ? ctx.replyWithHTML(turboText,turboBtn) : ctx.editMessageText(turboText,{parse_mode:'HTML',...turboBtn}); }
        catch { return ctx.replyWithHTML(turboText,turboBtn); }
    }

    const timeLimit = s.userTimeLimit || botSettings.timeLimit || 30;
    s.currentOptions = shuffle([...qData.options]);
    const labels = ['A','B','C','D','E','F'];
    let text = `📊 Progress: [${progress}]\n🔢 Savol: <b>${s.index+1}/${s.activeList.length}</b>\n⏱ <b>VAQT: ${timeLimit}s</b>\n\n❓ <b>${safe}</b>\n\n`;
    s.currentOptions.forEach((opt, i) => { text += `<b>${labels[i]})</b> ${escapeHTML(opt)}\n\n`; });
    const inlineBtn = Markup.inlineKeyboard([
        s.currentOptions.map((_,i) => Markup.button.callback(['🔵','🟢','🟡','🔴','🟣','🟠'][i]+' '+labels[i],`ans_${i}`)),
        [Markup.button.callback('💡 Tushuntirish','show_explanation'), Markup.button.callback('⚠️ Xato savol','report_q')],
        [Markup.button.callback('🛑 Testni to\'xtatish','stop_test')],
    ]);
    if (hasImage) { await ctx.replyWithPhoto({source:imageSource},{caption:text,parse_mode:'HTML',...inlineBtn}); }
    else {
        try { isNew ? await ctx.replyWithHTML(text,inlineBtn) : await ctx.editMessageText(text,{parse_mode:'HTML',...inlineBtn}); }
        catch { await ctx.replyWithHTML(text,inlineBtn); }
    }
    timers[userId] = setTimeout(async () => {
        if (ctx.session?.index === s.index && !ctx.session?.isTurbo) {
            ctx.session.wrongs.push({...qData, userAnswer:'Vaqt tugadi ⏰'});
            ctx.session.index++;
            await ctx.replyWithHTML('⏰ <b>VAQT TUGADI!</b>').catch(()=>{});
            sendQuestion(ctx, true);
        }
    }, timeLimit * 1000);
}

// ============================================================
// MUSOBAQA
// ============================================================
const tourGlobalTimers = {};

function clearTourTimers(userId) {
    if (timers[userId])           { clearTimeout(timers[userId]);           delete timers[userId]; }
    if (tourGlobalTimers[userId]) { clearTimeout(tourGlobalTimers[userId]); delete tourGlobalTimers[userId]; }
}

async function endTourByTimeout(userId, telegram) {
    clearTourTimers(userId);
    const db = getDb();
    if (!db.users[userId]) return;
    const score = db.users[userId].tourScore || 0;
    db.users[userId].tourFinished = true;
    saveDb(db);
    try {
        await telegram.sendMessage(userId,
            `⏰ <b>MUSOBAQA VAQTI TUGADI!</b>\n\n👤 Ishtirokchi: <b>${escapeHTML(db.users[userId].name||'Foydalanuvchi')}</b>\n✅ To'g'ri javoblar: <b>${score} ta</b>\n\n🏆 Natijangiz saqlandi.`,
            { parse_mode:'HTML' }
        );
    } catch {}
}

async function sendTourQuestion(ctx, isNew = false) {
    const s = ctx.session;
    const userId = ctx.from.id;
    const db = getDb();
    const tour = db.tournament;
    if (timers[userId]) { clearTimeout(timers[userId]); delete timers[userId]; }
    const isTimeOut = s.tourEndTime && Date.now() >= s.tourEndTime;
    if (!tour || s.tourIndex >= tour.count || isTimeOut) {
        clearTourTimers(userId);
        const finalScore = s.tourScore || 0;
        if (db.users[userId]) { db.users[userId].tourScore = finalScore; db.users[userId].tourFinished = true; saveDb(db); }
        const title = isTimeOut ? '⏰ <b>Vaqtingiz tugadi!</b>' : '🏁 <b>Musobaqa yakunlandi!</b>';
        const totalQ = tour?.count || s.tourIndex || 0;
        const percent = totalQ > 0 ? ((finalScore/totalQ)*100).toFixed(1) : '0.0';
        const resultMsg = `${title}\n\n${isTimeOut?'Ajratilgan umumiy vaqt yakunlandi.':'Barcha savollarga javob berdingiz.'}\n\n👤 Ishtirokchi: <b>${escapeHTML(s.userName||'Foydalanuvchi')}</b>\n✅ To'g'ri: <b>${finalScore} ta</b>\n📊 Natija: <b>${percent}%</b> (${finalScore}/${totalQ})\n\n🏆 Natijangiz saqlandi.`;
        try { await ctx.deleteMessage(); } catch {}
        await ctx.replyWithHTML(resultMsg);
        return showSubjectMenu(ctx);
    }
    const remaining = Math.max(0, s.tourEndTime - Date.now());
    const remMin = Math.floor(remaining/60000);
    const remSec = Math.floor((remaining%60000)/1000);
    const qData = tour.questions[s.tourIndex];
    if (!qData) { s.tourIndex++; return sendTourQuestion(ctx, false); }
    const progress = getProgressBar(s.tourIndex+1, tour.count);
    s.currentOptions = shuffle([...qData.options]);
    const labels = ['A','B','C','D'];
    const perQSec = Math.min(30, Math.max(1, Math.ceil(remaining/1000)));
    let text = `🏆 <b>MUSOBAQA REJIMI</b>\n⏱ <b>Umumiy vaqt: ${String(remMin).padStart(2,'0')}:${String(remSec).padStart(2,'0')} qoldi</b>\n📊 Progress: [${progress}]\n🔢 Savol: <b>${s.tourIndex+1}/${tour.count}</b>\n⌛️ Bu savol uchun: <b>${perQSec<30?perQSec+'s (!)':'30s'}</b>\n_________________________\n\n❓ <b>${escapeHTML(qData.q)}</b>\n\n`;
    s.currentOptions.forEach((opt, i) => { text += `<b>${labels[i]})</b> ${escapeHTML(opt)}\n\n`; });
    const inlineBtn = Markup.inlineKeyboard([
        s.currentOptions.map((_,i) => Markup.button.callback(['🔵','🟢','🟡','🔴'][i]+' '+labels[i],`tourans_${i}`)),
        [Markup.button.callback('🛑 Chiqish','stop_tour')],
    ]);
    try { isNew ? await ctx.replyWithHTML(text,inlineBtn) : await ctx.editMessageText(text,{parse_mode:'HTML',...inlineBtn}); }
    catch { await ctx.replyWithHTML(text,inlineBtn); }
    const questionTimeout = Math.min(30000, remaining);
    if (questionTimeout <= 0) { s.tourIndex = tour.count; return sendTourQuestion(ctx, false); }
    timers[userId] = setTimeout(async () => {
        if (ctx.session?.tourIndex === s.tourIndex) {
            if (ctx.session.tourEndTime && Date.now() >= ctx.session.tourEndTime) ctx.session.tourIndex = tour.count;
            else ctx.session.tourIndex++;
            sendTourQuestion(ctx, false);
        }
    }, questionTimeout);
}

async function finalizeTournament(ctx) {
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.participants?.length) return ctx.reply("❌ Ishtirokchilar ro'yxati bo'sh.");
    const leaderboard = tour.participants
        .map(id => { const u = db.users[id]; return u ? {id, name:u.name||'Foydalanuvchi', score:u.tourScore||0} : null; })
        .filter(Boolean).sort((a,b) => b.score - a.score);
    if (!leaderboard.length) return ctx.reply('❌ Natijalar hisoblanmadi.');
    const medals = ['🥇','🥈','🥉'];
    let rankingMsg = `🏆 <b>MUSOBAQA NATIJALARI</b>\n📅 Sana: ${tour.date||'---'}\n_________________________\n\n`;
    leaderboard.slice(0,10).forEach((u,i) => { rankingMsg += `${medals[i]||`${i+1}.`} <b>${escapeHTML(u.name)}</b> — ${u.score} ball\n`; });
    const winner = leaderboard[0];
    if (winner?.score > 0) await ctx.telegram.sendMessage(winner.id,"🥳 <b>TABRIKLAYMIZ!</b>\n\nSiz 1-o'rinni egalladingiz! 🏆",{parse_mode:'HTML'}).catch(()=>{});
    const chunkSize = 20;
    for (let i = 0; i < tour.participants.length; i += chunkSize) {
        const chunk = tour.participants.slice(i, i+chunkSize);
        await Promise.allSettled(chunk.map(async uid => {
            try {
                await ctx.telegram.sendMessage(uid, rankingMsg, {parse_mode:'HTML'});
                await ctx.telegram.sendMessage(uid,"🏁 Musobaqa yakunlandi. Asosiy menyudasiz:",{...Markup.keyboard([['📝 Akademik yozuv','📜 Tarix'],['➕ Matematika','📊 Reyting'],['👤 Profil']]).resize()});
            } catch {}
        }));
        if (i+chunkSize < tour.participants.length) await new Promise(r => setTimeout(r,1000));
    }
    db.tournament.isActive = false;
    saveDb(db);
    return ctx.replyWithHTML(`✅ Natijalar ${tour.participants.length} ta foydalanuvchiga yuborildi!\n\n${rankingMsg}`);
}

// ============================================================
// MIDDLEWARLAR
// ============================================================
bot.use((new LocalSession({ database: PATHS.session })).middleware());
bot.use(async (ctx, next) => {
    const db = getDb();
    if (db.settings?.isMaintenance && ctx.from?.id !== ADMIN_ID)
        return ctx.reply('🛠 Botda texnik ishlar olib borilmoqda. Tez orada qaytamiz!');
    if (ctx.from?.id && ctx.from.id !== ADMIN_ID) {
        const blocked = getBlocked();
        if (blocked.includes(ctx.from.id)) {
            return ctx.reply('🚫 Siz botdan bloklangansiz. Admin bilan bog\'laning.').catch(() => {});
        }
    }
    return next();
});
bot.use(async (ctx, next) => {
    if (!ctx.from?.id || isAdmin(ctx.from.id)) return next();
    const blocked = getBlocked();
    if (blocked.includes(ctx.from.id) || blocked.includes(String(ctx.from.id))) return ctx.reply('🚫 Siz botdan bloklangansiz. Admin tomonidan bloklangansiz. To\'g\'ri foydalanish uchun botdan to\'g\'ri maqsadda foydalaning.');
    return next();
});
// ── Session faollik vaqtini belgilash ────────────────────────
bot.use(async (ctx, next) => {
    if (ctx.session && ctx.from?.id) {
        ctx.session._lastActivity = Date.now();
    }
    if (ctx.from?.id) stats.touch(ctx.from.id);
    return next();
});
// ── Til: kirill tanlaganlarga barcha xabarlar kirillda; rus/kirill tugmalar asl nomiga qaytariladi ──
bot.use(async (ctx, next) => {
    if (ctx.message?.text) ctx.message.text = i18n.canonButton(ctx.message.text);
    const lang = ctx.from?.id ? getDb().users[ctx.from.id]?.lang : null;
    if (lang === 'uzc') ctx.telegram = i18n.wrapTelegram(ctx.telegram);
    return next();
});
// ── Majburiy obuna: ro'yxatdan o'tgan va kamida 1 ta test/takrorlash qilganlardan so'raladi ──
bot.use(async (ctx, next) => {
    if (ctx.message?.text?.startsWith('/start')) return next();
    if (ctx.callbackQuery) return next();
    if (!ctx.from?.id || isAdmin(ctx.from.id)) return next();
    const u = getDb().users[ctx.from.id];
    if (!u?.isRegistered || !((u.totalTests || 0) >= 1 || study.streakOf(ctx.from.id) > 0 || u.subscribeAsked)) return next();
    try {
        const subscribed = await checkSubscription(ctx);
        if (!subscribed) {
            const keyboard = await getSubKeyboard(ctx);
            return ctx.reply('⚠️ Botdan foydalanishni davom ettirish uchun quyidagi kanallarga obuna bo\'ling!', keyboard).catch(()=>{});
        }
    } catch (err) { console.error('[Sub check]', err.message); }
    return next();
});

// ============================================================
// RO'YXATDAN O'TISH, YODLASH, GURUHLAR (lib/onboarding.js, lib/study.js)
// ============================================================
// Savollar banki (hash bo'yicha takrorlarsiz) va testlar kutubxonasi (tests / user_tests / files)
const bank = require('./lib/questionBank').createBank(DATA_DIR);
const library = require('./lib/library').createLibrary({ DATA_DIR, bank, readJSON, writeJSON });

// 📨 Admin forward qilgan CardXabar xabari (userbot zaxirasi) — ro'yxatdan o'tish handlerlaridan oldin
bot.on('message', (ctx, next) => payments.forwardHandler(ctx, next));
const onboarding = require('./lib/onboarding')(bot, {
    DATA_DIR, getDb, saveDb, getConfig, saveConfig, ADMIN_ID, esc: escapeHTML, readJSON, writeJSON,
    showMainMenu: (ctx) => showSubjectMenu(ctx),
    onRegistered: (ctx, u) => onUserRegistered(ctx, u),
});
// ⭐ Premium va to'lovlar (noyob summa, userbot, chek skrinshoti)
const payments = require('./lib/payments')(bot, {
    DATA_DIR, getDb, saveDb, getSettings, saveSettings, readJSON, writeJSON, ADMIN_ID, esc: escapeHTML, library,
    giveVip: (id, days, opts) => adminPanel.giveVip(id, days, opts), getVipUsers: () => vipUsers,
});
// 💳 Userbot (CardXabar): admin /userbot → QR → avto-tasdiq. Buyruq/parol handlerlari erta ro'yxatdan o'tadi
const userbot = require('./lib/userbot').createUserbot({
    bot, ADMIN_ID, DATA_DIR, esc: escapeHTML, onBankMessage: (text, id) => payments.handleBankMessage(text, id),
});
const study = require('./lib/study')(bot, {
    DATA_DIR, getDb, saveDb, esc: escapeHTML, ADMIN_ID, isAdmin,
    isPremium: (id) => isAdmin(Number(id)) || payments.isPremium(id), premiumUntil: (id) => payments.premiumUntil(id),
    freeCount: () => payments.settings().freeQuestions, library, bank, readJSON, writeJSON, onboarding,
    getLeaderboard, runQuiz, getHandleExplanation: () => uploadFeature.handleExplanation, extraMenuRows,
    onVerifiedCorrect: (uid, q) => leaderboard.award(uid, q._id || bank.hashOf(q.q, q.options)),
    webAppUrl: (p) => { const base = publicUrl(); return base.startsWith('https://') ? base + p : null; },
});

// 🏆 Reyting WebApp (public/leaderboard) va uning API'si: /api/leaderboard (Telegram initData bilan)
function publicUrl() {
    const raw = process.env.PUBLIC_URL || process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL
        || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : '') || process.env.RAILWAY_STATIC_URL || '';
    return raw ? (raw.startsWith('http') ? raw : `https://${raw}`).replace(/\/$/, '') : '';
}
const leaderboard = require('./lib/leaderboard').createLeaderboard({
    DATA_DIR, BOT_TOKEN, getDb, saveDb, readJSON, writeJSON, onboarding, getStudy: () => study,
    isPremium: (id) => payments.isPremium(id),
});
app.use('/api/leaderboard', leaderboard.router);
bot.hears(i18n.t('uz', 'btn_premium'), (ctx) => payments.showPremium(ctx));

// Tayyor fan (Kompyuter tarmoqlari) kutubxonadagi test sifatida — har bir talaba kabinetida, yuklash hisoblanmaydi
const BUILTIN_TEST_ID = 'kt';
function ensureBuiltinTest() {
    const src = SUBJECTS.kompyuter_tarmoqlari;
    if (!src?.questions?.length) return;
    const questions = src.questions.filter((q) => q?.q && Array.isArray(q.options)).map((q) => ({ q: q.q, options: q.options, correct: q.options.indexOf(q.a) >= 0 ? q.options.indexOf(q.a) : null }));
    const t = library.getTest(BUILTIN_TEST_ID);
    if (!t) library.createTest({ id: BUILTIN_TEST_ID, ownerId: null, title: src.name || 'Kompyuter tarmoqlari', questions, builtin: true });
    else library.addToTest(BUILTIN_TEST_ID, questions);
}
function linkBuiltin(uid) {
    const db = getDb(); const u = db.users[uid];
    if (!u || u.builtinLinked) return;
    library.link(uid, BUILTIN_TEST_ID, { freeCount: payments.settings().freeQuestions });
    u.builtinLinked = true; saveDb(db);
}

// Tugatgan test/takrorlashdan keyin: kanal obunasi bir marta eslatiladi
function extraMenuRows(ctx) {
    const db = getDb();
    const u = db.users[ctx.from.id] || {};
    const rows = [];
    if (db.tournament?.isActive && !u.tourFinished) rows.push(['🏆 Xalqaro test musobaqa']);
    if (db.settings?.turboMode) rows.push(['🚀 TURBO YODLASH']);
    return rows;
}

// Ro'yxatdan o'tish tugaganda: statistika, eslatma, referral bonusi
// Universitetida umumiy testlar soni (tayyor fanlarsiz)
function universityTestCount(key) {
    if (!key) return 0;
    return library.allTests().filter((t) => !t.builtin && !t.isPrivate && t.univKey === key).length;
}
// Universitetida birinchi bo'lib umumiy test yuklagan talabaga bepul Premium (bir marta)
async function rewardFirstUniversityTest(ctx, uid, t) {
    const db = getDb(); const u = db.users[uid];
    const s = payments.settings();
    if (!u || u.firstUnivUploadRewarded || !(s.firstUploadPremiumDays > 0)) return;
    const key = onboarding.univKeyOf(u);
    const others = library.allTests().filter((x) => x.id !== t.id && !x.builtin && !x.isPrivate && x.univKey === key);
    const answered = library.questionsOf(t.id).filter((q) => q.a).length;
    if (!key || others.length || answered < s.firstUploadMinQuestions) return;
    u.firstUnivUploadRewarded = true; saveDb(db);
    await adminPanel.giveVip(uid, s.firstUploadPremiumDays, { notify: false }).catch(() => {});
    await ctx.replyWithHTML(`🎁 <b>Rahmat!</b> Siz universitetingiz uchun birinchi umumiy testni yukladingiz.\n⭐ Sizga <b>${s.firstUploadPremiumDays} kun bepul Premium</b> berildi!`).catch(() => {});
}

async function onUserRegistered(ctx, cu) {
    const userId = ctx.from.id;
    stats.newUser();
    linkBuiltin(userId);
    // Universitetida testlar kam bo'lsa — birinchi bo'lib yuklashga taklif (bepul Premium)
    const days = payments.settings().firstUploadPremiumDays;
    if (universityTestCount(onboarding.univKeyOf(cu)) < 3) {
        await ctx.replyWithHTML(
            `📚 <b>Universitetingiz uchun hali testlar kam.</b>\n\nBirinchi bo'lib test yuklang va universitetingiz talabalari bilan ulashing${days > 0 ? ` — sizga <b>${days} kun bepul Premium</b> 🎁` : ''}.`,
            Markup.inlineKeyboard([[Markup.button.callback('📤 Test yuklash', 'up:intro')]]),
        ).catch(() => {});
    }
    if (!(cu.referralBonusPending && cu.referredBy)) return;
    const REFERRAL_BONUS = 50;
    const REFERRAL_VIP_MILESTONE = 20;
    const refId = cu.referredBy;
    const db2 = getDb();
    if (!db2.users[refId]) return;
    db2.users[refId].score = (db2.users[refId].score || 0) + REFERRAL_BONUS;
    db2.users[refId].referralCount = (db2.users[refId].referralCount || 0) + 1;
    if (db2.users[userId]) db2.users[userId].referralBonusPending = false;
    const refCount = db2.users[refId].referralCount;
    saveDb(db2);
    await ctx.telegram.sendMessage(refId,
        `🎉 <b>Do'stingiz ro'yxatdan o'tdi!</b>\n\n👥 Taklif qilganlaringiz soni: <b>${refCount} ta</b>\n🏆 Sizga <b>+${REFERRAL_BONUS} ball</b> berildi! 🎁\n\n${refCount < REFERRAL_VIP_MILESTONE ? `⭐ <b>${REFERRAL_VIP_MILESTONE - refCount} ta</b> do'st yana taklif qilsangiz — <b>1 oylik VIP</b> sovg'a!` : ''}`,
        {parse_mode:'HTML'}
    ).catch(()=>{});
    if (refCount >= REFERRAL_VIP_MILESTONE && !db2.users[refId].referralVipGiven) {
        const db3 = getDb();
        if (db3.users[refId]) { db3.users[refId].referralVipGiven = true; saveDb(db3); }
        await adminPanel.giveVip(refId, 30, { notify: false }).catch(()=>{});
        const vipEnd2 = getDb().users[refId]?.vipEnd || Date.now() + 30 * 24 * 60 * 60 * 1000;
        await ctx.telegram.sendMessage(refId,
            `🏆 <b>TABRIKLAYMIZ!</b>\n\n🎊 Siz <b>${REFERRAL_VIP_MILESTONE} ta do'st</b> taklif qildingiz!\n\n💎 Sizga <b>1 OYLIK VIP</b> sovg'a berildi!\n📅 Amal qilish muddati: <b>${new Date(vipEnd2).toLocaleDateString('ru-RU')}</b> gacha`,
            {parse_mode:'HTML'}
        ).catch(()=>{});
    }
}

// ============================================================
// /start
// ============================================================
bot.start(async (ctx) => {
    // Referral: /start ref_12345
    const startPayload = ctx.startPayload || '';
    if (startPayload.startsWith('ref_')) {
        const referrerId = parseInt(startPayload.replace('ref_', ''));
        const db = getDb();
        const userId = ctx.from.id;
        if (referrerId && referrerId !== userId && !db.users[userId]?.isRegistered && !db.users[userId]?.referredBy) {
            db.users[userId] ||= { id: userId, score: 0, totalTests: 0, isRegistered: false };
            db.users[userId].referredBy = referrerId;
            db.users[userId].referralBonusPending = true;
            saveDb(db);
        }
    }
    return onboarding.handleStart(ctx);
});

bot.command('admin', (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.reply("❌ Ruxsat yo'q!");
    return ctx.reply('🛠 <b>Admin Panel</b>\n\n🖥 Web panel uchun: /panel', {parse_mode:'HTML', ...adminMainKeyboard(getDb())});
});

// ============================================================
// CALLBACK QUERY HANDLERLARI
// ============================================================
bot.action('check_sub', async (ctx) => {
    // Avval majburiy kanallarni jonli tekshiramiz
    const verifyOk = await checkVerifyChannels(ctx);
    if (verifyOk) {
        // "Tekshirish" bosildi — majburiy emas (link) kanallarni tasdiqlangan deb belgilaymiz
        const sig = linkChannelsSignature(getRequiredChannels());
        if (ctx.session) ctx.session.channelsAck = sig;
        await ctx.answerCbQuery('✅ Rahmat!'); await ctx.deleteMessage().catch(()=>{}); return showSubjectMenu(ctx);
    }
    const keyboard = await getSubKeyboard(ctx);
    await ctx.answerCbQuery("❌ Hali ham obuna bo'lmadingiz!", {show_alert:true});
    return ctx.editMessageReplyMarkup(keyboard.reply_markup).catch(()=>{});
});

bot.action(/^ans_(\d+)$/, async (ctx) => {
    const s = ctx.session;
    const userId = ctx.from.id;
    if (!s?.activeList || s.index === undefined || !s.activeList[s.index]) {
        if (timers[userId]) clearTimeout(timers[userId]);
        await ctx.answerCbQuery('⚠️ Sessiya tugagan.').catch(()=>{});
        return ctx.reply('⚠️ Sessiya tugagan. /start bosing.');
    }
    if (s.awaitNext) return ctx.answerCbQuery().catch(()=>{});
    if (timers[userId]) clearTimeout(timers[userId]);
    const selIdx = parseInt(ctx.match[1]);
    const currentQ = s.activeList[s.index];

    const normalize = str => (str || '').replace(/^[A-F]\)\s*/i, '').trim();

    try {
        const userAnswer = s.currentOptions[selIdx];
        const correct = normalize(userAnswer) === normalize(currentQ.a);
        // Progress: har bir javob qayd etiladi (Mening testlarim → %)
        study.record(userId, currentQ._sk || s.currentSubject, currentQ, correct);
        if (correct) {
            leaderboard.award(userId, currentQ._id || bank.hashOf(currentQ.q, currentQ.options));
            s.score++;
            await ctx.answerCbQuery("✅ To'g'ri!");
            s.index++;
            return sendQuestion(ctx, false);
        }
        s.wrongs.push({...currentQ, userAnswer});
        // Xato: ekranda ogohlantirish oynasi (to'g'ri javob bilan), keyin darhol keyingi savol
        const labels = ['A','B','C','D','E','F'];
        const ci = s.currentOptions.findIndex(opt => normalize(opt) === normalize(currentQ.a));
        await ctx.answerCbQuery(`❌ Noto'g'ri!\nTo'g'ri: ${labels[ci] || '?'}) ${normalize(currentQ.a)}`.slice(0, 200), { show_alert: true }).catch(()=>{});
        s.index++;
        return sendQuestion(ctx, false);
    } catch (err) { console.error('[ans]', err.message); await ctx.answerCbQuery('Xatolik.').catch(()=>{}); }
});

bot.action('next_q', async (ctx) => {
    const s = ctx.session;
    await ctx.answerCbQuery().catch(()=>{});
    if (!s?.awaitNext || !s.activeList) return;
    s.awaitNext = false;
    s.index++;
    return sendQuestion(ctx, !!ctx.callbackQuery.message?.photo);
});

bot.action('next_turbo_q', async (ctx) => { if (ctx.session?.isTurbo) { ctx.session.index++; return sendQuestion(ctx, true); } await ctx.answerCbQuery(); });
bot.action('stop_test', (ctx) => { if (timers[ctx.from.id]) clearTimeout(timers[ctx.from.id]); ctx.session.index = 999; return showSubjectMenu(ctx); });

bot.action('report_q', async (ctx) => {
    await ctx.answerCbQuery('✅ Xabar adminga yuborildi!');
    const s = ctx.session;
    const qData = s.activeList?.[s.index];
    if (!qData) return;
    const userId = ctx.from.id;
    const db = getDb(); 
    const userName = db.users[userId]?.name || ctx.from.first_name || 'Foydalanuvchi';
    const falseCount = db.users[userId]?.falseReportCount || 0;
    adminPanel.recordReport({ userId, userName, subject: s.currentSubject || null, q: qData.q, a: qData.a, options: qData.options });
    study.reportQuestion(userId, qData._sk || s.currentSubject, qData); // 3 xil shikoyat → savol vaqtincha yashiriladi
    const msg = `⚠️ <b>XATO SAVOL XABARI</b>\n\n👤 Foydalanuvchi: <b>${escapeHTML(userName)}</b>\n🆔 ID: <code>${userId}</code>\n📚 Fan: <b>${escapeHTML(s.currentSubject||"Noma'lum")}</b>\n⚠️ Noto'g'ri shikoyatlar: <b>${falseCount} ta</b>\n\n❓ Savol: ${escapeHTML(qData.q)}\n✅ To'g'ri javob: <b>${escapeHTML(qData.a)}</b>`;
    await ctx.telegram.sendMessage(ADMIN_ID, msg, {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([
            [Markup.button.callback('✅ To\'g\'ri shikoyat', `rpt_ok_${userId}`),
             Markup.button.callback('❌ Jarima ber', `rpt_fine_${userId}`)],
        ])
    }).catch(()=>{});
});

bot.action(/^rpt_ok_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    adminPanel.closeReportsOf(ctx.match[1], 'resolved');
    await ctx.answerCbQuery('✅ Shikoyat to\'g\'ri deb belgilandi');
    await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});
});

bot.action(/^rpt_fine_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const targetId = parseInt(ctx.match[1]);
    const db = getDb();
    const user = db.users[targetId];
    if (!user) { await ctx.answerCbQuery('Foydalanuvchi topilmadi!'); return; }
    adminPanel.closeReportsOf(targetId, 'fined');
    const falseCount = (user.falseReportCount || 0) + 1;
    user.falseReportCount = falseCount;
    const fine = falseCount === 1 ? 100 : falseCount === 2 ? 200 : 300;
    const before = parseFloat(user.score || 0);
    user.score = Math.max(0, before - fine);
    saveDb(db);
    await ctx.answerCbQuery(`❌ -${fine} ball jarima berildi!`);
    await ctx.editMessageReplyMarkup({inline_keyboard:[]}).catch(()=>{});
    await ctx.editMessageText(
        ctx.callbackQuery.message.text + `\n\n❌ <b>Jarima berildi: -${fine} ball</b> (${falseCount}-marta)`,
        {parse_mode:'HTML'}
    ).catch(()=>{});
    await ctx.telegram.sendMessage(targetId,
        `🚫 <b>JARIMA!</b>\n\n` +
        `❗️ Aslida bu savol <b>to'g'ri edi</b>.\n` +
        `O'yin qilganingiz uchun hisobingizdan <b>-${fine} ball</b> yechildi.\n\n` +
        `📊 Oldingi ball: <b>${before.toFixed(1)}</b>\n` +
        `📉 Yangi ball: <b>${user.score.toFixed(1)}</b>\n\n` +
        `⚠️ Bunday harakatni qaytarishdan saqlaning!`,
        {parse_mode:'HTML'}
    ).catch(()=>{});
});

bot.action('retry_wrongs', async (ctx) => {
    await ctx.answerCbQuery();
    const s = ctx.session;
    const wrongs = s.lastWrongs || s.wrongs || [];
    if (!wrongs.length) return ctx.reply("❌ Qayta ishlash uchun xato savollar yo'q.");
    s.activeList = wrongs.map(w => ({ q: w.q, options: w.options, a: w.a, image: w.image }));
    s.index = 0; s.score = 0; s.wrongs = []; s.lastWrongs = [];
    s.currentSubject = s.currentSubject || 'retry';
    await ctx.replyWithHTML(`🔁 <b>Xatolardan qayta test boshlandi!</b>\n📝 Jami: <b>${s.activeList.length} ta</b> savol`);
    return sendQuestion(ctx, true);
});

bot.action('show_explanation', async (ctx) => {
    // Tayyor izoh bo'lmasa AI yozadi va keshlaydi (lib/uploadFeature.js → handleExplanation)
    try { return await uploadFeature.handleExplanation(ctx); }
    catch (err) { console.error('[explain]', err.message); return ctx.answerCbQuery('Xatolik.').catch(()=>{}); }
});

bot.action('buy_vip', async (ctx) => {
    await ctx.answerCbQuery().catch(() => {});
    return payments.showPremium(ctx);
    ctx.session.waitingForReceipt = true;
    const cfg = getConfig();
    const price = (cfg.vipPrice || 10000).toLocaleString('uz-UZ');
    return ctx.replyWithHTML(`💎 <b>VIP STATUS SOTIB OLISH</b>\n\n💰 Summa: <b>${price} so'm</b>`);
});

bot.action(/^approve_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const targetId = parseInt(ctx.match[1]);
    const out = await adminPanel.decidePayment({ userId: targetId, approve: true, by: ctx.from.id });
    await ctx.answerCbQuery('✅ Tasdiqlandi').catch(()=>{});
    const fmt = ts => new Date(ts).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'});
    if (out.already) return ctx.editMessageCaption(`ℹ️ Bu to'lov allaqachon ko'rib chiqilgan (${out.payment.status === 'approved' ? 'tasdiqlangan' : 'rad etilgan'}).`).catch(()=>{});
    return ctx.editMessageCaption(`✅ <b>Tasdiqlandi:</b> ${fmt(Date.now())} dan ${fmt(out.vipEnd)} gacha.`,{parse_mode:'HTML'}).catch(()=>{});
});
bot.action(/^reject_vip_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const targetId = parseInt(ctx.match[1]);
    const out = await adminPanel.decidePayment({ userId: targetId, approve: false, fake: true, by: ctx.from.id });
    await ctx.answerCbQuery('Rad etildi').catch(()=>{});
    if (out.already) return ctx.editMessageCaption("ℹ️ Bu to'lov allaqachon ko'rib chiqilgan.").catch(()=>{});
    if (out.autoBlocked) {
        await ctx.editMessageCaption(`❌ To'lov rad etildi. Foydalanuvchi (ID: ${targetId}) avtomatik bloklandi.`).catch(()=>{});
        return ctx.reply(`🚫 ID <code>${targetId}</code> 3 marta soxta chek yuborgani uchun avtomatik bloklandi.`, {parse_mode:'HTML'});
    }
    return ctx.editMessageCaption(`❌ To'lov rad etildi. Foydalanuvchiga ogohlantirish yuborildi (${out.fakeCount}/3).`).catch(()=>{});
});

bot.action('confirm_tour', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const db = getDb();
    const s = ctx.session;
    if (tourDeadlineTimer) { clearTimeout(tourDeadlineTimer); tourDeadlineTimer = null; }
    Object.keys(db.users).forEach(id => { db.users[id].tourScore = 0; db.users[id].tourFinished = false; });
    db.tournament = { isActive:true, started:false, startedAt:null, deadlineTime:null, date:s.tourDate, time:s.tourTime, count:parseInt(s.tourCount), participants:[], questions:prepareTournamentQuestions(parseInt(s.tourCount)) };
    saveDb(db);
    await ctx.answerCbQuery("✅ Musobaqa e'lon qilindi!");
    await ctx.editMessageText(`✅ <b>Musobaqa e'lon qilindi!</b>\n\n📅 ${s.tourDate}\n🕒 ${s.tourTime}\n📝 ${s.tourCount} ta savol\n\nFoydalanuvchilarga xabar yuborilmoqda...`,{parse_mode:'HTML'});
    for (const uid of Object.keys(db.users)) {
        await ctx.telegram.sendMessage(uid,`📣 <b>YANGI MUSOBAQA!</b>\n\n📅 Sana: <b>${s.tourDate}</b>\n🕒 Vaqt: <b>${s.tourTime}</b>\n📝 Savollar: <b>${s.tourCount} ta</b>\n\nQatnashish uchun tugmani bosing:`,{parse_mode:'HTML',...Markup.keyboard([["🏆 Musobaqaga o'tish"]]).resize()}).catch(()=>{});
    }
    s.adminStep = null;
    await ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('reject_tour', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const db = getDb();
    if (db.tournament) { db.tournament.isActive = false; db.tournament.participants = []; saveDb(db); }
    ctx.session.adminStep = null;
    await ctx.answerCbQuery('Musobaqa bekor qilindi');
    await ctx.editMessageText("❌ <b>Musobaqa yaratish bekor qilindi.</b>",{parse_mode:'HTML'});
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('confirm_block', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const s = ctx.session;
    const blockId = s.pendingBlockId;
    const blockName = s.pendingBlockName || `ID: ${blockId}`;
    s.pendingBlockId = null; s.pendingBlockName = null;
    if (!blockId) return ctx.answerCbQuery('Xatolik');
    const blocked = getBlocked();
    const db = getDb();
    if (!blocked.includes(blockId)) blocked.push(blockId);
    saveBlocked(blocked);
    await ctx.answerCbQuery('✅ Bloklandi!');
    await ctx.editMessageText(`🚫 <b>${escapeHTML(blockName)}</b> (ID: <code>${blockId}</code>) bloklandi.`, {parse_mode:'HTML'});
    // Notify blocked user
    await ctx.telegram.sendMessage(blockId, `🚫 <b>${escapeHTML(blockName)}</b> bloklandi. Noqulay foydalangani uchun botdan to'g\'ri maqsadda foydalaning.`, {parse_mode:'HTML'}).catch(()=>{});
    // Notify ALL users about the block
    for (const uid of Object.keys(db.users)) {
        if (String(uid) === String(blockId)) continue;
        await ctx.telegram.sendMessage(uid, `⚠️ <b>E'lon:</b> <b>${escapeHTML(blockName)}</b> foydalanuvchi admin tomonidan botdan bloklandi.`, {parse_mode:'HTML'}).catch(()=>{});
    }
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('cancel_block', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    ctx.session.pendingBlockId = null; ctx.session.pendingBlockName = null;
    await ctx.answerCbQuery('Bekor qilindi');
    await ctx.editMessageText('❌ Bloklash bekor qilindi.');
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('join_tour', async (ctx) => {
    const db = getDb();
    const userId = ctx.from.id;
    const tour = db.tournament;
    if (!tour?.isActive) return ctx.answerCbQuery('❌ Musobaqa yakunlangan yoki faol emas.');
    if (tour.participants.includes(userId)) return ctx.answerCbQuery("✅ Siz allaqachon ro'yxatdan o'tgansiz!");
    db.tournament.participants.push(userId);
    saveDb(db);
    return ctx.editMessageText(`🎉 <b>Muvaffaqiyatli ro'yxatdan o'tdingiz!</b>\n\nMusobaqa boshlanish vaqti: <b>${tour.time}</b>.\n🚀 Tayyor turing!`,{parse_mode:'HTML'});
});
bot.action('cancel_join', async (ctx) => ctx.editMessageText("❌ Musobaqada qatnashish rad etildi."));
bot.action('back_to_main', async (ctx) => { try { await ctx.deleteMessage(); } catch {} return showSubjectMenu(ctx); });

bot.action(/^tourans_(\d+)$/, async (ctx) => {
    const s = ctx.session;
    const db = getDb();
    const tour = db.tournament;
    const userId = ctx.from.id;
    if (!s || s.tourIndex === undefined || !tour) return ctx.answerCbQuery('❌ Sessiya topilmadi.');
    if (s.tourEndTime && Date.now() >= s.tourEndTime) {
        clearTourTimers(userId);
        await ctx.answerCbQuery('⏰ Musobaqa vaqti tugadi!', {show_alert:true});
        s.tourIndex = tour.count;
        return sendTourQuestion(ctx, false);
    }
    if (db.users[userId]?.tourFinished) return ctx.answerCbQuery('✅ Musobaqa yakunlangan.');
    if (timers[userId]) { clearTimeout(timers[userId]); delete timers[userId]; }
    const choiceIdx = parseInt(ctx.match[1]);
    const currentQ = tour.questions[s.tourIndex];
    if (!currentQ || !s.currentOptions) return ctx.answerCbQuery();
    const userAnswer = s.currentOptions[choiceIdx];
    if (userAnswer === currentQ.a) { s.tourScore = (s.tourScore||0)+1; await ctx.answerCbQuery("✅ To'g'ri!"); }
    else await ctx.answerCbQuery("❌ Noto'g'ri!");
    s.tourIndex++;
    if (db.users[userId]) { db.users[userId].tourScore = s.tourScore; if (s.tourIndex >= tour.count) db.users[userId].tourFinished = true; saveDb(db); }
    return sendTourQuestion(ctx, false);
});

bot.action('start_actual_tour', async (ctx) => {
    const s = ctx.session;
    const db = getDb();
    const tour = db.tournament;
    const userId = ctx.from.id;
    if (!tour?.isActive) return ctx.answerCbQuery('❌ Musobaqa yakunlangan.',{show_alert:true});
    if (!tour.participants.includes(userId)) return ctx.answerCbQuery("❌ Siz ro'yxatdan o'tmagansiz!",{show_alert:true});
    if (db.users[userId]?.tourFinished) return ctx.answerCbQuery("✅ Siz bu musobaqani yechib bo'lgansiz!",{show_alert:true});
    const deadlineTime = tour.deadlineTime || (Date.now() + tour.count * 30 * 1000);
    const remaining = deadlineTime - Date.now();
    if (remaining <= 2000) return ctx.answerCbQuery('⏰ Musobaqa vaqti tugab ketdi!',{show_alert:true});
    s.tourIndex = 0; s.tourScore = 0;
    s.userName = db.users[userId]?.name || ctx.from.first_name;
    s.tourEndTime = deadlineTime;
    clearTourTimers(userId);
    tourGlobalTimers[userId] = setTimeout(async () => {
        if (!db.users[userId]?.tourFinished) { ctx.session.tourIndex = tour.count; await endTourByTimeout(userId, ctx.telegram); }
    }, remaining + 1000);
    await ctx.answerCbQuery('🚀 Musobaqa boshlandi! Omad!');
    try { await ctx.deleteMessage(); } catch {}
    const remMin = Math.floor(remaining/60000);
    const remSec = Math.floor((remaining%60000)/1000);
    const timeStr = remMin > 0 ? (remSec > 0 ? `${remMin} daqiqa ${remSec} soniya` : `${remMin} daqiqa`) : `${remSec} soniya`;
    await ctx.replyWithHTML(`🚀 <b>Musobaqa boshlandi!</b>\n\n📝 Jami savollar: <b>${tour.count} ta</b>\n⏱ Qolgan vaqt: <b>${timeStr}</b>\n⌛️ Har bir savol uchun: <b>30 soniya</b>\n\n💡 Vaqt tugaganda musobaqa avtomatik yakunlanadi!`);
    return sendTourQuestion(ctx, true);
});
bot.action('stop_tour', async (ctx) => { clearTourTimers(ctx.from.id); try { await ctx.deleteMessage(); } catch {} return showSubjectMenu(ctx); });
bot.action('confirm_clear_rank', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yoq!");
    try {
        // 1. Bot foydalanuvchilari (db.users)
        const db = getDb();
        Object.keys(db.users).forEach(id => {
            db.users[id].score = 0;
            db.users[id].totalTests = 0;
            db.users[id].totalCorrect = 0;
            db.users[id].totalWrong = 0;
            db.users[id].subjects = {};
        });
        saveDb(db);

        // 2. Web foydalanuvchilari (web_users.json)
        const wu = getWebUsers();
        Object.keys(wu).forEach(k => {
            wu[k].score = 0;
            wu[k].totalTests = 0;
            wu[k].totalCorrect = 0;
            wu[k].totalWrong = 0;
            wu[k].subjects = {};
        });
        saveWebUsers(wu);

        // 3. Web scores (web_scores.json)
        const ws = getWebScores();
        Object.keys(ws).forEach(k => {
            ws[k].score = 0;
            ws[k].totalTests = 0;
            ws[k].totalCorrect = 0;
            ws[k].totalWrong = 0;
        });
        saveWebScores(ws);

        const total = Object.keys(db.users).length + Object.keys(wu).length;
        await ctx.editMessageText(`Reyting tozalandi! ${total} ta foydalanuvchi.`);
        ctx.answerCbQuery();
    } catch(err) {
        console.error('[clear_rank]', err.message);
        await ctx.editMessageText('Xatolik: ' + err.message);
        ctx.answerCbQuery();
    }
});
bot.action('cancel_clear', (ctx) => ctx.deleteMessage().catch(()=>{}));
bot.action('confirm_full_restart', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    try {
        const db = getDb();
        Object.keys(db.users).forEach(id => { db.users[id].score = 0; db.users[id].totalTests = 0; db.users[id].tourScore = 0; db.users[id].tourFinished = false; });
        if (!db.settings) db.settings = {};
        db.settings.isMaintenance = false; db.settings.turboMode = false;
        saveDb(db);
        await ctx.editMessageText('✅ Ballar va statistika tozalandi!');
        await ctx.reply('✅ Tizim yangilandi.', adminMainKeyboard(getDb()));
    } catch (err) { console.error('[Restart]', err.message); await ctx.reply('❌ Xatolik yuz berdi.'); }
});
bot.action('cancel_restart', (ctx) => { ctx.deleteMessage().catch(()=>{}); ctx.reply('Bekor qilindi.'); });
bot.action('announce_results', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    try { await ctx.editMessageText('🔄 Natijalar hisoblanmoqda...'); await finalizeTournament(ctx); await ctx.answerCbQuery('✅ Jarayon yakunlandi!'); }
    catch (err) { console.error('[Results]', err.message); await ctx.reply('❌ Natijalarni yuborishda xatolik.'); }
});
bot.action('cancel_action', (ctx) => ctx.deleteMessage().catch(()=>{}));
bot.action('fake_score_self', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    ctx.session.adminStep = 'wait_fake_score_amount_self';
    await ctx.answerCbQuery();
    await ctx.editMessageText(`🎭 <b>O'ZINGIZGA BALL QO'SHISH</b>\n\nQo'shmoqchi bo'lgan ball miqdorini kiriting:`,{parse_mode:'HTML'});
});
bot.action('fake_score_other', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    ctx.session.adminStep = 'wait_fake_score_tgid';
    await ctx.answerCbQuery();
    await ctx.editMessageText(`🎭 <b>BOSHQA FOYDALANUVCHIGA BALL QO'SHISH</b>\n\nFoydalanuvchining Telegram ID sini kiriting:`,{parse_mode:'HTML'});
});
bot.action('cancel_fake_score', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    ctx.session.adminStep = null; ctx.session.fakeScoreTarget = null; ctx.session.fakeScoreUserId = null;
    await ctx.answerCbQuery('Bekor qilindi');
    await ctx.editMessageText("❌ Sohta ball qo'shish bekor qilindi.");
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('tour_add_all', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.isActive) return ctx.answerCbQuery('❌ Musobaqa faol emas!', {show_alert:true});
    await ctx.answerCbQuery('⏳ Qo\'shilmoqda...');
    const allIds = Object.keys(db.users).map(id => parseInt(id)).filter(id => !isNaN(id));
    let added = 0, notified = 0;
    for (const uid of allIds) {
        if (!tour.participants.includes(uid)) { tour.participants.push(uid); added++; }
        try { await bot.telegram.sendMessage(uid,`🏆 <b>MUSOBAQAGA QO'SHILDINGIZ!</b>\n\n📅 ${tour.date||'—'}\n🕒 ${tour.time||'—'}\n📝 ${tour.count||'—'} ta savol\n\n✅ Boshlanish vaqtida xabar keladi!`,{parse_mode:'HTML'}); notified++; } catch {}
    }
    db.tournament = tour; saveDb(db);
    await ctx.editMessageText(`✅ <b>Muvaffaqiyatli!</b>\n\n👥 Jami: ${allIds.length} ta\n➕ Yangi qo'shildi: ${added} ta\n📨 Xabar oldi: ${notified} ta`,{parse_mode:'HTML'});
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('tour_add_vip', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.isActive) return ctx.answerCbQuery('❌ Musobaqa faol emas!', {show_alert:true});
    await ctx.answerCbQuery('⏳ VIP foydalanuvchilar qo\'shilmoqda...');
    const vipIds = Object.entries(db.users).filter(([id,u]) => u.isVip||vipUsers.includes(parseInt(id))).map(([id]) => parseInt(id));
    if (!vipIds.length) return ctx.editMessageText('❌ VIP foydalanuvchilar topilmadi.',{parse_mode:'HTML'});
    let added = 0, notified = 0;
    for (const uid of vipIds) {
        if (!tour.participants.includes(uid)) { tour.participants.push(uid); added++; }
        try { await bot.telegram.sendMessage(uid,`💎 <b>VIP SIFATIDA MUSOBAQAGA QO'SHILDINGIZ!</b>\n\n📅 ${tour.date||'—'} · 🕒 ${tour.time||'—'}\n📝 ${tour.count||'—'} ta savol`,{parse_mode:'HTML'}); notified++; } catch {}
    }
    db.tournament = tour; saveDb(db);
    await ctx.editMessageText(`✅ <b>VIP foydalanuvchilar qo'shildi!</b>\n\n💎 VIP soni: ${vipIds.length}\n➕ Yangi: ${added}\n📨 Xabar: ${notified}`,{parse_mode:'HTML'});
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('tour_add_one', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q!");
    ctx.session.adminStep = 'wait_tour_add_id';
    await ctx.answerCbQuery();
    await ctx.editMessageText("🔍 Musobaqaga qo'shmoqchi bo'lgan foydalanuvchining Telegram ID sini kiriting:",{parse_mode:'HTML'});
});

// ============================================================
// BOT.HEARS — FAN VA TEST
// ============================================================
// bot.hears(['📝 Akademik yozuv','📜 Tarix','➕ Matematika','💻 Dasturlash 1','🧲 Fizika','🇬🇧 Perfect English'], async (ctx) => {
//     const text = ctx.message.text;
//     const s = ctx.session;
//     const db = getDb();
//     const user = db.users[ctx.from.id];
//     if (!user?.isRegistered) return ctx.reply("⚠️ Avval ro'yxatdan o'ting.");
 
//     // ✅ semestr qismini olib tashlaymiz
//     const baseKey = getBaseYonalishKey(user.yonalish);
//     const subjectMap = {
//         'Akademik':'academic',
//         'Tarix':   'history',
//         'Matematika':'math',
//         'Dasturlash':'dasturlash',
//         'Fizika':  'physics',
//         'English': 'english'
//     };
//     const subjectPart = Object.entries(subjectMap).find(([k]) => text.includes(k))?.[1];
//     const finalKey = `${baseKey}_${subjectPart}`;
 
//     if (SUBJECTS[finalKey]?.questions) {
//         s.currentSubject = finalKey;
//         const userU = getDb().users[ctx.from.id];
//         s.userName = (userU?.name && isValidName(userU.name)) ? userU.name : (ctx.from.first_name || 'Talaba');
//         if (s.isTurbo) {
//             const questions = SUBJECTS[finalKey].questions;
//             if (!questions.length) return ctx.reply("Bu fanda savollar yo'q.");
//             s.activeList = shuffle([...questions]); s.index = 0; s.score = 0; s.wrongs = [];
//             return sendQuestion(ctx, true);
//         }
//         return ctx.reply(`Tayyormisiz? (${text})`, Markup.keyboard([["⚡️ Blitz (25)","📝 To'liq test"],['⬅️ Orqaga (Fanlar)']]).resize());
//     } else {
//         return ctx.reply(`⚠️ ${user.yonalish} uchun "${text}" savollari hali yuklanmagan.`);
//     }
// });

// Eski klaviatura tugmalari (oxirgi tanlangan fan bo'yicha)
bot.hears(["⚡️ Blitz (25)","📝 To'liq test"], async (ctx) => {
    const key = ctx.session.currentSubject;
    if (!key || !SUBJECTS[key]) return showSubjectMenu(ctx);
    const src = study.getSource(key, ctx.from.id) || study.getSource('lt_kt', ctx.from.id);
    if (!src?.questions.length) return showSubjectMenu(ctx);
    const list = shuffle(src.questions);
    return runQuiz(ctx, src.key, ctx.message.text.includes('25') ? list.slice(0, 25) : list);
});

// Istalgan savollar ro'yxati bilan test (ulashilgan testlar, xatolar): reytingga ta'sir qilmaydi
async function runQuiz(ctx, key, list) {
    const s = ctx.session;
    const userId = ctx.from.id;
    if (isBotPaidMode && !vipUsers.includes(userId) && !isAdmin(userId)) return ctx.reply("⚠️ Bot hozirda pullik rejimda.", Markup.inlineKeyboard([[Markup.button.callback('💎 VIP sotib olish ✨','buy_vip')]]));
    if (timers[userId]) clearTimeout(timers[userId]);
    const user = getDb().users[userId];
    s.userName = (user?.name && isValidName(user.name)) ? user.name : (ctx.from.first_name || 'Talaba');
    s.isTurbo = false;
    s.currentSubject = key;
    s.personalTestId = key.startsWith('ut_') ? key.slice(3) : null;
    s.activeList = list; s.index = 0; s.score = 0; s.wrongs = [];
    return sendQuestion(ctx, true);
}

// Tayyor fan bo'yicha Blitz / to'liq test (bepul foydalanuvchilar uchun kunlik limit bilan)
async function startBuiltinTest(ctx, key, mode) {
    const s = ctx.session;
    const userId = ctx.from.id;
    s.isTurbo = false;
    s.currentSubject = key;
    s.personalTestId = null;
    if (isBotPaidMode && !vipUsers.includes(userId) && !isAdmin(userId)) return ctx.reply("⚠️ Bot hozirda pullik rejimda.", Markup.inlineKeyboard([[Markup.button.callback('💎 VIP sotib olish ✨','buy_vip')]]));
    const src = study.getSource(key, userId);
    const questions = src?.questions;
    if (!questions?.length) return ctx.reply("Bu fanda savollar yo'q.");

    // ── Kunlik test limiti (VIP va admin uchun cheksiz) ──────────
    const isVipUser = vipUsers.includes(userId) || getDb().users[userId]?.isVip;
    if (!isVipUser && !isAdmin(userId)) {
        const db = getDb();
        const u = db.users[userId] || {};
        const todayStr = new Date().toISOString().slice(0,10); // YYYY-MM-DD
        if (u.dailyTestDate !== todayStr) {
            u.dailyTestDate = todayStr;
            u.dailyTestCount = 0;
        }
        const DAILY_LIMIT = 3;
        if ((u.dailyTestCount || 0) >= DAILY_LIMIT) {
            const cfg2 = getConfig();
            const priceStr = (cfg2.vipPrice || 10000).toLocaleString('uz-UZ');
            return ctx.replyWithHTML(
                `⛔ <b>Kunlik limit tugadi!</b>\n\n📊 Siz bugun <b>${DAILY_LIMIT} ta</b> test yechdingiz.\n\n💎 <b>VIP a'zo</b> bo'lsangiz — <b>cheksiz</b> test yechishingiz mumkin!\n\n✅ VIP afzalliklari:\n• Cheksiz test\n• Javob izohlari\n• Musobaqalarda ustunlik`,
                Markup.inlineKeyboard([[Markup.button.callback(`💎 VIP sotib olish (${priceStr} so'm)`,'buy_vip')]])
            );
        }
        u.dailyTestCount = (u.dailyTestCount || 0) + 1;
        db.users[userId] = u;
        saveDb(db);

        // 5-testdan keyin VIP taklifi
        if (u.dailyTestCount === DAILY_LIMIT) {
            await ctx.replyWithHTML(
                `🎉 <b>Zo'r! Bu bugungi ${DAILY_LIMIT}-testingiz!</b>\n\n⚠️ Bugungi bepul testlaringiz shu bilan tugadi.\n\n💎 <b>VIP a'zo</b> bo'ling va <b>cheksiz</b> test yeching!\n💰 Narxi: atigi <b>10 000 so'm/oy</b>`,
                Markup.inlineKeyboard([[Markup.button.callback("💎 VIP bo'lish",'buy_vip')]])
            );
        }
    }
    // ──────────────────────────────────────────────────────────────

    const user = getDb().users[userId];
    s.userName = (user?.name && isValidName(user.name)) ? user.name : (ctx.from.first_name || 'Talaba');
    s.activeList = mode === 'blitz' ? shuffle(questions).slice(0,25) : shuffle(questions);
    s.index = 0; s.score = 0; s.wrongs = [];
    return sendQuestion(ctx, true);
}

bot.hears('📊 Reyting', async (ctx) => ctx.replyWithHTML(getLeaderboard(ctx.from.id)));
bot.hears('🚀 TURBO YODLASH', (ctx) => study.showSubjects(ctx));
bot.hears(['👤 Profil','👤 Profilim'], async (ctx) => showProfile(ctx));
bot.hears(['⬅️ Orqaga (Fanlar)'], (ctx) => showSubjectMenu(ctx));
bot.hears('⚙️ Sozlamalar', (ctx) => ctx.reply('Sozlamalar:', Markup.keyboard([["📝 Ismni o'zgartirish"],["🎓 Yo'nalishni qayta tanlash"],['⬅️ Orqaga (Fanlar)']]).resize()));
bot.hears("📝 Ismni o'zgartirish", (ctx) => { const db=getDb(); if(!db.users[ctx.from.id])return; db.users[ctx.from.id].step='edit_name'; saveDb(db); return ctx.reply('Yangi ismingizni kiriting:'); });
bot.hears("📅 Semestrni o'zgartirish", (ctx) => showSubjectMenu(ctx));
bot.hears('⬅️ Orqaga (Sozlamalar)', (ctx) => ctx.reply('Sozlamalar:', Markup.keyboard([["📝 Ismni o'zgartirish"],["🎓 Yo'nalishni qayta tanlash"],['⬅️ Orqaga (Fanlar)']]).resize()));
bot.hears("🎓 Yo'nalishni qayta tanlash", (ctx) => onboarding.restartUniversity(ctx));

// ─── ADMIN HANDLERLARI ─────────────────────────────────────
bot.hears('📈 Bot statistikasi', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb();
    const entries = Object.entries(db.users||{});
    await ctx.replyWithHTML(`📊 <b>BOT STATISTIKASI</b>\n\n👥 Jami foydalanuvchilar: <b>${entries.length} ta</b>`);
    let report = '🆔 <b>Foydalanuvchilar:</b>\n';
    for (let i = 0; i < entries.length; i++) {
        const [id, data] = entries[i];
        const displayName = (data.name && isValidName(data.name)) ? escapeHTML(data.name) : '❓ Ismsiz';
        const line = `${i+1}. 👤 ${displayName} | ID: <code>${id}</code>\n`;
        if ((report+line).length > 4000) { await ctx.replyWithHTML(report); report = ''; }
        report += line;
    }
    if (report) await ctx.replyWithHTML(report, Markup.keyboard([["🗑 Foydalanuvchini o'chirish"],['⬅️ Orqaga']]).resize());
});
bot.hears('💰 Pullik versiya', (ctx) => {
    if(!isAdmin(ctx.from.id)) return;
    isBotPaidMode = true;
    const s = getSettings(); s.isPaidMode = true; saveSettings(s); botSettings.isPaidMode = true;
    return ctx.reply("✅ Bot PULLIK REJIMGA o'tkazildi.\n💎 Faqat VIP foydalanuvchilar ishlatishi mumkin.");
});
bot.hears('🆓 Bepul versiya', (ctx) => {
    if(!isAdmin(ctx.from.id)) return;
    isBotPaidMode = false;
    const s = getSettings(); s.isPaidMode = false; saveSettings(s); botSettings.isPaidMode = false;
    return ctx.reply("✅ Bot BEPUL REJIMGA o'tkazildi.\n👥 Barcha foydalanuvchilar ishlatishi mumkin.");
});
bot.hears(["🛑 Botni To'xtatish",'🟢 Botni Yoqish'], async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb(); if(!db.settings) db.settings={};
    db.settings.isMaintenance = ctx.message.text.includes("To'xtatish"); saveDb(db);
    return ctx.reply(db.settings.isMaintenance ? "🔴 Bot hamma uchun to'xtatildi!" : '🟢 Bot qayta yoqildi!', adminMainKeyboard(db));
});
bot.hears(['🚀 Turbo (Yoqish)',"🚀 Turbo (O'chirish)"], async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb(); if(!db.settings) db.settings={};
    db.settings.turboMode = ctx.message.text.includes('Yoqish'); saveDb(db);
    await ctx.reply(db.settings.turboMode ? '🚀 TURBO REJIM YOQILDI!' : "🚀 Turbo rejim o'chirildi.");
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(db));
});
bot.hears("🎭 Sohta ball qo'shish", async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    return ctx.replyWithHTML(`🎭 <b>SOHTA BALL QO'SHISH</b>\n\nKimga ball qo'shmoqchisiz?`, Markup.inlineKeyboard([
        [Markup.button.callback('🟡 O\'zimga','fake_score_self')],
        [Markup.button.callback('🔵 Boshqa foydalanuvchiga','fake_score_other')],
        [Markup.button.callback('🔴 Bekor qilish','cancel_fake_score')],
    ]));
});
bot.hears('👥 Musobaqani boshqarish', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.isActive) return ctx.replyWithHTML(`👥 <b>MUSOBAQANI BOSHQARISH</b>\n\n❌ Hozircha faol musobaqa yo'q.`, adminMainKeyboard(db));
    const totalUsers = Object.keys(db.users).length;
    const joined = tour.participants?.length || 0;
    const vipCount = Object.values(db.users).filter(u => u.isVip || vipUsers.includes(parseInt(u.id||0))).length;
    return ctx.replyWithHTML(`👥 <b>MUSOBAQANI BOSHQARISH</b>\n\n📅 ${tour.date||'—'}\n🕒 ${tour.time||'—'}\n📝 ${tour.count||'—'} ta savol\n_________________________\n\n👥 Jami: <b>${totalUsers} ta</b>\n✅ Qo'shilganlar: <b>${joined} ta</b>\n💎 VIP: <b>${vipCount} ta</b>\n\nKimni qo'shmoqchisiz?`,
        Markup.inlineKeyboard([
            [Markup.button.callback(`👥 Barcha foydalanuvchilar (${totalUsers} ta)`,'tour_add_all')],
            [Markup.button.callback(`💎 Faqat VIP (${vipCount} ta)`,'tour_add_vip')],
            [Markup.button.callback("🔍 Bitta ID bo'yicha",'tour_add_one')],
            [Markup.button.callback('🔴 Bekor qilish','cancel_action')],
        ])
    );
});
bot.hears('🟢 Yoqish', (ctx) => { if(!isAdmin(ctx.from.id))return; const db=getDb(); if(!db.tournament) db.tournament={isActive:false,participants:[],results:{}}; db.tournament.isActive=true; db.tournament.results={}; saveDb(db); return ctx.reply("✅ Musobaqa rejimi yoqildi!"); });
bot.hears("🔴 O'chirish", (ctx) => { if(!isAdmin(ctx.from.id))return; const db=getDb(); if(db.tournament){db.tournament.isActive=false;saveDb(db);} return ctx.reply("🛑 Musobaqa o'chirildi."); });
bot.hears('📢 Musobaqa natijalari', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    return ctx.reply("Natijalarni hisoblab e'lon qilishni tasdiqlaysizmi?", Markup.inlineKeyboard([[Markup.button.callback('🟢 Tasdiqlash va e\'lon qilish','announce_results')],[Markup.button.callback('🔴 Bekor qilish','cancel_action')]]));
});
bot.hears('🚀 Musobaqani start berish', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.isActive) return ctx.reply("❌ Faol musobaqa belgilanmagan!");
    if (!tour.participants.length) return ctx.reply("❌ Musobaqada hech kim ro'yxatdan o'tmagan.");
    let sent = 0;
    for (const uid of tour.participants) {
        try { await ctx.telegram.sendMessage(uid,'🔔 <b>MUSOBAQA BOSHLANDI!</b>\n\nAdmin tomonidan start berildi. Pastdagi tugmani bosing:',{parse_mode:'HTML',...Markup.inlineKeyboard([[Markup.button.callback('🏁 TESTNI BOSHLASH ▶️','start_actual_tour')]])}); sent++; } catch {}
    }
    return ctx.reply(`🚀 Musobaqa ${sent} ta ishtirokchiga yuborildi!`);
});
bot.hears('🏆 Xalqaro test musobaqa', async (ctx) => {
    const db = getDb();
    const tour = db.tournament;
    const userId = ctx.from.id;
    if (!tour?.isActive) return ctx.reply("❌ Hozircha faol musobaqa yo'q. Admin e'lonini kuting.");
    const totalSec = tour.count * 30;
    const [sh,sm] = tour.time.split(':').map(Number);
    let endMin = sm + Math.floor(totalSec/60);
    const endHour = (sh + Math.floor(endMin/60)) % 24; endMin = endMin % 60;
    const endTimeStr = `${String(endHour).padStart(2,'0')}:${String(endMin).padStart(2,'0')}`;
    const durationStr = totalSec >= 60 ? `${Math.floor(totalSec/60)} daqiqa` : `${totalSec} soniya`;
    const isJoined = tour.participants.includes(userId);
    const info = `🏆 <b>XALQARO TEST MUSOBAQA</b>\n\n📅 <b>Sana:</b> ${tour.date}\n🕒 <b>Boshlanish:</b> ${tour.time}\n🏁 <b>Tugash (taxm.):</b> ${endTimeStr}\n⏱ <b>Davomiylik:</b> ${durationStr}\n📝 <b>Savollar:</b> ${tour.count} ta\n_________________________\n`;
    if (isJoined) return ctx.replyWithHTML(`${info}\n✅ <b>Siz ro'yxatdansiz!</b>\n🚀 Musobaqa vaqtida xabar keladi.`);
    return ctx.replyWithHTML(`${info}\nMusobaqada qatnashishni tasdiqlaysizmi?`, Markup.inlineKeyboard([[Markup.button.callback('🟢 Qo\'shilish','join_tour'),Markup.button.callback('🔴 Rad etish','cancel_join')]]));
});
bot.hears("🏆 Musobaqaga o'tish", async (ctx) => {
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.isActive) return showSubjectMenu(ctx);
    return ctx.replyWithHTML(`🏆 <b>Musobaqa rejasi</b>\n\n📅 Sana: ${tour.date}\n🕒 Vaqt: ${tour.time}\n📝 Savollar: ${tour.count} ta\n\nRo'yxatdan o'tish uchun:`, Markup.inlineKeyboard([[Markup.button.callback('🟢 Ro\'yxatdan o\'tish','join_tour')],[Markup.button.callback('⬅️ Orqaga','back_to_main')]]));
});
bot.hears('🧹 Reytingni tozalash', (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    return ctx.reply('⚠️ Barcha ballarni tozalashni tasdiqlaysizmi?', Markup.inlineKeyboard([[Markup.button.callback('🟢 Ha, tozalash','confirm_clear_rank')],[Markup.button.callback('🔴 Yo\'q','cancel_clear')]]));
});
bot.hears("🗑 Botni Restart qilish", (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    return ctx.reply("⚠️ Barcha foydalanuvchilar ballari nolga tushiriladi.\n\nDavom etasizmi?", Markup.inlineKeyboard([[Markup.button.callback('🟢 Ha, tozalash','confirm_full_restart')],[Markup.button.callback('🔴 Yo\'q','cancel_restart')]]));
});
bot.hears('📣 Xabar tarqatish', (ctx) => { if(!isAdmin(ctx.from.id))return; ctx.session.waitingForForward=true; return ctx.reply("Yubormoqchi bo'lgan xabaringizni yuboring:", Markup.keyboard([['🚫 Bekor qilish']]).resize()); });
bot.hears(/^⏱ Vaqt: \d+s$/, (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    ctx.session.waitingForTime = true;
    const cur = botSettings?.timeLimit || 30;
    return ctx.reply(`⏱ Hozirgi vaqt: <b>${cur} sekund</b>\n\nYangi vaqtni <b>soniyalarda</b> kiriting:`,{parse_mode:'HTML',...Markup.keyboard([['🚫 Bekor qilish']]).resize()});
});
bot.hears('➕ Yangi fan qoshish', (ctx) => { if(!isAdmin(ctx.from.id))return; ctx.session.waitingForSubjectName=true; return ctx.reply("Yangi fan nomini kiriting:", Markup.keyboard([['🚫 Bekor qilish']]).resize()); });
bot.hears("➕ Savol qo\'shish (bot)", async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const keys = Object.keys(SUBJECTS);
    if (!keys.length) return ctx.reply('❌ Hech qanday fan mavjud emas. Avval fan qo\'shing.');
    ctx.session.adminStep = 'wait_addq_subject';
    ctx.session.addQData = {};
    const rows = [];
    for (let i = 0; i < keys.length; i += 2) {
        const row = [keys[i]];
        if (keys[i+1]) row.push(keys[i+1]);
        rows.push(row);
    }
    rows.push(['🚫 Bekor qilish']);
    return ctx.reply('📚 Savol qo\'shadigangi fanini tanlang:', Markup.keyboard(rows).resize());
});
bot.hears(["🗑 Foydalanuvchini o'chirish"], (ctx) => { if(!isAdmin(ctx.from.id))return; ctx.session.adminStep='wait_delete_id'; return ctx.reply("🗑 O'chirmoqchi bo'lgan foydalanuvchining ID raqamini kiriting:"); });
bot.hears(['⬅️ Orqaga (Admin)','⬅️ Orqaga'], (ctx) => { if(!isAdmin(ctx.from.id))return; return ctx.reply('Admin paneli:', adminMainKeyboard(getDb())); });
bot.hears('🚫 Bloklash', (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    ctx.session.adminStep = 'wait_block_id';
    return ctx.reply("🚫 Bloklamoqchi bo'lgan foydalanuvchining Telegram ID raqamini kiriting:", Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.hears('🔓 Blokdan chiqarish', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const blocked = getBlocked();
    if (blocked.length === 0) return ctx.reply("✅ Bloklangan foydalanuvchilar yo'q.", adminMainKeyboard(getDb()));
    const db = getDb();
    let text = '🔓 <b>Bloklangan foydalanuvchilar:</b>\n\n';
    blocked.forEach((id, i) => {
        const name = db.users[id]?.name || db.users[String(id)]?.name || 'Noma\'lum';
        text += `${i+1}. <b>${escapeHTML(name)}</b> — ID: <code>${id}</code>\n`;
    });
    text += '\nBlokdan chiqarish uchun ID raqamini kiriting:';
    ctx.session.adminStep = 'wait_unblock_id';
    return ctx.replyWithHTML(text, Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.hears('📋 Hisobot', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb();
    const now = Date.now();
    const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
    const threeDaysMs  = 3 * 24 * 60 * 60 * 1000;

    const users = Object.entries(db.users || {});
    const total = users.length;

    // 7 kunda test yechmaganlar
    const inactive = users.filter(([, u]) => {
        if (!u.isRegistered) return false;
        const last = u.lastTestAt || 0;
        return last < sevenDaysAgo;
    });

    // VIP tugamoqda (3 kun ichida)
    const vipExpiring = users.filter(([, u]) => {
        if (!u.isVip || !u.vipEnd) return false;
        const left = u.vipEnd - now;
        return left > 0 && left <= threeDaysMs;
    });

    // VIP muddati o'tib ketganlar
    const vipExpired = users.filter(([, u]) => u.isVip && u.vipEnd && u.vipEnd < now);

    const fmt = (ms) => ms ? new Date(ms).toLocaleDateString('ru-RU') : '—';

    let msg = `📋 <b>HISOBOT</b>\n\n👥 Jami foydalanuvchilar: <b>${total}</b>\n\n`;
    msg += `😴 <b>7 kunda test yechmaganlar: ${inactive.length} ta</b>\n`;
    for (const [id, u] of inactive.slice(0,10)) {
        msg += `  • ${escapeHTML(u.name||'?')} (<code>${id}</code>) — oxirgi: ${fmt(u.lastTestAt)}\n`;
    }
    if (inactive.length > 10) msg += `  <i>...va yana ${inactive.length-10} ta</i>\n`;

    msg += `\n⏰ <b>VIP 3 kun ichida tugaydigan: ${vipExpiring.length} ta</b>\n`;
    for (const [id, u] of vipExpiring) {
        const daysLeft = Math.ceil((u.vipEnd - now) / 86400000);
        msg += `  • ${escapeHTML(u.name||'?')} (<code>${id}</code>) — ${daysLeft} kun qoldi\n`;
    }

    msg += `\n❌ <b>VIP muddati o'tib ketgan: ${vipExpired.length} ta</b>\n`;
    for (const [id, u] of vipExpired.slice(0,5)) {
        msg += `  • ${escapeHTML(u.name||'?')} (<code>${id}</code>) — ${fmt(u.vipEnd)}\n`;
    }
    if (vipExpired.length > 5) msg += `  <i>...va yana ${vipExpired.length-5} ta</i>\n`;

    return ctx.replyWithHTML(msg, adminMainKeyboard(db));
});
bot.hears("💰 VIP narxini o'zgartirish", (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const cfg = getConfig();
    const cur = cfg.vipPrice || 10000;
    ctx.session.adminStep = 'wait_vip_price';
    return ctx.reply(`💰 Hozirgi VIP narxi: <b>${cur.toLocaleString('uz-UZ')} so'm</b>\n\nYangi narxni kiriting (faqat raqam, so'mda):`, {parse_mode:'HTML', ...Markup.keyboard([['🚫 Bekor qilish']]).resize()});
});
bot.hears('🧹 VIP larni tozalash', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const db = getDb();
    const vipCount = vipUsers.length + Object.values(db.users).filter(u => u.isVip).length;
    return ctx.replyWithHTML(
        `🧹 <b>VIP larni tozalash</b>\n\n⚠️ Barcha VIP foydalanuvchilar (<b>${vipCount} ta</b>) o'chiriladi.\nUlar qayta to'lov qilishi kerak bo'ladi.\n\nDavom etasizmi?`,
        Markup.inlineKeyboard([
            [Markup.button.callback("✅ Ha, barchasini tozala", 'vip_clear_confirm')],
            [Markup.button.callback('❌ Bekor qilish', 'vip_clear_cancel')]
        ])
    );
});
bot.action('vip_clear_confirm', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const db = getDb();
    // vipUsers array ni tozalash
    const arrCount = vipUsers.length;
    vipUsers = [];
    saveVip();
    // DB dagi isVip flaglarini tozalash
    let dbCount = 0;
    Object.values(db.users).forEach(u => { if (u.isVip) { u.isVip = false; u.vipEnd = null; dbCount++; } });
    saveDb(db);
    await ctx.editMessageText(`✅ <b>VIP tozalash yakunlandi!</b>\n\n🗑 Ro'yxatdan: ${arrCount} ta\n🗑 DB dan: ${dbCount} ta\n\nBarcha VIP foydalanuvchilar qayta to'lov qilishi kerak.`, {parse_mode:'HTML'});
    return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
});
bot.action('vip_clear_cancel', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery('Bekor qilindi');
    return ctx.editMessageText('❌ VIP tozalash bekor qilindi.');
});
bot.hears('💎 VIP berish', (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    ctx.session.adminStep = 'wait_vip_id';
    return ctx.reply("💎 VIP bermoqchi bo'lgan foydalanuvchining Telegram ID raqamini kiriting:", Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.hears('❌ VIP dan chiqarish', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    // VIP foydalanuvchilar ro'yxatini ko'rsatish
    const db = getDb();
    const vipList = Object.entries(db.users||{}).filter(([,u]) => u.isVip || vipUsers.includes(parseInt(Object.keys(db.users).find(k=>db.users[k]===u)||0)));
    const vipFromArr = vipUsers.map(id => ({ id, name: db.users[id]?.name || `ID: ${id}` }));
    if (vipFromArr.length === 0) return ctx.reply("✅ VIP foydalanuvchilar yo'q.", adminMainKeyboard(getDb()));
    let text = '❌ <b>VIP foydalanuvchilar:</b>\n\n';
    vipFromArr.forEach((v, i) => { text += `${i+1}. <b>${escapeHTML(v.name)}</b> — ID: <code>${v.id}</code>\n`; });
    text += '\nVIP dan chiqarish uchun ID raqamini kiriting:';
    ctx.session.adminStep = 'wait_unvip_id';
    return ctx.replyWithHTML(text, Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.hears("🗑 Foydalanuvchini o'chirish", (ctx) => { if(!isAdmin(ctx.from.id))return; ctx.session.adminStep='wait_delete_id'; return ctx.reply("🗑 O'chirmoqchi bo'lgan foydalanuvchining ID raqamini kiriting:"); });
bot.hears('🏆 Haftalik musobaqa', (ctx) => { if(!isAdmin(ctx.from.id))return; ctx.session.adminStep='wait_tour_date'; return ctx.reply("📅 Musobaqa sanasini kiriting (masalan: 09.03.2026):", Markup.keyboard([['🚫 Bekor qilish']]).resize()); });

// ─── ADMIN: UNIVERSITETLAR ──────────────────────────────────
bot.hears('🏛 Universitetlar', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const cfg = getConfig();
    let text = '🏛 <b>Universitetlar ro\'yxati:</b>\n\n';
    cfg.universities.forEach((u, i) => { text += `${i+1}. ${escapeHTML(u)}\n`; });
    text += `\nJami: <b>${cfg.universities.length} ta</b>`;
    return ctx.replyWithHTML(text, Markup.inlineKeyboard([
        [Markup.button.callback("➕ Yangi universitet qo'shish", 'admin_add_univ')],
        [Markup.button.callback("🗑 Universitetni o'chirish",   'admin_del_univ_list')]
    ]));
});
bot.action('admin_add_univ', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    ctx.session.adminStep = 'wait_new_univ';
    return ctx.reply('Yangi universitet nomini kiriting:', Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.action('admin_del_univ_list', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const cfg = getConfig();
    const btns = cfg.universities.map(u => [Markup.button.callback(`🗑 ${u}`, `del_univ_${u.substring(0,40)}`)]);
    return ctx.reply("O'chirmoqchi bo'lgan universitetni tanlang:", Markup.inlineKeyboard(btns));
});
bot.action(/^del_univ_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const found = cfg.universities.find(u => u.substring(0,40) === partial);
    if (!found) return ctx.reply("Topilmadi.");
    cfg.universities = cfg.universities.filter(u => u !== found);
    saveConfig(cfg);
    return ctx.reply(`✅ "${escapeHTML(found)}" o'chirildi.`, adminMainKeyboard(getDb()));
});

// ─── ADMIN: MAJBURIY KANALLAR ──────────────────────────────
bot.hears('📡 Majburiy kanallar', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const chs = getRequiredChannels();
    let text = '📡 <b>Majburiy kanallar ro\'yxati:</b>\n\n';
    if (!chs.length) {
        text += "Hozircha majburiy kanal yo'q.\n";
    } else {
        chs.forEach((c, i) => {
            const idLabel = c.id ? `<code>${escapeHTML(String(c.id))}</code>` : `<code>${escapeHTML(c.link || '—')}</code>`;
            const typeLabel = c.type === 'link' ? '🔓 majburiy emas' : '🔒 majburiy';
            text += `${i+1}. ${escapeHTML(c.name || 'Kanal')} (${typeLabel}) — ${idLabel}\n`;
        });
        text += `\nJami: <b>${chs.length} ta</b>`;
    }
    text += '\n\n<b>Nima qilmoqchisiz?</b>';
    return ctx.replyWithHTML(text, Markup.inlineKeyboard([
        [Markup.button.callback("➕ Kanal qo'shish", 'admin_ch_add')],
        [Markup.button.callback("🗑 Kanal o'chirish", 'admin_ch_del_list')],
    ]));
});

bot.action('admin_ch_add', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    ctx.session.adminStep = 'wait_new_channel';
    return ctx.reply(
        "Kanal linkini yoki @username ni yuboring:\n\nMasalan:\nhttps://t.me/kanal\n@kanal\nhttps://t.me/boshqa_bot?start=xxx\n\nSo'ngra turini tanlaysiz (majburiy / majburiy emas).",
        Markup.keyboard([['🚫 Bekor qilish']]).resize()
    );
});

// Kanal turini tanlash: 🔒 majburiy (tekshiriladi)
bot.action('ch_type_verify', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const tmp = ctx.session.adminTmpChannel;
    if (!tmp) return ctx.reply("⚠️ Avval kanal linkini yuboring.", adminMainKeyboard(getDb()));
    ctx.session.adminTmpChannel = null;

    let name = tmp.name;
    let link = tmp.parsedLink || tmp.fullLink;
    if (tmp.id) {
        try {
            const chat = await ctx.telegram.getChat(tmp.id);
            if (chat?.title) name = chat.title;
            if (chat?.username) link = 'https://t.me/' + chat.username;
        } catch (e) {
            await ctx.reply("⚠️ Ogohlantirish: kanalga ulanib bo'lmadi. Tekshiruv ishlashi uchun bot kanalda admin bo'lishi kerak. Kanal baribir qo'shildi.");
        }
    }
    const chs = getRequiredChannels();
    chs.push({
        id: tmp.id || link,
        name: name || 'Kanal',
        link: link || (tmp.id ? 'https://t.me/' + String(tmp.id).replace('@','') : ''),
        type: 'verify'
    });
    saveRequiredChannels(chs);
    return ctx.replyWithHTML(`✅ <b>"${escapeHTML(name || 'Kanal')}"</b> 🔒 majburiy kanal sifatida qo'shildi.`, adminMainKeyboard(getDb()));
});

// Kanal turini tanlash: 🔓 majburiy emas (faqat link, tekshirilmaydi)
bot.action('ch_type_link', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const tmp = ctx.session.adminTmpChannel;
    if (!tmp) return ctx.reply("⚠️ Avval kanal linkini yuboring.", adminMainKeyboard(getDb()));
    ctx.session.adminTmpChannel = null;

    const chs = getRequiredChannels();
    chs.push({
        id: tmp.id || null,
        name: tmp.name || 'Havola',
        link: tmp.fullLink || tmp.parsedLink || '',
        type: 'link'
    });
    saveRequiredChannels(chs);
    return ctx.replyWithHTML(`✅ <b>"${escapeHTML(tmp.name || 'Havola')}"</b> 🔓 majburiy emas (faqat link) sifatida qo'shildi.`, adminMainKeyboard(getDb()));
});

bot.action('admin_ch_del_list', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const chs = getRequiredChannels();
    if (!chs.length) return ctx.reply("Hozircha majburiy kanal yo'q.");
    const btns = chs.map((c, i) => [Markup.button.callback(`🗑 ${c.name || c.id || 'Kanal'}`, `ch_del_${i}`)]);
    return ctx.reply("O'chirmoqchi bo'lgan kanalni tanlang:", Markup.inlineKeyboard(btns));
});

bot.action(/^ch_del_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const idx = parseInt(ctx.match[1], 10);
    const chs = getRequiredChannels();
    const ch = chs[idx];
    if (!ch) return ctx.reply("Topilmadi.");
    return ctx.replyWithHTML(
        `❓ "<b>${escapeHTML(ch.name || ch.id || 'Kanal')}</b>" kanalini majburiy ro'yxatdan o'chirasizmi?`,
        Markup.inlineKeyboard([
            [Markup.button.callback('✅ Ha', `ch_delyes_${idx}`), Markup.button.callback("❌ Yo'q", 'ch_delno')]
        ])
    );
});

bot.action(/^ch_delyes_(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const idx = parseInt(ctx.match[1], 10);
    const chs = getRequiredChannels();
    const ch = chs[idx];
    if (!ch) return ctx.reply("Topilmadi.");
    chs.splice(idx, 1);
    saveRequiredChannels(chs);
    return ctx.reply(`✅ "${ch.name || ch.id || 'Kanal'}" majburiy kanallardan o'chirildi.`, adminMainKeyboard(getDb()));
});

bot.action('ch_delno', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    return ctx.editMessageText("❌ Bekor qilindi. Kanal o'chirilmadi.").catch(() => ctx.reply("❌ Bekor qilindi."));
});

// ─── ADMIN: YO'NALISHLAR ───────────────────────────────────
bot.hears("🎓 Yo'nalishlar", async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const cfg = getConfig();
    const btns = cfg.universities.map(u => [Markup.button.callback(u, `yonalish_univ_${u.substring(0,40)}`)]);
    return ctx.reply("Qaysi universitet yo'nalishlari?", Markup.inlineKeyboard(btns));
});
bot.action(/^yonalish_univ_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const univ = cfg.universities.find(u => u.substring(0,40) === partial);
    if (!univ) return ctx.reply("Topilmadi.");
    const univDirs = cfg.directionsByUniv?.[univ] || {};
    let text = `🎓 <b>${escapeHTML(univ)}</b> — yo'nalishlar:\n\n`;
    const kursList = ['1-kurs','2-kurs','3-kurs','4-kurs'];
    kursList.forEach(k => {
        const dirs = univDirs[k] || [];
        text += `📚 <b>${k}:</b> ${dirs.length ? dirs.map(d=>escapeHTML(d)).join(', ') : 'yo\'q'}\n`;
    });
    const encUniv = encodeURIComponent(univ).substring(0,30);
    return ctx.replyWithHTML(text, Markup.inlineKeyboard([
        [Markup.button.callback("➕ Yo'nalish qo'shish", `add_dir_${partial}`)],
        [Markup.button.callback("🗑 Yo'nalish o'chirish",  `del_dir_${partial}`)]
    ]));
});
bot.action(/^add_dir_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const univ = cfg.universities.find(u => u.substring(0,40) === partial);
    if (!univ) return ctx.reply("Topilmadi.");
    ctx.session.adminStep = 'wait_new_dir_kurs';
    ctx.session.adminTmpUniv = univ;
    return ctx.reply(`"${univ}" uchun qaysi kurs?\n(1-kurs, 2-kurs, 3-kurs, 4-kurs yoki "barchasi"):`,
        Markup.keyboard([['1-kurs','2-kurs'],['3-kurs','4-kurs'],['barchasi','🚫 Bekor qilish']]).resize());
});
bot.action(/^del_dir_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const univ = cfg.universities.find(u => u.substring(0,40) === partial);
    if (!univ) return ctx.reply("Topilmadi.");
    ctx.session.adminStep = 'wait_del_dir_name';
    ctx.session.adminTmpUniv = univ;
    const univDirs = cfg.directionsByUniv?.[univ] || {};
    const allDirs = [...new Set(Object.values(univDirs).flat())];
    let text = `"${escapeHTML(univ)}" dagi yo'nalishlar:\n`;
    allDirs.forEach((d,i) => { text += `${i+1}. ${escapeHTML(d)}\n`; });
    text += "\nO'chirmoqchi bo'lgan yo'nalish nomini kiriting:";
    return ctx.replyWithHTML(text, Markup.keyboard([['🚫 Bekor qilish']]).resize());
});

// ─── ADMIN: FANLAR BOSHQARUVI ──────────────────────────────
bot.hears('📖 Fanlar boshqaruvi', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const cfg = getConfig();
    const dirs = Object.keys(cfg.subjectsByDirection || {});
    const btns = dirs.map(d => [Markup.button.callback(d, `fanlar_dir_${d.substring(0,40)}`)]);
    btns.push([Markup.button.callback("➕ Yangi yo'nalishga fan qo'shish", 'fanlar_new_dir')]);
    return ctx.reply("Qaysi yo'nalish fanlari?", Markup.inlineKeyboard(btns));
});
bot.action(/^fanlar_dir_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const dir = Object.keys(cfg.subjectsByDirection||{}).find(d => d.substring(0,40) === partial);
    if (!dir) return ctx.reply("Topilmadi.");
    const dirData = cfg.subjectsByDirection[dir];
 
    let text = `📖 <b>${escapeHTML(dir)}</b> — fanlar:\n\n`;
 
    // Yangi format: { '1-semestr': [...], '2-semestr': [...] }
    if (!Array.isArray(dirData)) {
        ['1-semestr','2-semestr'].forEach(sem => {
            const subs = dirData[sem] || [];
            text += `<b>${sem}:</b>\n`;
            if (subs.length) {
                subs.forEach((s,i) => { text += `  ${i+1}. ${s.icon} ${escapeHTML(s.name)} (<code>${s.key}</code>)\n`; });
            } else {
                text += `  — fan yo'q\n`;
            }
            text += '\n';
        });
    } else {
        // Eski flat format
        dirData.forEach((s,i) => { text += `${i+1}. ${s.icon} ${escapeHTML(s.name)} (kalit: <code>${s.key}</code>)\n`; });
    }
    return ctx.replyWithHTML(text, Markup.inlineKeyboard([
        [Markup.button.callback("➕ 1-semestrga fan qo'shish", `fan_add1_${partial}`)],
        [Markup.button.callback("➕ 2-semestrga fan qo'shish", `fan_add2_${partial}`)],
        [Markup.button.callback("🗑 Fan o'chirish",  `fan_del_${partial}`)],
    ]));
});

bot.action(/^fan_add([12])_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const semNum = ctx.match[1]; // '1' yoki '2'
    const partial = ctx.match[2];
    const cfg = getConfig();
    const dir = Object.keys(cfg.subjectsByDirection||{}).find(d => d.substring(0,40) === partial) || partial;
    ctx.session.adminStep = 'wait_fan_add_name';
    ctx.session.adminTmpDir = dir;
    ctx.session.adminTmpSem = semNum === '2' ? '2-semestr' : '1-semestr';
    return ctx.reply(
        `"${escapeHTML(dir)}" → <b>${ctx.session.adminTmpSem}</b>\nFan nomini kiriting:`,
        { parse_mode: 'HTML', ...Markup.keyboard([['🚫 Bekor qilish']]).resize() }
    );
});


bot.action('fanlar_new_dir', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    ctx.session.adminStep = 'wait_fan_new_dir_name';
    return ctx.reply("Yangi yo'nalish nomini kiriting (buning uchun fan qo'shiladi):", Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.action(/^fan_add_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const dir = Object.keys(cfg.subjectsByDirection||{}).find(d => d.substring(0,40) === partial) || partial;
    ctx.session.adminStep = 'wait_fan_add_name';
    ctx.session.adminTmpDir = dir;
    return ctx.reply(`"${escapeHTML(dir)}" yo'nalishiga yangi fan nomi kiriting:`, Markup.keyboard([['🚫 Bekor qilish']]).resize());
});
bot.action(/^fan_del_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const dir = Object.keys(cfg.subjectsByDirection||{}).find(d => d.substring(0,40) === partial);
    if (!dir) return ctx.reply("Topilmadi.");
    const subs = cfg.subjectsByDirection[dir] || [];
    if (!subs.length) return ctx.reply("Bu yo'nalishda fan yo'q.");
    const btns = subs.map(s => [Markup.button.callback(`🗑 ${s.icon} ${s.name}`, `fan_del_confirm_${dir.substring(0,20)}_${s.key}`)]);
    return ctx.reply("O'chirmoqchi bo'lgan fanni tanlang:", Markup.inlineKeyboard(btns));
});


bot.action(/^fan_del_confirm_(.+)_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const dirPart = ctx.match[1];
    const key = ctx.match[2];
    const cfg = getConfig();
    const dir = Object.keys(cfg.subjectsByDirection||{}).find(d => d.substring(0,20) === dirPart);
    if (!dir) return ctx.reply("Topilmadi.");
    const dirData = cfg.subjectsByDirection[dir];
    if (Array.isArray(dirData)) {
        cfg.subjectsByDirection[dir] = dirData.filter(s => s.key !== key);
    } else {
        // Yangi format: barcha semestrlardan o'chirish
        ['1-semestr','2-semestr'].forEach(sem => {
            if (dirData[sem]) dirData[sem] = dirData[sem].filter(s => s.key !== key);
        });
    }
    saveConfig(cfg);
    return ctx.reply(`✅ Fan (kalit: ${key}) o'chirildi.`);
});

bot.action(/^fan_del_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const partial = ctx.match[1];
    const cfg = getConfig();
    const dir = Object.keys(cfg.subjectsByDirection||{}).find(d => d.substring(0,40) === partial);
    if (!dir) return ctx.reply("Topilmadi.");
    const dirData = cfg.subjectsByDirection[dir];
    // Barcha semestrlardan fanlarni yig'ish
    let allSubs = [];
    if (Array.isArray(dirData)) {
        allSubs = dirData;
    } else {
        ['1-semestr','2-semestr'].forEach(sem => {
            (dirData[sem]||[]).forEach(s => { if (!allSubs.find(x=>x.key===s.key)) allSubs.push(s); });
        });
    }
    if (!allSubs.length) return ctx.reply("Bu yo'nalishda fan yo'q.");
    const btns = allSubs.map(s => [Markup.button.callback(
        `🗑 ${s.icon} ${s.name}`,
        `fan_del_confirm_${dir.substring(0,20)}_${s.key}`
    )]);
    return ctx.reply("O'chirmoqchi bo'lgan fanni tanlang:", Markup.inlineKeyboard(btns));
});

// ─── ADMIN: SEMESTRLAR ─────────────────────────────────────
bot.hears('📅 Semestrlar', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    const cfg = getConfig();
    let text = '📅 <b>Semestrlar:</b>\n\n';
    cfg.semesters.forEach(s => {
        const active = cfg.activeSemesters.includes(s);
        text += `${active ? '✅' : '❌'} ${escapeHTML(s)} — ${active ? 'faol' : 'yopiq'}\n`;
    });
    const btns = cfg.semesters.map(s => {
        const active = cfg.activeSemesters.includes(s);
        return [Markup.button.callback(`${active?'❌ O\'chir':'✅ Yoq'}: ${s}`, `sem_toggle_${s}`)];
    });
    btns.push([Markup.button.callback("➕ Yangi semestr qo'shish", 'sem_add')]);
    return ctx.replyWithHTML(text, Markup.inlineKeyboard(btns));
});
bot.action(/^sem_toggle_(.+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    const sem = ctx.match[1];
    const cfg = getConfig();
    if (!cfg.semesters.includes(sem)) return ctx.reply("Topilmadi.");
    if (cfg.activeSemesters.includes(sem)) {
        cfg.activeSemesters = cfg.activeSemesters.filter(s => s !== sem);
        saveConfig(cfg);
        return ctx.reply(`❌ "${sem}" o'chirildi (yopiq).`, adminMainKeyboard(getDb()));
    } else {
        cfg.activeSemesters.push(sem);
        saveConfig(cfg);
        return ctx.reply(`✅ "${sem}" yoqildi (faol).`, adminMainKeyboard(getDb()));
    }
});
bot.action('sem_add', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery();
    await ctx.answerCbQuery();
    ctx.session.adminStep = 'wait_new_semester';
    return ctx.reply('Yangi semestr nomini kiriting (masalan: 3-semestr):', Markup.keyboard([['🚫 Bekor qilish']]).resize());
});

// ============================================================
// ASOSIY MATN / MEDIA HANDLER
// ============================================================
// ============================================================
// 📤 TEST YUKLASH + AI (lib/uploadFeature.js)
// ============================================================
const isVipUser = (id) => vipUsers.includes(id) || vipUsers.includes(String(id)) || !!getDb().users[id]?.isVip;
const uploadFeature = require('./lib/uploadFeature')(bot, {
    DATA_DIR, getDb, saveDb, isAdmin, escapeHTML, showSubjectMenu, timers, readJSON, writeJSON,
    getAiSettings: () => getSettings().ai || {},
    onTestFinished: () => stats.testFinished(),
    library, bank, payments, showTests: (ctx) => study.showSubjects(ctx),
    adminContactUrl: () => adminContactUrl,
    univKeyOf: (u) => onboarding.univKeyOf(u),
    onPublicTest: (ctx, uid, t) => rewardFirstUniversityTest(ctx, uid, t),
    notifyAdmin: (html) => bot.telegram.sendMessage(ADMIN_ID, html, { parse_mode: 'HTML' }).catch(() => {}),
});
// "Adminga murojaat" havolasi: ADMIN_CONTACT (masalan https://t.me/username) yoki adminning Telegram username'i
let adminContactUrl = (process.env.ADMIN_CONTACT || '').trim() || null;
if (!adminContactUrl) {
    bot.telegram.getChat(ADMIN_ID)
        .then((c) => { adminContactUrl = c?.username ? `https://t.me/${c.username}` : `tg://user?id=${ADMIN_ID}`; })
        .catch(() => { adminContactUrl = `tg://user?id=${ADMIN_ID}`; });
}
ensureBuiltinTest();
// Eski shaxsiy testlar (user_tests/) → kutubxona (maxfiy test, egasi kabinetida); hamma talabaga tayyor fan
(function migrateLibrary() {
    let moved = 0;
    for (const t of uploadFeature.store.allTests()) {
        if (t.status !== 'ready' || t.migratedToLibrary || library.getTest(t.id)) continue;
        const qs = t.questions.filter((q) => q?.q && Array.isArray(q.options) && q.options.length >= 2).map((q) => ({ q: q.q, options: q.options, correct: q.correct ?? null, aiGuess: !!q.aiGuess, confidence: q.confidence || null }));
        if (!qs.length) continue;
        library.createTest({ id: t.id, ownerId: t.ownerId, title: t.subject || 'Test', isPrivate: true, questions: qs });
        library.link(t.ownerId, t.id, { fullAccess: true }); // eskidan bor testlar to'liq ochiq qoladi
        t.migratedToLibrary = true; uploadFeature.store.save(t);
        moved++;
    }
    const db = getDb();
    let linked = 0;
    for (const [id, u] of Object.entries(db.users || {})) if (u?.isRegistered && !u.builtinLinked && /^\d+$/.test(id)) { library.link(id, BUILTIN_TEST_ID, { freeCount: payments.settings().freeQuestions }); u.builtinLinked = true; linked++; }
    if (linked) saveDb(db);
    if (moved || linked) console.log(`✅ [Kutubxona] ${moved} ta eski test ko'chirildi, ${linked} ta talabaga tayyor fan qo'shildi`);
    // Oldin yuklangan testlarga yuklovchining universitetini yozish (universitet statistikasi uchun)
    for (const t of library.allTests()) {
        if (t.univKey || !t.ownerId || t.builtin) continue;
        const owner = getDb().users[t.ownerId];
        const key = owner && onboarding.univKeyOf(owner);
        if (key) library.updateTest(t.id, { univKey: key });
    }
})();

// ============================================================
// 🖥 ADMIN PANEL API (lib/adminPanel.js) — /api/panel/*, kirish: botda /panel
// ============================================================
const adminPanel = require('./lib/adminPanel')({
    bot, Markup, ADMIN_ID, DATA_DIR, PATHS, escapeHTML,
    getDb, saveDb, getConfig, saveConfig, getSettings, saveSettings, botSettings,
    getBlocked, saveBlocked, getVipUsers: () => vipUsers, setVipUsers: (a) => { vipUsers = a; }, saveVip,
    getPaidMode: () => isBotPaidMode, setPaidMode: (v) => { isBotPaidMode = !!v; },
    getSubjects: () => SUBJECTS, getRequiredChannels, saveRequiredChannels, parseChannelInput,
    getWebUsers, saveWebUsers, getWebScores, saveWebScores,
    prepareTournamentQuestions, finalizeTournament,
    clearTourDeadline: () => { if (tourDeadlineTimer) { clearTimeout(tourDeadlineTimer); tourDeadlineTimer = null; } },
    userTests: uploadFeature.store, stats, readJSON, writeJSON, payments, onboarding, library, leaderboard, userbot,
    LIMITS: uploadFeature.LIMITS, LIMIT_KEYS: uploadFeature.LIMIT_KEYS,
    semesterForKurs,
});
app.use('/api/panel', adminPanel.router);

// ============================================================
// API XAVFSIZLIGI
//  • Admin amallari: admin panel sessiyasi (Authorization: Bearer <token>) talab qilinadi
//  • Web foydalanuvchi: kirishda X-Web-Token beriladi; o'z akkauntini o'zgartirish uchun shart
// ============================================================
const ADMIN_API = ['/api/admin', '/api/reject', '/api/tournament/add-all', '/api/tournament/add-user', '/api/notify-non-vip', '/api/challenge/create'];
const bearer = (req) => String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
const isAdminReq = (req) => !!adminPanel.sessionAdmin(bearer(req));
app.use(ADMIN_API, (req, res, next) => {
    if (isAdminReq(req)) return next();
    res.setHeader('X-Auth-Required', 'admin');
    return res.status(401).json({ error: 'admin_auth_required' });
});

const crypto = require('crypto');
const WEB_SESSIONS_PATH = path.join(DATA_DIR, 'web_sessions.json');
const WEB_SESSION_DAYS = 60;
function issueWebToken(username) {
    const all = readJSON(WEB_SESSIONS_PATH, {});
    const now = Date.now();
    for (const [k, v] of Object.entries(all)) if (v.exp < now) delete all[k];
    const token = crypto.randomBytes(24).toString('hex');
    all[token] = { u: String(username).toLowerCase(), exp: now + WEB_SESSION_DAYS * 24 * 3600 * 1000 };
    writeJSON(WEB_SESSIONS_PATH, all);
    return token;
}
function webUserOf(req) {
    const t = String(req.headers['x-web-token'] || '').trim();
    if (!t) return null;
    const s = readJSON(WEB_SESSIONS_PATH, {})[t];
    return s && s.exp > Date.now() ? s.u : null;
}
// So'rovdagi username token egasi bilan bir xil bo'lishi kerak (admin uchun istisno)
function requireWebUser(req, res, username) {
    if (isAdminReq(req)) return true;
    const me = webUserOf(req);
    if (me && me === String(username || '').toLowerCase().trim()) return true;
    res.setHeader('X-Auth-Required', 'web');
    res.status(401).json({ error: 'auth_required' });
    return false;
}
// Parollar: scrypt$<salt>$<hash>. Eski ochiq parollar birinchi kirishda xeshga o'tkaziladi
function hashPassword(pw) {
    const salt = crypto.randomBytes(16).toString('hex');
    return `scrypt$${salt}$${crypto.scryptSync(String(pw), salt, 64).toString('hex')}`;
}
function checkPassword(stored, pw) {
    if (!stored || !pw) return false;
    if (String(stored).startsWith('scrypt$')) {
        const [, salt, hash] = stored.split('$');
        const a = Buffer.from(hash, 'hex');
        const b = crypto.scryptSync(String(pw), salt, 64);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    }
    const a = Buffer.from(String(stored)); const b = Buffer.from(String(pw));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}
// Muvaffaqiyatli kirish javobiga token qo'shish (login / register / tg-auth)
function withWebToken(req, res, next) {
    const json = res.json.bind(res);
    res.json = (body) => {
        const uname = body?.success && (body.user?.username || body.username);
        if (uname) res.setHeader('X-Web-Token-Set', issueWebToken(uname));
        return json(body);
    };
    next();
}
app.use(['/api/web-auth/login', '/api/web-auth/register', '/api/tg-auth'], withWebToken);
// Telegram WebApp initData imzosini tekshirish (core.telegram.org/bots/webapps — validating data)
function verifyTgInitData(initData) {
    try {
        const params = new URLSearchParams(String(initData || ''));
        const hash = params.get('hash');
        if (!hash) return null;
        params.delete('hash');
        const dataCheck = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
        const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const calc = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
        if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
        const authDate = parseInt(params.get('auth_date') || '0', 10) * 1000;
        if (!authDate || Date.now() - authDate > 7 * 24 * 3600 * 1000) return null;
        return JSON.parse(params.get('user') || 'null');
    } catch { return null; }
}
app.use('/api/tg-auth', (req, res, next) => {
    const tgUser = verifyTgInitData(req.body?.initData);
    if (!tgUser?.id || String(tgUser.id) !== String(req.body?.tgId)) return res.status(401).json({ error: 'invalid_telegram_auth' });
    next();
});
// Default (reyting) akkauntlariga kirib bo'lmasin: kodda turgan parol tasodifiy xeshga almashtiriladi
(function lockDefaultWebAccounts() {
    const wu = getWebUsers();
    let ch = false;
    for (const k of ['mercury', 'cmbk']) {
        if (wu[k]?.addedByAdmin && wu[k].password && !String(wu[k].password).startsWith('scrypt$')) { wu[k].password = hashPassword(crypto.randomBytes(16).toString('hex')); ch = true; }
    }
    if (ch) saveWebUsers(wu);
})();

bot.on(['text','photo','video','animation','document'], async (ctx, next) => {
    const msgText = ctx.message.text || ctx.message.caption || '';
    const userId  = ctx.from.id;
    const username = ctx.from.username || 'Lichka yopiq';
    const s = ctx.session;
    if (msgText.startsWith('/')) return next();
    if (msgText === '🚫 Bekor qilish') {
        s.waitingForForward = s.waitingForTime = s.waitingForSubjectName = s.waitingForSubjectQuestions = s.waitingForName = false;
        s.waitingForSubjectDir = s.waitingForSubjectNewDir = s.waitingForSubjectIcon = false;
        s.adminStep = null; s.fakeScoreTarget = null; s.fakeScoreUserId = null;
        s.adminTmpChannel = null;
        s.adminTmpUniv = null; s.adminTmpKurs = null; s.adminTmpDir = null; s.adminTmpFanName = null;
        s.newSubName = null; s.newSubDir = null; s.newSubKey = null; s.newSubIcon = null;
        s.addQData = {};
        return showSubjectMenu(ctx);
    }
    // VIP chek
    if (s.waitingForReceipt && ctx.message.photo) {
        s.waitingForReceipt = false;
        const fileId = ctx.message.photo[ctx.message.photo.length-1].file_id;
        const payAmount = getConfig().vipPrice || 10000;
        adminPanel.recordPayment({ userId, name: getDb().users[userId]?.name || ctx.from.first_name || '', username: ctx.from.username || '', fileId, amount: payAmount });
        await ctx.telegram.sendPhoto(ADMIN_ID, fileId, {
            caption:`🔔 <b>Yangi to'lov!</b>\n👤 ${escapeHTML(ctx.from.first_name)}\n🆔 <code>${userId}</code>\n💰 ${payAmount.toLocaleString('uz-UZ')} so'm`,
            parse_mode:'HTML',
            ...Markup.inlineKeyboard([[Markup.button.callback('🟢 Tasdiqlash',`approve_${userId}`)],[Markup.button.callback('🔴 Rad etish',`reject_vip_${userId}`)]])
        });
        return ctx.reply("✅ Chekingiz adminga yuborildi. Tasdiqlangach xabar boradi.");
    }
    // Admin — xabar tarqatish
    if (isAdmin(userId) && s.waitingForForward) {
        s.waitingForForward = false;
        const db = getDb();
        const users = Object.keys(db.users||{});
        await ctx.reply(`📣 ${users.length} kishiga yuborilmoqda...`);
        let success = 0;
        for (const uid of users) {
            try { await ctx.telegram.copyMessage(uid, ctx.chat.id, ctx.message.message_id); success++; if (success%25===0) await new Promise(r=>setTimeout(r,500)); } catch {}
        }
        await ctx.reply(`✅ Xabar yuborildi!\nJami: ${users.length} | Muvaffaqiyatli: ${success}`);
        return showSubjectMenu(ctx);
    }
    // Admin — vaqt
    if (isAdmin(userId) && s.waitingForTime) {
        const val = parseInt(msgText);
        if (isNaN(val) || val < 5) return ctx.reply('❌ Xato raqam! Kamida 5 kiriting:');
        botSettings.timeLimit = val; saveSettings({ ...getSettings(), timeLimit: val }); s.waitingForTime = false;
        await ctx.reply(`✅ Savol vaqti <b>${val} sekund</b>ga yangilandi.`,{parse_mode:'HTML'});
        return ctx.reply('🛠 Admin Panel:', adminMainKeyboard(getDb()));
    }
    // ─── ADMIN: Yangi fan qoshish (to'g'ri oqim) ─────────────
    if (isAdmin(userId) && s.waitingForSubjectName) {
        s.newSubName = msgText; s.waitingForSubjectName = false;
        // Yo'nalishni so'rash
        const cfg = getConfig();
        const dirs = Object.keys(cfg.subjectsByDirection||{});
        s.waitingForSubjectDir = true;
        const dirRows = [];
        for (let i=0; i<dirs.length; i+=2) { const r=[dirs[i]]; if(dirs[i+1]) r.push(dirs[i+1]); dirRows.push(r); }
        dirRows.push(['🆕 Yangi yo\'nalish','🚫 Bekor qilish']);
        return ctx.reply(`"${msgText}" fani qaysi yo'nalishga? Tanlang yoki yangi yozing:`, Markup.keyboard(dirRows).resize());
    }
    if (isAdmin(userId) && s.waitingForSubjectDir) {
        s.waitingForSubjectDir = false;
        s.newSubDir = msgText === "🆕 Yangi yo'nalish" ? null : msgText;
        if (!s.newSubDir) {
            s.waitingForSubjectNewDir = true;
            return ctx.reply("Yangi yo'nalish nomini kiriting:", Markup.keyboard([['🚫 Bekor qilish']]).resize());
        }
        s.waitingForSubjectIcon = true;
        return ctx.reply(`Icon tanlang (yoki o'zingiz kiriting):\n📊 📝 📜 ➕ 🧲 💻 🇬🇧 📚 🔬 📐 🏛`,
            Markup.keyboard([['📊','📝','📜'],['➕','🧲','💻'],['📚','🔬','📐'],['🚫 Bekor qilish']]).resize());
    }
    if (isAdmin(userId) && s.waitingForSubjectNewDir) {
        s.waitingForSubjectNewDir = false;
        s.newSubDir = msgText;
        s.waitingForSubjectIcon = true;
        return ctx.reply(`Icon tanlang (yoki o'zingiz kiriting):`,
            Markup.keyboard([['📊','📝','📜'],['➕','🧲','💻'],['📚','🔬','📐'],['🚫 Bekor qilish']]).resize());
    }
    if (isAdmin(userId) && s.waitingForSubjectIcon) {
        s.waitingForSubjectIcon = false;
        s.newSubIcon = msgText;
        s.waitingForSubjectQuestions = true;
        const subKey = (s.newSubName||'fan').toLowerCase().replace(/[^a-z0-9]/g,'_').replace(/_+/g,'_');
        s.newSubKey = subKey;
        const yonalishKey = (s.newSubDir||'umumiy').toLowerCase().trim().replace(/'/g,'').replace(/ /g,'_');
        const finalKey = `${yonalishKey}_${subKey}`;
        return ctx.replyWithHTML(
            `✅ Ma'lumot:\n📖 Fan: <b>${escapeHTML(s.newSubName)}</b>\n🎓 Yo'nalish: <b>${escapeHTML(s.newSubDir)}</b>\n🔑 Kalit: <code>${finalKey}</code>\n\nEndi savollarni JSON formatida yuboring:\n<pre>[{"q":"Savol?","options":["A","B","C","D"],"a":"To'g'ri javob"},...]</pre>\n\nYoki /skip yuboring (savolsiz fan yaratish):`,
            Markup.keyboard([['🚫 Bekor qilish']]).resize()
        );
    }
    if (isAdmin(userId) && s.waitingForSubjectQuestions) {
        try {
            let qs = [];
            if (msgText === '/skip') { qs = []; }
            else { qs = JSON.parse(msgText); if (!Array.isArray(qs)) throw new Error('Array kerak'); }

            const dir = s.newSubDir || 'Umumiy';
            const subKey = s.newSubKey || (s.newSubName||'fan').toLowerCase().replace(/[^a-z0-9]/g,'_');
            const yonalishKey = dir.toLowerCase().trim().replace(/'/g,'').replace(/ /g,'_');
            const finalKey = `${yonalishKey}_${subKey}`;
            const icon = s.newSubIcon || '📚';
            const fanName = s.newSubName || 'Fan';

            // 1. subjects.json ga qo'shish
            SUBJECTS[finalKey] = { name: `${icon} ${fanName} (${dir.substring(0,20)})`, questions: qs };
            adminPanel.persistSubject(finalKey);

            // 2. Config ga qo'shish (subjectsByDirection)
            const cfg = getConfig();
            if (!cfg.subjectsByDirection[dir]) cfg.subjectsByDirection[dir] = [];
            const already = cfg.subjectsByDirection[dir].find(x => x.key === subKey);
            if (!already) cfg.subjectsByDirection[dir].push({ name: fanName, icon, key: subKey });
            saveConfig(cfg);

            s.waitingForSubjectQuestions = false; s.newSubName = null; s.newSubDir = null; s.newSubKey = null; s.newSubIcon = null;
            await ctx.replyWithHTML(`✅ <b>${escapeHTML(icon)} ${escapeHTML(fanName)}</b> fani qo'shildi!\n🔑 Kalit: <code>${finalKey}</code>\n📝 Savollar: ${qs.length} ta`);
            return ctx.reply('🛠 Admin Panel:', adminMainKeyboard(getDb()));
        } catch(e) { return ctx.reply(`❌ JSON formati noto'g'ri! Xato: ${e.message}\n\nTekshirib qaytadan yuboring yoki /skip:`); }
    }

    // ─── ADMIN: Config boshqaruv qadamlari ───────────────────
    if (isAdmin(userId) && s.adminStep === 'wait_new_univ') {
        s.adminStep = null;
        const cfg = getConfig();
        if (cfg.universities.includes(msgText)) return ctx.reply('❌ Bu universitet allaqachon mavjud!', adminMainKeyboard(getDb()));
        cfg.universities.push(msgText);
        if (!cfg.directionsByUniv[msgText]) cfg.directionsByUniv[msgText] = {'1-kurs':[],'2-kurs':[],'3-kurs':[],'4-kurs':[]};
        saveConfig(cfg);
        return ctx.replyWithHTML(`✅ <b>"${escapeHTML(msgText)}"</b> qo'shildi!\nEndi 🎓 Yo'nalishlar orqali yo'nalish qo'shing.`, adminMainKeyboard(getDb()));
    }
    // ─── ADMIN: Yangi majburiy kanal qo'shish ────────────────
    if (isAdmin(userId) && s.adminStep === 'wait_new_channel') {
        s.adminStep = null;
        const parsed = parseChannelInput(msgText);
        if (!parsed || (!parsed.id && !parsed.link)) {
            return ctx.reply("❌ Noto'g'ri link. Masalan: https://t.me/kanal yoki @kanal", adminMainKeyboard(getDb()));
        }
        const chs = getRequiredChannels();
        const dup = chs.some(c =>
            (c.id && parsed.id && String(c.id).toLowerCase() === String(parsed.id).toLowerCase()) ||
            (c.link && parsed.link && c.link.toLowerCase() === parsed.link.toLowerCase())
        );
        if (dup) return ctx.reply("❌ Bu kanal allaqachon ro'yxatda mavjud!", adminMainKeyboard(getDb()));

        // To'liq original linkni saqlaymiz (masalan bot start linki: ...?start=xxx)
        let fullLink = msgText.trim();
        if (!/^https?:\/\//i.test(fullLink)) {
            if (fullLink.startsWith('@')) fullLink = 'https://t.me/' + fullLink.slice(1);
            else if (/t(?:elegram)?\.me\//i.test(fullLink)) fullLink = 'https://' + fullLink.replace(/^\/+/, '');
            else if (parsed.link) fullLink = parsed.link;
        }

        // Tanlovni saqlab, turini so'raymiz
        s.adminTmpChannel = { id: parsed.id, name: parsed.name, parsedLink: parsed.link, fullLink };
        return ctx.replyWithHTML(
            "Bu kanal qanday bo'lsin?\n\n" +
            "🔒 <b>Majburiy</b> — bot kanalda admin bo'lishi va obunani tekshiradi (qo'shilmaganlar o'tolmaydi).\n" +
            "🔓 <b>Majburiy emas</b> — boshqa bot/link uchun. Tekshirib bo'lmaydi — foydalanuvchi shunchaki linkka kirib start bosadi.",
            Markup.inlineKeyboard([
                [Markup.button.callback('🔒 Majburiy', 'ch_type_verify')],
                [Markup.button.callback('🔓 Majburiy emas', 'ch_type_link')],
            ])
        );
    }
    if (isAdmin(userId) && s.adminStep === 'wait_new_dir_kurs') {
        const kurs = msgText;
        const validKurs = ['1-kurs','2-kurs','3-kurs','4-kurs','barchasi'];
        if (!validKurs.includes(kurs)) return ctx.reply('⚠️ 1-kurs, 2-kurs, 3-kurs, 4-kurs yoki barchasi deb kiriting:');
        s.adminTmpKurs = kurs;
        s.adminStep = 'wait_new_dir_name';
        return ctx.reply(`"${s.adminTmpUniv}" uchun ${kurs === 'barchasi' ? 'barcha kurslarga' : kurs+'ga'} qo'shiladigan yo'nalish nomini kiriting:`,
            Markup.keyboard([['🚫 Bekor qilish']]).resize());
    }
    if (isAdmin(userId) && s.adminStep === 'wait_new_dir_name') {
        s.adminStep = null;
        const univ = s.adminTmpUniv;
        const kurs = s.adminTmpKurs;
        const cfg = getConfig();
        if (!cfg.directionsByUniv[univ]) cfg.directionsByUniv[univ] = {'1-kurs':[],'2-kurs':[],'3-kurs':[],'4-kurs':[]};
        const kursList = kurs === 'barchasi' ? ['1-kurs','2-kurs','3-kurs','4-kurs'] : [kurs];
        kursList.forEach(k => {
            if (!cfg.directionsByUniv[univ][k]) cfg.directionsByUniv[univ][k] = [];
            if (!cfg.directionsByUniv[univ][k].includes(msgText)) cfg.directionsByUniv[univ][k].push(msgText);
        });
        saveConfig(cfg);
        return ctx.replyWithHTML(`✅ <b>"${escapeHTML(msgText)}"</b> yo'nalishi qo'shildi (${escapeHTML(univ)}, ${kurs}).\n\nFan qo'shish uchun 📖 Fanlar boshqaruviga o'ting.`, adminMainKeyboard(getDb()));
    }
    if (isAdmin(userId) && s.adminStep === 'wait_del_dir_name') {
        s.adminStep = null;
        const univ = s.adminTmpUniv;
        const cfg = getConfig();
        let removed = 0;
        const kl = ['1-kurs','2-kurs','3-kurs','4-kurs'];
        kl.forEach(k => {
            const before = (cfg.directionsByUniv[univ]?.[k]||[]).length;
            if (cfg.directionsByUniv[univ]?.[k]) cfg.directionsByUniv[univ][k] = cfg.directionsByUniv[univ][k].filter(d => d !== msgText);
            removed += before - (cfg.directionsByUniv[univ]?.[k]||[]).length;
        });
        saveConfig(cfg);
        return ctx.reply(removed ? `✅ "${escapeHTML(msgText)}" o'chirildi (${removed} kursdan).` : `❌ "${escapeHTML(msgText)}" topilmadi.`, adminMainKeyboard(getDb()));
    }
    if (isAdmin(userId) && s.adminStep === 'wait_new_semester') {
        s.adminStep = null;
        const cfg = getConfig();
        if (cfg.semesters.includes(msgText)) return ctx.reply('❌ Bu semestr allaqachon mavjud!', adminMainKeyboard(getDb()));
        cfg.semesters.push(msgText);
        saveConfig(cfg);
        return ctx.replyWithHTML(`✅ <b>"${escapeHTML(msgText)}"</b> semestrlar ro'yxatiga qo'shildi.\n📅 Semestrlar bo'limida yoqishingiz mumkin.`, adminMainKeyboard(getDb()));
    }
    if (isAdmin(userId) && s.adminStep === 'wait_fan_add_name') {
        s.adminStep = 'wait_fan_add_icon';
        s.adminTmpFanName = msgText;
        return ctx.reply(`"${msgText}" fani uchun icon kiriting (masalan: 📊):`,
            Markup.keyboard([['📊','📝','📜'],['➕','🧲','💻'],['📚','🔬','📐'],['🚫 Bekor qilish']]).resize());
    }
    if (isAdmin(userId) && s.adminStep === 'wait_fan_add_icon') {
        s.adminStep = null;
        const dir = s.adminTmpDir;
        const sem = s.adminTmpSem || '1-semestr';   // ← semestrni olish
        const fanName = s.adminTmpFanName;
        const icon = msgText;
        const subKey = fanName.toLowerCase().replace(/[^a-z0-9]/g,'_').replace(/_+/g,'_');
        const yonalishKey = dir.toLowerCase().trim().replace(/'/g,'').replace(/ /g,'_');
        const finalKey = `${yonalishKey}_${subKey}`;
        // Config ga semestrga qo'shish
        const cfg = getConfig();
        if (!cfg.subjectsByDirection[dir]) cfg.subjectsByDirection[dir] = {};
        // Eski flat format bo'lsa, yangi formatga o'tkazish
        if (Array.isArray(cfg.subjectsByDirection[dir])) {
            const old = cfg.subjectsByDirection[dir];
            cfg.subjectsByDirection[dir] = { '1-semestr': old, '2-semestr': [] };
        }
        if (!cfg.subjectsByDirection[dir][sem]) cfg.subjectsByDirection[dir][sem] = [];
        const already = cfg.subjectsByDirection[dir][sem].find(x => x.key === subKey);
        if (!already) cfg.subjectsByDirection[dir][sem].push({name:fanName, icon, key:subKey});
        saveConfig(cfg);
        // subjects.json ga bo'sh fan qo'shish (savolsiz)
        if (!SUBJECTS[finalKey]) { SUBJECTS[finalKey] = {name:`${icon} ${fanName}`, questions:[]}; adminPanel.persistSubject(finalKey); }
        return ctx.replyWithHTML(
            `✅ <b>${icon} ${escapeHTML(fanName)}</b> fani qo'shildi!\n` +
            `📅 Semestr: <b>${sem}</b>\n` +
            `🔑 Kalit: <code>${finalKey}</code>`,
            adminMainKeyboard(getDb())
        );
    }


    if (isAdmin(userId) && s.adminStep === 'wait_fan_new_dir_name') {
        s.adminStep = 'wait_fan_add_name';
        s.adminTmpDir = msgText;
        const cfg = getConfig();
        if (!cfg.subjectsByDirection[msgText]) { cfg.subjectsByDirection[msgText]=[]; saveConfig(cfg); }
        return ctx.reply(`"${escapeHTML(msgText)}" yo'nalishi uchun fan nomini kiriting:`, Markup.keyboard([['🚫 Bekor qilish']]).resize());
    }

    // ✅ TO'G'RI: Admin sohta ball — o'ziga (user.score ga yozadi!)
    if (isAdmin(userId) && s.adminStep === 'wait_fake_score_amount_self') {
        const amount = parseFloat(msgText);
        if (isNaN(amount) || amount <= 0) return ctx.reply('❌ Noto\'g\'ri miqdor! Musbat raqam kiriting:');
        const db = getDb();
        if (!db.users[userId]) db.users[userId] = { id:userId, name:'Admin', username:ctx.from.username||'admin', score:0, totalTests:0, totalCorrect:0, totalWrong:0 };
        const u = db.users[userId];
        const before = parseFloat(u.score||0).toFixed(1);
        u.score        = (u.score        || 0) + amount;
        u.totalTests   = (u.totalTests   || 0) + 1;
        u.totalCorrect = (u.totalCorrect || 0) + amount;
        saveDb(db);
        s.adminStep = null; s.fakeScoreTarget = null;
        await ctx.replyWithHTML(`✅ <b>Ball muvaffaqiyatli qo'shildi!</b>\n\n👤 Admin (o'zingiz)\n💰 Qo'shildi: <b>+${amount}</b> ball\n📊 Oldingi: <b>${before}</b>\n🏆 Yangi: <b>${parseFloat(u.score).toFixed(1)}</b>`);
        return ctx.reply('🛠 Admin Panel', adminMainKeyboard(getDb()));
    }
    // ✅ TO'G'RI: Admin sohta ball — boshqa user TG ID
    if (isAdmin(userId) && s.adminStep === 'wait_fake_score_tgid') {
        const rawInput = msgText.trim();
        const targetId = parseInt(rawInput);
        if (isNaN(targetId)) return ctx.reply('Notogri ID! Faqat raqam kiriting:');

        const db  = getDb();
        const wu  = getWebUsers();

        // Virtual ID 7777 = Mercury (web-only)
        const WEB_VIRTUAL_IDS = { 7777: 'mercury', 3333: 'cmbk' };

        if (WEB_VIRTUAL_IDS[targetId]) {
            const wKey = WEB_VIRTUAL_IDS[targetId];
            const wUser = wu[wKey];
            if (!wUser) return ctx.replyWithHTML(`ID: ${targetId} - bu foydalanuvchi topilmadi.`);
            s.fakeScoreUserId  = targetId;
            s.fakeScoreIsWeb   = true;   // web-only belgisi
            s.fakeScoreWebKey  = wKey;
            s.adminStep        = 'wait_fake_score_amount_other';
            return ctx.replyWithHTML(
                `Foydalanuvchi topildi!

` +
                `Ism: <b>${escapeHTML(wUser.name||wKey)}</b>
` +
                `Nikname: <b>@${escapeHTML(wUser.nickname||wKey)}</b>
` +
                `ID: <code>${targetId}</code> (web-only)
` +
                `Joriy ball: <b>${parseFloat(wUser.score||0).toFixed(1)}</b>

` +
                `Qoshmoqchi bolgan ball miqdorini kiriting:`
            );
        }

        const user = db.users[targetId];
        if (!user) {
            // web_users dan ham qidirish (nickname yoki username bo'yicha)
            const wByNick = Object.entries(wu).find(([,u])=>
                String(u.tgId)===String(targetId) ||
                (u.nickname||'').toLowerCase()===rawInput.toLowerCase() ||
                (u.username||'').toLowerCase()===rawInput.toLowerCase()
            );
            if(wByNick){
                const [wKey2, wUser2] = wByNick;
                s.fakeScoreUserId = targetId;
                s.fakeScoreIsWeb  = true;
                s.fakeScoreWebKey = wKey2;
                s.adminStep       = 'wait_fake_score_amount_other';
                return ctx.replyWithHTML(
                    `Foydalanuvchi topildi!

` +
                    `Ism: <b>${escapeHTML(wUser2.name||wKey2)}</b>
` +
                    `Nikname: <b>@${escapeHTML(wUser2.nickname||wKey2)}</b>
` +
                    `Joriy ball: <b>${parseFloat(wUser2.score||0).toFixed(1)}</b>

` +
                    `Qoshmoqchi bolgan ball miqdorini kiriting:`
                );
            }
            return ctx.replyWithHTML(`ID: ${targetId} li foydalanuvchi topilmadi.`);
        }
        s.fakeScoreUserId = targetId;
        s.fakeScoreIsWeb  = false;
        s.adminStep       = 'wait_fake_score_amount_other';
        return ctx.replyWithHTML(
            `Foydalanuvchi topildi!

` +
            `Ism: <b>${escapeHTML(user.name||'Nomalum')}</b>
` +
            `ID: <code>${targetId}</code>
` +
            `Joriy ball: <b>${parseFloat(user.score||0).toFixed(1)}</b>

` +
            `Qoshmoqchi bolgan ball miqdorini kiriting:`
        );
    }
    if (isAdmin(userId) && s.adminStep === 'wait_fake_score_amount_other') {
        const amount = parseFloat(msgText);
        const targetId  = s.fakeScoreUserId;
        const isWebUser = s.fakeScoreIsWeb || false;
        const webKey    = s.fakeScoreWebKey || null;

        if (isNaN(amount) || amount <= 0) return ctx.reply('Notogri miqdor! Musbat raqam kiriting:');
        if (!targetId) { s.adminStep=null; return ctx.reply('Xatolik. Qaytadan urinib koring.'); }

        s.adminStep=null; s.fakeScoreUserId=null; s.fakeScoreIsWeb=null; s.fakeScoreWebKey=null;

        if (isWebUser && webKey) {
            // Web-only foydalanuvchi (Mercury va boshqalar)
            const wu = getWebUsers();
            const wUser = wu[webKey];
            if (!wUser) return ctx.reply('Foydalanuvchi topilmadi.');
            const before = parseFloat(wUser.score||0).toFixed(1);
            wUser.score        = (parseFloat(wUser.score)||0)   + amount;
            wUser.totalTests   = (parseInt(wUser.totalTests)||0) + 1;
            wUser.totalCorrect = (parseInt(wUser.totalCorrect)||0) + amount;
            wu[webKey] = wUser;
            saveWebUsers(wu);
            await ctx.replyWithHTML(
                `Ball qoshildi!

` +
                `Foydalanuvchi: <b>${escapeHTML(wUser.name||webKey)}</b>
` +
                `Nikname: <b>@${escapeHTML(wUser.nickname||webKey)}</b>
` +
                `Qoshildi: <b>+${amount}</b> ball
` +
                `Oldingi: <b>${before}</b>
` +
                `Yangi: <b>${parseFloat(wUser.score).toFixed(1)}</b>`
            );
        } else {
            // Oddiy TG foydalanuvchi
            const db = getDb();
            const user = db.users[targetId];
            if (!user) return ctx.reply('Foydalanuvchi topilmadi.');
            const before = parseFloat(user.score||0).toFixed(1);
            user.score        = (user.score        || 0) + amount;
            user.totalTests   = (user.totalTests   || 0) + 1;
            user.totalCorrect = (user.totalCorrect || 0) + amount;
            saveDb(db);
            await ctx.replyWithHTML(
                `Ball qoshildi!

` +
                `Foydalanuvchi: <b>${escapeHTML(user.name)}</b>
` +
                `TG ID: <code>${targetId}</code>
` +
                `Qoshildi: <b>+${amount}</b> ball
` +
                `Oldingi: <b>${before}</b>
` +
                `Yangi: <b>${parseFloat(user.score).toFixed(1)}</b>`
            );
        }
        return ctx.reply('Admin Panel', adminMainKeyboard(getDb()));
    }
    // Admin — musobaqa steps
    if (isAdmin(userId)) {
        if (s.adminStep === 'wait_tour_date') { if(msgText==='🚫 Bekor qilish'){s.adminStep=null;return ctx.reply('Bekor qilindi.');} s.tourDate=msgText; s.adminStep='wait_tour_time'; return ctx.reply('🕒 Musobaqa boshlanish soatini kiriting (masalan: 15:00):'); }
        if (s.adminStep === 'wait_tour_time') { s.tourTime=msgText; s.adminStep='wait_tour_count'; return ctx.reply('📝 Jami testlar sonini kiriting (masalan: 50):'); }
        if (s.adminStep === 'wait_tour_count') { if(isNaN(msgText))return ctx.reply('❌ Faqat raqam kiriting:'); s.tourCount=msgText; s.adminStep=null; return ctx.replyWithHTML(`🏆 <b>Yangi musobaqa tafsilotlari:</b>\n\n📅 ${s.tourDate}\n🕒 ${s.tourTime}\n📝 ${s.tourCount} ta\n\nTasdiqlaysizmi?`, Markup.inlineKeyboard([[Markup.button.callback('🟢 Tasdiqlash','confirm_tour'),Markup.button.callback('🔴 Rad etish','reject_tour')]])); }
        if (s.adminStep === 'wait_unvip_id') {
            if (msgText === '🚫 Bekor qilish') { s.adminStep = null; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
            const unvipId = parseInt(msgText);
            if (isNaN(unvipId)) return ctx.reply('❌ Faqat Telegram ID (raqam) kiriting:');
            s.adminStep = null;
            const db = getDb();
            const userName = db.users[unvipId]?.name || `ID: ${unvipId}`;
            // Bot db dan VIP olib tashlash
            if (db.users[unvipId]) {
                db.users[unvipId].isVip = false;
                db.users[unvipId].vipEnd = null;
                saveDb(db);
            }
            // vipUsers arraydan olib tashlash
            const wasVip = vipUsers.includes(unvipId);
            vipUsers = vipUsers.filter(id => id !== unvipId);
            saveVip();
            // Web users ham yangilash
            const wu = getWebUsers();
            const found2 = Object.entries(wu).find(([,u]) => String(u.tgId) === String(unvipId));
            if (found2) { wu[found2[0]].isVip = false; wu[found2[0]].vipEnd = null; saveWebUsers(wu); }
            if (!wasVip) return ctx.reply(`❌ ${escapeHTML(userName)} VIP emas edi.`, adminMainKeyboard(getDb()));
            await ctx.telegram.sendMessage(unvipId,
                `ℹ️ <b>VIP a'zoligingiz tugadi.</b>\n\nVIP statusingiz admin tomonidan olib tashlandi.\nTo'lov qilish orqali qayta VIP bo'lishingiz mumkin.`,
                {parse_mode:'HTML'}
            ).catch(()=>{});
            return ctx.reply(`✅ <b>${escapeHTML(userName)}</b> VIP dan chiqarildi.`, {parse_mode:'HTML', ...adminMainKeyboard(getDb())});
        }
        if (s.adminStep === 'wait_vip_price') {
            if (msgText === '🚫 Bekor qilish') { s.adminStep = null; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
            const newPrice = parseInt(msgText.replace(/\s/g,''));
            if (isNaN(newPrice) || newPrice < 100) return ctx.reply('❌ Narx noto\'g\'ri. Kamida 100 so\'m bo\'lishi kerak:');
            s.adminStep = null;
            const cfg = getConfig();
            cfg.vipPrice = newPrice;
            saveConfig(cfg);
            return ctx.reply(`✅ VIP narxi yangilandi: <b>${newPrice.toLocaleString('uz-UZ')} so'm</b>`, {parse_mode:'HTML', ...adminMainKeyboard(getDb())});
        }
        if (s.adminStep === 'wait_vip_id') {
            if (msgText === '🚫 Bekor qilish') { s.adminStep = null; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
            const vipId = parseInt(msgText);
            if (isNaN(vipId)) return ctx.reply('❌ Faqat Telegram ID (raqam) kiriting:');
            s.adminStep = null;
            const db = getDb();
            const now = Date.now();
            const vipEnd = now + 30 * 24 * 60 * 60 * 1000; // 30 kun
            const fmt = (ms) => new Date(ms).toLocaleDateString('uz-UZ');
            const userName = db.users[vipId]?.name || `ID: ${vipId}`;
            if (db.users[vipId]) {
                db.users[vipId].isVip = true;
                db.users[vipId].vipStart = now;
                db.users[vipId].vipEnd = vipEnd;
                saveDb(db);
            }
            if (!vipUsers.includes(vipId)) { vipUsers.push(vipId); saveVip(); }
            // Web users ham yangilash
            const wu = getWebUsers();
            const found = Object.entries(wu).find(([,u]) => String(u.tgId) === String(vipId));
            if (found) { wu[found[0]].isVip = true; wu[found[0]].vipStart = now; wu[found[0]].vipEnd = vipEnd; saveWebUsers(wu); }
            await ctx.telegram.sendMessage(vipId,
                `🎉 <b>VIP a'zolik berildi!</b>\n\n👤 Siz admin tomonidan VIP a'zo qildingiz!\n📅 Boshlanish: <b>${fmt(now)}</b>\n⏳ Tugaydi: <b>${fmt(vipEnd)}</b>\n\n✅ Endi barcha imkoniyatlardan foydalanishingiz mumkin!`,
                {parse_mode:'HTML'}
            ).catch(()=>{});
            return ctx.reply(`✅ <b>${escapeHTML(userName)}</b> VIP qilindi!\n📅 ${fmt(now)} — ${fmt(vipEnd)}`, {parse_mode:'HTML', ...adminMainKeyboard(getDb())});
        }
        if (s.adminStep === 'wait_delete_id') {
            const delId = parseInt(msgText); s.adminStep = null;
            const db = getDb();
            if (db.users[delId]) { const userName=db.users[delId].name||'Foydalanuvchi'; delete db.users[delId]; saveDb(db); return ctx.reply(`✅ Foydalanuvchi (${escapeHTML(userName)}, ID: ${delId}) o'chirildi.`); }
            return ctx.reply("❌ Bunday ID li foydalanuvchi topilmadi.");
        }
        if (s.adminStep === 'wait_block_id') {
            if (msgText === '🚫 Bekor qilish') { s.adminStep = null; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
            const blockId = parseInt(msgText);
            if (isNaN(blockId)) return ctx.reply('❌ Faqat raqam (ID) kiriting:');
            s.adminStep = null;
            const db = getDb();
            const targetUser = db.users[blockId];
            const targetName = targetUser?.name || `ID: ${blockId}`;
            // Confirm before blocking
            s.pendingBlockId = blockId;
            s.pendingBlockName = targetName;
            return ctx.replyWithHTML(
                `🚫 <b>${escapeHTML(targetName)}</b> (ID: <code>${blockId}</code>) foydalanuvchini bloklashni tasdiqlaysizmi?`,
                Markup.inlineKeyboard([[Markup.button.callback('🔴 Ha, bloklash','confirm_block'),Markup.button.callback('🟢 Yo\'q','cancel_block')]])
            );
        }
        if (s.adminStep === 'wait_unblock_id') {
            if (msgText === '🚫 Bekor qilish') { s.adminStep = null; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
            const unblockId = parseInt(msgText);
            if (isNaN(unblockId)) return ctx.reply('❌ Faqat raqam (ID) kiriting:');
            s.adminStep = null;
            const blocked = getBlocked();
            const wasBlocked = blocked.includes(unblockId) || blocked.includes(String(unblockId));
            if (!wasBlocked) return ctx.reply('❌ Bu foydalanuvchi bloklangan emas.', adminMainKeyboard(getDb()));
            const db2 = getDb();
            const unblockedName = db2.users[unblockId]?.name || db2.users[String(unblockId)]?.name || `ID: ${unblockId}`;
            const newBlocked = blocked.filter(b => String(b) !== String(unblockId));
            saveBlocked(newBlocked);
            // Reset fake check count
            if (db2.users[unblockId]) db2.users[unblockId].fakeCheckCount = 0;
            if (db2.users[String(unblockId)]) db2.users[String(unblockId)].fakeCheckCount = 0;
            saveDb(db2);
            // Notify unblocked user
            await ctx.telegram.sendMessage(unblockId, '🔓 Siz botdan blok olib tashlandi. Endi botdan foydalanishingiz mumkin!').catch(()=>{});
            return ctx.reply(`✅ <b>${escapeHTML(unblockedName)}</b> blokdan chiqarildi.`, {parse_mode:'HTML', ...adminMainKeyboard(getDb())});
        }
    }
    // ─── ADMIN: Savol qo'shish (bot orqali) ──────────────────
    if (isAdmin(userId) && s.adminStep === 'wait_addq_subject') {
        if (msgText === '🚫 Bekor qilish') { s.adminStep = null; s.addQData = {}; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
        if (!SUBJECTS[msgText]) return ctx.reply('❌ Bunday fan topilmadi. Ro\'yxatdan tanlang:');
        s.addQData = { subjectKey: msgText };
        s.adminStep = 'wait_addq_text';
        return ctx.reply(`✅ Fan: <b>${escapeHTML(msgText)}</b>\n\nSavol matnini kiriting:`, {parse_mode:'HTML', ...Markup.keyboard([['🚫 Bekor qilish']]).resize()});
    }
    if (isAdmin(userId) && s.adminStep === 'wait_addq_text') {
        if (msgText === '🚫 Bekor qilish') { s.adminStep = null; s.addQData = {}; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
        s.addQData.q = msgText;
        s.adminStep = 'wait_addq_correct';
        return ctx.reply(`❓ Savol: <b>${escapeHTML(msgText)}</b>\n\n✅ To\'g\'ri javobni kiriting:`, {parse_mode:'HTML', ...Markup.keyboard([['🚫 Bekor qilish']]).resize()});
    }
    if (isAdmin(userId) && s.adminStep === 'wait_addq_correct') {
        if (msgText === '🚫 Bekor qilish') { s.adminStep = null; s.addQData = {}; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
        s.addQData.a = msgText;
        s.adminStep = 'wait_addq_wrong1';
        return ctx.reply(`✅ To\'g\'ri javob: <b>${escapeHTML(msgText)}</b>\n\n❌ 1-xato javobni kiriting:`, {parse_mode:'HTML', ...Markup.keyboard([['🚫 Bekor qilish']]).resize()});
    }
    if (isAdmin(userId) && s.adminStep === 'wait_addq_wrong1') {
        if (msgText === '🚫 Bekor qilish') { s.adminStep = null; s.addQData = {}; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
        s.addQData.wrong1 = msgText;
        s.adminStep = 'wait_addq_wrong2';
        return ctx.reply(`❌ 2-xato javobni kiriting:`, Markup.keyboard([['🚫 Bekor qilish']]).resize());
    }
    if (isAdmin(userId) && s.adminStep === 'wait_addq_wrong2') {
        if (msgText === '🚫 Bekor qilish') { s.adminStep = null; s.addQData = {}; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
        s.addQData.wrong2 = msgText;
        s.adminStep = 'wait_addq_wrong3';
        return ctx.reply(`❌ 3-xato javobni kiriting:`, Markup.keyboard([['🚫 Bekor qilish']]).resize());
    }
    if (isAdmin(userId) && s.adminStep === 'wait_addq_wrong3') {
        if (msgText === '🚫 Bekor qilish') { s.adminStep = null; s.addQData = {}; return ctx.reply('Bekor qilindi.', adminMainKeyboard(getDb())); }
        s.addQData.wrong3 = msgText;
        s.adminStep = null;
        const d = s.addQData || {};
        const newQ = { q: d.q, options: [d.a, d.wrong1, d.wrong2, d.wrong3], a: d.a };
        if (!SUBJECTS[d.subjectKey]) { s.addQData = {}; return ctx.reply('❌ Fan topilmadi!'); }
        SUBJECTS[d.subjectKey].questions.push(newQ);
        adminPanel.persistSubject(d.subjectKey);
        s.addQData = {};
        const total = SUBJECTS[d.subjectKey].questions.length;
        return ctx.replyWithHTML(
            `✅ <b>Savol muvaffaqiyatli qo\'shildi!</b>\n\n📚 Fan: <b>${escapeHTML(d.subjectKey)}</b>\n❓ Savol: ${escapeHTML(d.q)}\n✅ To\'g\'ri: <b>${escapeHTML(d.a)}</b>\n\n📊 Jami savollar: <b>${total} ta</b>`,
            adminMainKeyboard(getDb())
        );
    }
    // ─── Dinamik fan tanlash (config dan) ────────────────────
   
{
    const db0 = getDb();
    const user0 = db0.users[userId];

    if (user0?.isRegistered) {

        const cfg0 = getConfig();

        const yonalish =
            user0.yonalish || '';

        const semester =
            user0.semester || '2-semestr';

        // FANLARNI OLISH
        let dirSubs = getSubjectsBySemester(
            cfg0,
            yonalish,
            semester
        );

        // ESKI YO'NALISH FIX
        if (!dirSubs.length) {

            const baseYonalish = yonalish
                .replace(/\s+[12]-semestr$/i, '')
                .trim();

            dirSubs = getSubjectsBySemester(
                cfg0,
                baseYonalish,
                semester
            );
        }

        // FAN TOPISH
        // Hamma uchun umumiy fanlar (eski klaviaturadagi fan tugmasi) → fan sahifasi
        const globalHit = (cfg0.globalSubjects || []).find(sub => msgText === `${sub.icon} ${sub.name}`);
        if (globalHit) return study.showSubject(ctx, globalHit.key, false);

        const matchedSub = dirSubs.find(sub =>
            msgText === `${sub.icon} ${sub.name}`
        );

        if (matchedSub) {

            // PULLIK REJIM
            if (
                isBotPaidMode &&
                !vipUsers.includes(userId) &&
                !isAdmin(userId)
            ) {

                return ctx.reply(
                    "⚠️ Bot hozirda pullik rejimda.",

                    Markup.inlineKeyboard([
                        [
                            Markup.button.callback(
                                '💎 VIP sotib olish ✨',
                                'buy_vip'
                            )
                        ]
                    ])
                );
            }

            // FINAL SUBJECT KEY
            const finalKey = matchedSub.key;

            console.log(
                '[FAN]',
                yonalish,
                semester,
                finalKey
            );

            // SUBJECT TEKSHIRISH
            if (
                SUBJECTS[finalKey] &&
                SUBJECTS[finalKey].questions &&
                SUBJECTS[finalKey].questions.length
            ) {

                s.currentSubject = finalKey;

                s.userName =
                    (user0.name &&
                     isValidName(user0.name))
                    ? user0.name
                    : (ctx.from.first_name || 'Talaba');

                // TURBO
                if (s.isTurbo) {

                    s.activeList = shuffle([
                        ...SUBJECTS[finalKey].questions
                    ]);

                    s.index = 0;
                    s.score = 0;
                    s.wrongs = [];

                    return sendQuestion(ctx, true);
                }

                // ODDIY TEST
                return ctx.reply(

                    `Tayyormisiz?\n\n` +
                    `${matchedSub.icon} ${matchedSub.name}`,

                    Markup.keyboard([
                        ["⚡️ Blitz (25)", "📝 To'liq test"],
                        ['⬅️ Orqaga (Fanlar)']
                    ]).resize()
                );
            }

            // SUBJECT YO'Q
            console.log(
                '[SUBJECT TOPILMADI]',
                finalKey
            );

            return ctx.reply(

                `⚠️ "${matchedSub.name}" ` +
                `fani uchun savollar topilmadi.\n\n` +

                `KEY: ${finalKey}`
            );
        }
    }
}

 const db = getDb();
    const user = db.users[userId];
    if (!user || !user.isRegistered) {
        if (!db.users[userId]) { db.users[userId]={id:userId,step:'wait_name',isRegistered:false,score:0,username}; saveDb(db); }
        const cu = db.users[userId];
        if (cu.step === 'wait_name') {
            // ✅ Faqat 2-semestr tugmalari forbidden listda
            const forbidden = ['💡 Dasturlash 2','🕌 Dinshunoslik','💭 Falsafa','⚡ Fizika 2','🔢 Hisob',"🗄️ Ma'lumotlar tuzilmasi",'🌐 English','📊 Reyting','👤 Profil','⚙️ Sozlamalar'];
            if (forbidden.includes(msgText)) return ctx.reply("❌ Menyu tugmalarini bosmang! Ism va familiyangizni yozing:", Markup.removeKeyboard());
            if (!isValidName(msgText)) return ctx.replyWithHTML(`❌ <b>Bu ism sifatida qabul qilinmadi!</b>\n\nHaqiqiy ism va familiyangizni kiriting.\nMasalan: <i>Abdullayev Jasur</i>`, Markup.removeKeyboard());
            cu.name=msgText.trim();
            return askUnivOrKurs(ctx, cu, db, `Rahmat, ${msgText.trim()}!\n\n`);
        }
        if (cu.step === 'wait_univ') {
            const cfgU2 = getConfig();
            if(!cfgU2.universities.includes(msgText)) return ctx.reply('⚠️ Ro\'yxatdagi universitetni tanlang:');
            cu.univ=msgText; cu.step='wait_kurs'; saveDb(db);
            const ks = kursOptions(cu.univ); const kRows = []; for (let i=0; i<ks.length; i+=2) kRows.push(ks.slice(i, i+2));
            return ctx.reply('Nechanchi kurs?', Markup.keyboard(kRows).oneTime().resize());
        }
        if (cu.step === 'wait_kurs') {
            if(!kursOptions(cu.univ).includes(msgText)) return ctx.reply('⚠️ Kursni tugmalardan tanlang:');
            cu.kurs=msgText; cu.step='wait_yonalish'; saveDb(db);
            const cfgK = getConfig();
            const univDirs = cfgK.directionsByUniv?.[cu.univ] || {};
            const dirs = univDirs[msgText] || [];
            const dirRows = [];
            if (dirs.length) {
                for (let i=0; i<dirs.length; i+=2) { const r=[dirs[i]]; if(dirs[i+1]) r.push(dirs[i+1]); dirRows.push(r); }
            } else {
                const fallback=(msgText==='1-kurs'||msgText==='2-kurs')?[["Dasturiy Injiniring","Kiberxavfsizlik"],["Sun'iy intelekt"]]:[['Magistratura','Boshqa']];
                fallback.forEach(r=>dirRows.push(r));
            }
            return ctx.reply("Yo'nalishingizni tanlang:", Markup.keyboard(dirRows).oneTime().resize());
        }
        if (cu.step === 'wait_yonalish') {
            const allowedDirs = getConfig().directionsByUniv?.[cu.univ]?.[cu.kurs] || [];
            if (allowedDirs.length && !allowedDirs.includes(msgText)) return ctx.reply("⚠️ Yo'nalishni tugmalardan tanlang:");
            cu.yonalish = msgText;
            cu.semester = semesterForKurs(cu.kurs);
            cu.isRegistered = true;
            cu.step = 'completed';
            saveDb(db);
            stats.newUser();
            await ctx.reply("✅ Ro'yxatdan o'tildi!");
            await ctx.replyWithHTML(uploadFeature.FEATURE_INTRO).catch(()=>{});
 
            // ── Referral bonus ────────────────────────────────────
            if (cu.referralBonusPending && cu.referredBy) {
                const REFERRAL_BONUS = 50;
                const REFERRAL_VIP_MILESTONE = 20;
                const refId = cu.referredBy;
                const db2 = getDb();
                if (db2.users[refId]) {
                    db2.users[refId].score = (db2.users[refId].score || 0) + REFERRAL_BONUS;
                    db2.users[refId].referralCount = (db2.users[refId].referralCount || 0) + 1;
                    db2.users[userId].referralBonusPending = false;
                    const refCount = db2.users[refId].referralCount;
                    saveDb(db2);
                    await ctx.telegram.sendMessage(refId,
                        `🎉 <b>Do'stingiz ro'yxatdan o'tdi!</b>\n\n👥 Taklif qilganlaringiz soni: <b>${refCount} ta</b>\n🏆 Sizga <b>+${REFERRAL_BONUS} ball</b> berildi! 🎁\n\n${refCount < REFERRAL_VIP_MILESTONE ? `⭐ <b>${REFERRAL_VIP_MILESTONE - refCount} ta</b> do'st yana taklif qilsangiz — <b>1 oylik VIP</b> sovg'a!` : ''}`,
                        {parse_mode:'HTML'}
                    ).catch(()=>{});
                    if (refCount >= REFERRAL_VIP_MILESTONE && !db2.users[refId].referralVipGiven) {
                        const now2 = Date.now();
                        const vipEnd2 = now2 + 30 * 24 * 60 * 60 * 1000;
                        const db3 = getDb();
                        if (db3.users[refId]) {
                            db3.users[refId].isVip = true;
                            db3.users[refId].vipStart = now2;
                            db3.users[refId].vipEnd = vipEnd2;
                            db3.users[refId].referralVipGiven = true;
                            saveDb(db3);
                        }
                        if (!vipUsers.includes(refId)) { vipUsers.push(refId); saveVip(); }
                        const fmtR = (ms) => new Date(ms).toLocaleDateString('ru-RU');
                        await ctx.telegram.sendMessage(refId,
                            `🏆 <b>TABRIKLAYMIZ!</b>\n\n🎊 Siz <b>${REFERRAL_VIP_MILESTONE} ta do'st</b> taklif qildingiz!\n\n💎 Sizga <b>1 OYLIK VIP</b> sovg'a berildi!\n📅 Amal qilish muddati: <b>${fmtR(vipEnd2)}</b> gacha`,
                            {parse_mode:'HTML'}
                        ).catch(()=>{});
                    }
                }
            }
            // ─────────────────────────────────────────────────────
            return showSubjectMenu(ctx);
        }
    }
    if (user.step === 'edit_name') {
        if (!isValidName(msgText)) return ctx.replyWithHTML("❌ <b>Bu ism sifatida qabul qilinmadi!</b>\n\nHaqiqiy ism va familiyangizni kiriting:");
        user.name=msgText.trim(); user.step='completed'; saveDb(db);
        await ctx.reply(`✅ Ism o'zgartirildi: ${escapeHTML(msgText.trim())}`);
        return showSubjectMenu(ctx);
    }
  if (user.step === 'edit_semester') {
        const cfg = getConfig();
 
        // Yangi format: "Dasturiy Injiniring 2-semestr" kabi to'liq yo'nalish
        if (/\s+[12]-semestr$/i.test(msgText)) {
            user.yonalish = msgText;
            user.semester = msgText.match(/([12]-semestr)$/i)?.[1] || '1-semestr';
            user.step = 'completed';
            saveDb(db);
            await ctx.replyWithHTML(`✅ Yangilandi: <b>${escapeHTML(msgText)}</b>`);
            return showSubjectMenu(ctx);
        }
 
        // Eski format: faqat "1-semestr" yoki "2-semestr"
        const validSems = cfg.semesters || ['1-semestr', '2-semestr'];
        if (!validSems.includes(msgText)) return ctx.reply("⚠️ Semestrni ro'yxatdan tanlang:");
 
        // Hozirgi yo'nalish asosini saqlab semestrni yangilash
        const baseYonalish = (user.yonalish || '')
            .replace(/\s+[12]-semestr$/i, '')
            .trim();
        user.yonalish = `${baseYonalish} ${msgText}`;
        user.semester = msgText;
        user.step = 'completed';
        saveDb(db);
        await ctx.replyWithHTML(`✅ Yangilandi: <b>${escapeHTML(user.yonalish)}</b>`);
        return showSubjectMenu(ctx);
    }
    return next();
});

// ============================================================
// CRON — MUSOBAQA GLOBAL DEADLINE
// ============================================================
let tourDeadlineTimer = null;
function scheduleTourDeadline(deadlineMs) {
    if (tourDeadlineTimer) { clearTimeout(tourDeadlineTimer); tourDeadlineTimer = null; }
    const remaining = deadlineMs - Date.now();
    if (remaining <= 0) { setImmediate(() => forceFinishAllParticipants()); return; }
    console.log(`⏰ Deadline taymer: ${Math.round(remaining/1000)}s qoldi`);
    tourDeadlineTimer = setTimeout(() => forceFinishAllParticipants(), remaining);
}
async function forceFinishAllParticipants() {
    if (tourDeadlineTimer) { clearTimeout(tourDeadlineTimer); tourDeadlineTimer = null; }
    const db = getDb();
    const tour = db.tournament;
    if (!tour) return;
    const parts = tour.participants || [];
    let finished = 0;
    const chunkSize = 20;
    for (let i = 0; i < parts.length; i += chunkSize) {
        const chunk = parts.slice(i, i+chunkSize);
        await Promise.allSettled(chunk.map(async (uid) => {
            if (!db.users[uid]) return;
            const alreadyDone = db.users[uid].tourFinished;
            const score = db.users[uid].tourScore || 0;
            if (!alreadyDone) { db.users[uid].tourFinished = true; finished++; }
            try {
                await bot.telegram.sendMessage(uid,
                    `⏰ <b>MUSOBAQA VAQTI TUGADI!</b>\n\n📅 ${tour.date||'—'}\n👤 Sizning natijangiz: <b>${score} ball</b>\n${alreadyDone?'✅ Siz testni o\'z vaqtida yakunlagansiz.':'⚠️ Vaqt tugaganligi sababli test avtomatik yakunlandi.'}\n\n🏆 Natijalar tez orada e'lon qilinadi!`,
                    {parse_mode:'HTML'}
                );
            } catch {}
        }));
        if (i+chunkSize < parts.length) await new Promise(r => setTimeout(r,600));
    }
    db.tournament.isActive = false;
    saveDb(db);
    console.log(`✅ Deadline: ${finished} yangi yakunladi`);
}
// ── Haftalik progress xabari: har dushanba soat 09:00 ────────────────
cron.schedule('0 9 * * 1', async () => {
    try {
        const db = getDb();
        const users = Object.values(db.users).filter(u => u.isRegistered && u.id);
        const now = new Date();
        const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        const usersArr = users.sort((a,b) => (b.score||0) - (a.score||0));
        let sent = 0;
        const chunkSize = 20;
        for (let i = 0; i < usersArr.length; i += chunkSize) {
            const chunk = usersArr.slice(i, i+chunkSize);
            await Promise.allSettled(chunk.map(async (user) => {
                try {
                    const rank = usersArr.findIndex(u => String(u.id) === String(user.id)) + 1;
                    const weeklyTests = user.weeklyTests || 0;
                    const weeklyCorrect = user.weeklyCorrect || 0;
                    const weeklyWrong = user.weeklyWrong || 0;
                    const totalScore = parseFloat(user.score||0).toFixed(1);
                    const vipStatus = (user.isVip || vipUsers.includes(user.id)) ? '💎 VIP' : '🆓 Oddiy';
                    const msg = `📊 <b>HAFTALIK HISOBOTINGIZ</b>\n` +
                        `📅 ${now.toLocaleDateString('uz-UZ', {day:'2-digit',month:'2-digit',year:'numeric'})}\n\n` +
                        `👤 <b>${escapeHTML(user.name||'Talaba')}</b>\n` +
                        `⭐ Status: ${vipStatus}\n` +
                        `🏆 Umumiy ball: <b>${totalScore}</b>\n` +
                        `📈 Reyting: <b>${rank}-o'rin</b> (${usersArr.length} tadan)\n\n` +
                        `━━━━━━━━━━━━━━━\n` +
                        `📝 Bu hafta testlar: <b>${weeklyTests} ta</b>\n` +
                        `✅ To'g'ri javoblar: <b>${weeklyCorrect} ta</b>\n` +
                        `❌ Xato javoblar: <b>${weeklyWrong} ta</b>\n` +
                        `━━━━━━━━━━━━━━━\n\n` +
                        `💪 Davom eting! Har kuni mashq qiling!`;
                    await bot.telegram.sendMessage(user.id, msg, {parse_mode:'HTML'});
                    sent++;
                } catch {}
            }));
            if (i+chunkSize < usersArr.length) await new Promise(r => setTimeout(r, 500));
        }
        // Haftalik statistikani reset
        for (const user of usersArr) {
            if (db.users[user.id]) {
                db.users[user.id].weeklyTests = 0;
                db.users[user.id].weeklyCorrect = 0;
                db.users[user.id].weeklyWrong = 0;
            }
        }
        saveDb(db);
        console.log(`📊 Haftalik hisobot yuborildi: ${sent} ta foydalanuvchi`);
    } catch (err) {
        console.error('[WeeklyReport]', err.message);
    }
}, { timezone: 'Asia/Tashkent' });

// ── Session tozalash: har 15 daqiqada (30 daqiqa faoliyatsiz bo'lsa) ──
cron.schedule('*/15 * * * *', () => {
    const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 daqiqa
    const now = Date.now();
    let cleaned = 0;
    try {
        const sessionData = readJSON(PATHS.session, {sessions:{}});
        const sessions = sessionData.sessions || {};
        for (const key of Object.keys(sessions)) {
            const s = sessions[key]?.data || {};
            if (s.activeList && s.index !== undefined && s.index < (s.activeList.length||0)) {
                const lastActivity = s._lastActivity || 0;
                if (now - lastActivity > SESSION_TIMEOUT) {
                    // Test o'rtasida tashlab ketgan — sessionni tozalash
                    const uid = parseInt(key.replace(':',''));
                    if (uid && timers[uid]) { clearTimeout(timers[uid]); delete timers[uid]; }
                    sessions[key].data.activeList = null;
                    sessions[key].data.index = undefined;
                    sessions[key].data.score = 0;
                    sessions[key].data.wrongs = [];
                    sessions[key].data.isTurbo = false;
                    cleaned++;
                }
            }
        }
        if (cleaned > 0) writeJSON(PATHS.session, sessionData);
    } catch(e) { console.error('[session-cleanup]', e.message); }
});

cron.schedule('* * * * *', async () => {
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    const db = getDb();
    const tour = db.tournament;
    if (!tour?.isActive || !tour.time) return;
    if (tour.time === currentTime && !tour.started) {
        const totalMs = (tour.count||30) * 30 * 1000;
        const deadlineTime = Date.now() + totalMs;
        db.tournament.started = true; db.tournament.startedAt = Date.now(); db.tournament.deadlineTime = deadlineTime;
        saveDb(db);
        scheduleTourDeadline(deadlineTime);
        const parts = tour.participants || [];
        const chunkSize = 25;
        for (let i = 0; i < parts.length; i += chunkSize) {
            const chunk = parts.slice(i, i+chunkSize);
            await Promise.allSettled(chunk.map(uid =>
                bot.telegram.sendMessage(uid,
                    `🔔 <b>MUSOBAQA BOSHLANDI!</b>\n\n📅 <b>${tour.date}</b> · 🕒 <b>${tour.time}</b>\n📝 Savollar: <b>${tour.count} ta</b>\n⏱ Umumiy vaqt: <b>${Math.round(totalMs/60000)} daqiqa</b>\n\n⚠️ Testni boshlamasangiz, <b>0 ball</b> bilan yakunlanadi!\n\n👇 Testni boshlang:`,
                    {parse_mode:'HTML',...Markup.inlineKeyboard([[Markup.button.callback('🏁 TESTNI BOSHLASH ▶️','start_actual_tour')]])}
                ).catch(()=>{})
            ));
            if (i+chunkSize < parts.length) await new Promise(r => setTimeout(r,500));
        }
        return;
    }
    if (tour.started && tour.deadlineTime && Date.now() >= tour.deadlineTime && tour.isActive) {
        console.log('🏁 Cron zahira: deadline o\'tib ketgan, tugatmoqda...');
        await forceFinishAllParticipants();
    }
});
(async () => {
    await new Promise(r => setTimeout(r,3000));
    try {
        const db = getDb();
        const tour = db.tournament;
        if (tour?.isActive && tour.started && tour.deadlineTime) {
            const remaining = tour.deadlineTime - Date.now();
            if (remaining > 0) { console.log(`🔄 Bot restart: deadline tiklandi (${Math.round(remaining/1000)}s)`); scheduleTourDeadline(tour.deadlineTime); }
            else { console.log('⚠️ Bot restart: deadline o\'tib ketgan'); await forceFinishAllParticipants(); }
        }
    } catch (err) { console.error('[Restart recovery]', err.message); }
})();

// ============================================================
// EXPRESS API
// ============================================================

// ─── Foto ─────────────────────────────────────────────────────────
app.post('/api/save-photo', (req, res) => {
    try {
        const { username, photoData, isAdmin: isAdminUser } = req.body;
        if (!photoData) return res.status(400).json({error:'photoData kerak'});
        if (isAdminUser) { if (!isAdminReq(req)) { res.setHeader('X-Auth-Required', 'admin'); return res.status(401).json({ error: 'admin_auth_required' }); } }
        else if (!requireWebUser(req, res, username)) return;
        // Profil rasm hajm cheki: max 3MB
        if (photoData.length > 4 * 1024 * 1024) {
            return res.status(413).json({error:'Rasm hajmi juda katta (max 3MB)'});
        }
        const photos = getPhotos();
        const key = isAdminUser ? '__admin__' : username;
        if (!key) return res.status(400).json({error:'username kerak'});
        photos[key] = { data:photoData, updatedAt:Date.now() };
        savePhotos(photos);
        res.json({ success:true });
    } catch (err) { console.error('[Photo save]', err.message); res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/photos', (req, res) => {
    try {
        const photos = getPhotos();
        const result = {};
        const db = getDb();
        Object.keys(photos).forEach(key => { result[key] = photos[key].data; });
        Object.values(db.users).forEach(u => {
            if (u.username && u.name) {
                const clean = (u.username||'').replace('@','').toLowerCase();
                if (photos[clean]) result[u.name] = photos[clean].data;
            }
        });
        res.json(result);
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/telegram-photo/:userId', async (req, res) => {
    try {
        const userId = req.params.userId;
        const db = getDb();
        let targetId = null;
        if (/^\d+$/.test(userId)) { targetId = parseInt(userId); }
        else { for (const [id,u] of Object.entries(db.users||{})) { if ((u.name||'').toLowerCase().trim()===userId.toLowerCase().trim()) { targetId=parseInt(id); break; } } }
        if (!targetId) return res.status(404).json({error:'Foydalanuvchi topilmadi'});
        try {
            const photos = await bot.telegram.getUserProfilePhotos(targetId, {limit:1});
            if (!photos.total_count || !photos.photos[0]?.length) return res.status(404).json({error:"Rasm yo'q"});
            const fileId = photos.photos[0][photos.photos[0].length-1].file_id;
            const fileInfo = await bot.telegram.getFile(fileId);
            const fileUrl = `https://api.telegram.org/file/bot${BOT_TOKEN}/${fileInfo.file_path}`;
            const https = require('https');
            https.get(fileUrl, (imgRes) => { res.setHeader('Content-Type', imgRes.headers['content-type']||'image/jpeg'); res.setHeader('Cache-Control','public, max-age=3600'); imgRes.pipe(res); }).on('error', () => res.status(500).json({error:'Rasm yuklanmadi'}));
        } catch { res.status(404).json({error:'Rasm olinmadi'}); }
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});

// ─── Foydalanuvchilar ──────────────────────────────────────────────
app.get('/api/users-map', (req, res) => {
    try {
        const db = getDb();
        const result = {};
        Object.entries(db.users||{}).forEach(([id,u]) => { if (u.name) result[u.name.toLowerCase().trim()] = {id:parseInt(id), name:u.name, username:u.username||''}; });
        res.json(result);
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/user-stats', (req, res) => {
    const nameQ = (req.query.name||'').toLowerCase().trim();
    const usernameQ = (req.query.username||'').toLowerCase().trim();
    if (!nameQ && !usernameQ) return res.status(400).json({error:'name yoki username kerak'});
    const db = getDb();
    let user = null;
    if (nameQ) user = Object.values(db.users).find(u => (u.name||'').toLowerCase().trim() === nameQ);
    if (!user && usernameQ) user = Object.values(db.users).find(u => (u.username||'').toLowerCase().replace('@','').trim() === usernameQ.replace('@',''));
    if (!user) return res.status(404).json({error:'Topilmadi'});
    res.json({ score:user.score||0, totalTests:user.totalTests||0, totalCorrect:user.totalCorrect||null, totalWrong:user.totalWrong||null, univ:user.univ||'—', kurs:user.kurs||'—', yonalish:user.yonalish||'—', isVip:user.isVip||false, vipStart:user.vipStart||null, vipEnd:user.vipEnd||null, subjects:user.subjects||{}, semester: user.semester || '1-semestr', semester: user.semester || '2-semestr' });
});

function migrateSubjectsByDirection() {
    const cfg = getConfig();
    let changed = false;
    if (!cfg.subjectsByDirection) return;
 
    // Har bir yo'nalishni tekshirish
    Object.entries(cfg.subjectsByDirection).forEach(([dir, data]) => {
        if (Array.isArray(data)) {
            // Eski flat format → yangi semester formatiga o'tkazish
            // 1-semestr va 2-semestr ga bo'lish
            const sem1Keys = ['academic','history','math','physics','dasturlash','english'];
            const sem2Keys = ['dasturlash2','dinshunoslik','falsafa','fizika2','hisob','malumotlar_tuzilmasi','english2'];
 
            const sem1 = data.filter(s => sem1Keys.includes(s.key));
            const sem2 = data.filter(s => sem2Keys.includes(s.key));
            // Qolganlar ham 1-semstrga
            const others = data.filter(s => !sem1Keys.includes(s.key) && !sem2Keys.includes(s.key));
 
            cfg.subjectsByDirection[dir] = {
                '1-semestr': [...sem1, ...others],
                '2-semestr': sem2
            };
            changed = true;
            console.log(`[Migration] ${dir}: flat → semester format`);
        }
    });
 
    if (changed) {
        saveConfig(cfg);
        console.log('[Migration] subjectsByDirection yangilandi');
    }
}

// ─── Web Auth ──────────────────────────────────────────────────────
app.post('/api/web-auth/register', (req, res) => {
    try {
        const { username, name, password } = req.body;
        if (!username||!name||!password) return res.status(400).json({error:'missing_fields'});
        const u = username.toLowerCase().trim();
        if (!/^[a-z0-9_]{3,}$/.test(u)) return res.status(400).json({error:'invalid_username'});
        if (name.trim().length < 3) return res.status(400).json({error:'invalid_name'});
        if (password.length < 6) return res.status(400).json({error:'invalid_password'});
        const webUsers = getWebUsers();
        const db = getDb();
        if (webUsers[u]) return res.status(409).json({error:'exists'});
        if (Object.values(db.users||{}).find(usr => (usr.username||'').replace('@','').toLowerCase()===u)) return res.status(409).json({error:'exists'});
        webUsers[u] = { username:u, name:name.trim(), password: hashPassword(password), photo:null, createdAt:Date.now() };
        saveWebUsers(webUsers);
        res.json({ success:true, user:{username:u, name:name.trim()} });
    } catch (err) { console.error('[web-register]', err.message); res.status(500).json({error:'server_error'}); }
});
app.post('/api/web-auth/login', (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username||!password) return res.status(400).json({error:'missing_fields'});
        const u = username.toLowerCase().trim();
        const webUsers = getWebUsers();
        if (webUsers[u]) {
            if (!checkPassword(webUsers[u].password, password)) return res.status(401).json({error:'wrong_password'});
            if (!String(webUsers[u].password).startsWith('scrypt$')) { webUsers[u].password = hashPassword(password); saveWebUsers(webUsers); }
            return res.json({ success:true, user:{username:u, name:webUsers[u].name, photo:webUsers[u].photo||null, createdAt:webUsers[u].createdAt} });
        }
        return res.status(404).json({error:'notfound'});
    } catch (err) { console.error('[web-login]', err.message); res.status(500).json({error:'server_error'}); }
});

// ─── Yagona VIP status tekshiruvi ─────────────────────────────────
app.get('/api/my-vip', (req, res) => {
    try {
        const username = (req.query.username||'').toLowerCase().trim();
        const name     = (req.query.name||'').trim();
        const now      = Date.now();
        if (!username && !name) return res.json({isVip:false, vipEnd:null});

        // 1. Web users
        if (username) {
            const wu = getWebUsers();
            const u  = wu[username];
            if (u?.isVip && u?.vipEnd && u.vipEnd > now) {
                return res.json({isVip:true, vipEnd:u.vipEnd, source:'web'});
            }
        }
        // 2. Bot users (by name)
        if (name) {
            const db = getDb();
            const found = Object.values(db.users||{}).find(u =>
                (u.name||'').toLowerCase() === name.toLowerCase()
            );
            if (found?.isVip && found?.vipEnd && found.vipEnd > now) {
                return res.json({isVip:true, vipEnd:found.vipEnd, source:'bot'});
            }
            // vipUsers array dan tekshirish
            if (found && vipUsers.includes(parseInt(found.id||0))) {
                return res.json({isVip:true, vipEnd:null, source:'viplist'});
            }
        }
        // 3. vipUsers array — username bo'yicha
        const db2 = getDb();
        const byUsername = Object.values(db2.users||{}).find(u =>
            (u.username||'').toLowerCase() === username
        );
        if (byUsername && vipUsers.includes(parseInt(byUsername.id||0))) {
            return res.json({isVip:true, vipEnd:byUsername.vipEnd||null, source:'viplist'});
        }

        res.json({isVip:false, vipEnd:null});
    } catch(err) { res.status(500).json({error:err.message, isVip:false}); }
});

app.get('/api/web-auth/me', (req, res) => {
    try {
        const u = (req.query.username||'').toLowerCase().trim();
        if (!u) return res.status(400).json({error:'missing'});
        const webUsers = getWebUsers();
        if (!webUsers[u]) return res.status(404).json({error:'notfound'});
        const wu = webUsers[u];
        res.json({ success:true, user:{
            username:  u,
            name:      wu.name,
            photo:     wu.photo||null,
            createdAt: wu.createdAt,
            isVip:     wu.isVip||false,
            vipEnd:    wu.vipEnd||null,
            vipStart:  wu.vipStart||null,
        }});
    } catch (err) { res.status(500).json({error:'server_error'}); }
});
app.post('/api/web-auth/reset-password', (req, res) => {
    // Eski usul (faqat username bilan parol almashtirish) o'chirildi — Telegram orqali tasdiqlash: /api/reset-request
    return res.status(410).json({ error: 'use_reset_request' });
    try {
        const { username, newPassword } = req.body;
        if (!username||!newPassword) return res.status(400).json({error:'missing_fields'});
        if (newPassword.length < 6) return res.status(400).json({error:'too_short'});
        const u = username.toLowerCase().trim();
        const webUsers = getWebUsers();
        if (!webUsers[u]) return res.status(404).json({error:'notfound'});
        webUsers[u].password = newPassword; webUsers[u].updatedAt = Date.now();
        saveWebUsers(webUsers);
        res.json({ success:true });
    } catch (err) { res.status(500).json({error:'server_error'}); }
});
app.post('/api/web-auth/update', (req, res) => {
    try {
        const { username, newUsername, name, newPassword } = req.body;
        if (!username) return res.status(400).json({error:'missing'});
        if (!requireWebUser(req, res, username)) return;
        const u = username.toLowerCase().trim();
        const webUsers = getWebUsers();
        if (!webUsers[u]) return res.status(404).json({error:'notfound'});
        if (newUsername && newUsername !== u) {
            const nu = newUsername.toLowerCase().trim();
            if (webUsers[nu]) return res.status(409).json({error:'username_taken'});
            webUsers[nu] = {...webUsers[u], username:nu};
            if (name) webUsers[nu].name = name;
            if (newPassword && newPassword.length >= 6) webUsers[nu].password = hashPassword(newPassword);
            webUsers[nu].updatedAt = Date.now();
            delete webUsers[u]; saveWebUsers(webUsers);
            return res.json({ success:true, newUsername:nu });
        }
        if (name) webUsers[u].name = name;
        if (newPassword && newPassword.length >= 6) webUsers[u].password = hashPassword(newPassword);
        webUsers[u].updatedAt = Date.now(); saveWebUsers(webUsers);
        res.json({ success:true });
    } catch (err) { res.status(500).json({error:'server_error'}); }
});

// ─── Chat ──────────────────────────────────────────────────────────
app.post('/api/chat/send', async (req, res) => {
    try {
        const { fromName, toName, text, imageData } = req.body;
        if (!fromName||!toName||(!text?.trim()&&!imageData)) return res.status(400).json({error:'Parametrlar yetishmayapti'});
        // Rasm hajm cheki: base64 max ~5MB (5*1024*1024 * 4/3 ≈ 7MB string)
        if (imageData && imageData.length > 7 * 1024 * 1024) {
            return res.status(413).json({error:'Rasm hajmi juda katta (max 5MB)'});
        }
        const chats = getChatMsgs();
        const cid = chatId(fromName, toName);
        if (!chats[cid]) chats[cid] = [];
        const msg = { id:Date.now()+'_'+Math.random().toString(36).slice(2,7), from:fromName, to:toName, text:text?.trim()||'', imageData:imageData||null, ts:Date.now(), read:false };
        chats[cid].push(msg);
        if (chats[cid].length > 500) chats[cid] = chats[cid].slice(-500);
        saveChatMsgs(chats);
        res.json({ success:true, msg });
        try {
            const db = getDb();
            const toLow = (toName||'').toLowerCase().trim();
            for (const [uid,u] of Object.entries(db.users||{})) {
                if ((u.name||'').toLowerCase().trim()===toLow || (u.username||'').replace('@','').toLowerCase()===toLow) {
                    await bot.telegram.sendMessage(uid,`💬 <b>Yangi xabar!</b>\n👤 <b>Kimdan:</b> ${fromName}\n📝 ${imageData?'🖼️ Rasm':(text||'').slice(0,100)}`,{parse_mode:'HTML'}).catch(()=>{});
                    break;
                }
            }
        } catch {}
    } catch (err) { console.error('[Chat send]', err.message); res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/chat/messages', (req, res) => {
    try {
        const { name1, name2, since=0 } = req.query;
        if (!name1||!name2) return res.status(400).json({error:'name1 va name2 kerak'});
        const chats = getChatMsgs();
        const cid = chatId(name1, name2);
        const msgs = (chats[cid]||[]).filter(m => m.ts > parseInt(since) && ((m.from===name1&&m.to===name2)||(m.from===name2&&m.to===name1)));
        res.json({ messages:msgs });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.post('/api/chat/read', (req, res) => {
    try {
        const { myName, otherName } = req.body;
        if (!myName||!otherName) return res.status(400).json({error:'Parametrlar kerak'});
        const chats = getChatMsgs();
        const cid = chatId(myName, otherName);
        const myLow = myName.toLowerCase().trim();
        if (chats[cid]) { chats[cid].forEach(m => { if ((m.to||'').toLowerCase().trim()===myLow) m.read=true; }); saveChatMsgs(chats); }
        res.json({ success:true });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.post('/api/chat/delete', (req, res) => {
    try {
        const { myName, otherName } = req.body;
        if (!myName||!otherName) return res.status(400).json({error:'Parametrlar kerak'});
        const chats = getChatMsgs();
        const cid = chatId(myName, otherName);
        if (chats[cid]) { delete chats[cid]; saveChatMsgs(chats); }
        res.json({ success:true });
    } catch (err) { console.error('[Chat delete]', err.message); res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/chat/unread', (req, res) => {
    try {
        const { myName } = req.query;
        if (!myName) return res.status(400).json({error:'myName kerak'});
        const chats = getChatMsgs();
        const myLow = myName.toLowerCase().trim();
        let total = 0;
        const byChat = {};
        Object.entries(chats).forEach(([cid,msgs]) => {
            const isParticipant = msgs.some(m => (m.from||'').toLowerCase().trim()===myLow || (m.to||'').toLowerCase().trim()===myLow);
            if (!isParticipant) return;
            const unread = msgs.filter(m => (m.to||'').toLowerCase().trim()===myLow && !m.read).length;
            if (unread > 0) { total += unread; byChat[cid] = unread; }
        });
        res.json({ total, byChat });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/chat/list', (req, res) => {
    try {
        const { myName } = req.query;
        if (!myName) return res.status(400).json({error:'myName kerak'});
        const myLow = myName.toLowerCase().trim();
        const chats = getChatMsgs();
        const list = [];
        Object.entries(chats).forEach(([cid,msgs]) => {
            if (!msgs.length) return;
            const isParticipant = msgs.some(m => (m.from||'').toLowerCase().trim()===myLow || (m.to||'').toLowerCase().trim()===myLow);
            if (!isParticipant) return;
            const last = msgs[msgs.length-1];
            const other = (last.from||'').toLowerCase().trim()===myLow ? last.to : last.from;
            const unread = msgs.filter(m => (m.to||'').toLowerCase().trim()===myLow && !m.read).length;
            list.push({ cid, otherName:other, lastMsg:last.imageData?'[Rasm 🖼️]':last.text, lastFrom:last.from, lastTs:last.ts, unread });
        });
        list.sort((a,b) => b.lastTs - a.lastTs);
        res.json(list);
    } catch (err) { console.error('[Chat list]', err.message); res.status(500).json({error:'Xatolik'}); }
});

// ─── Follow ────────────────────────────────────────────────────────
app.post('/api/follow', (req, res) => {
    try {
        const { follower, following } = req.body;
        if (!follower||!following) return res.status(400).json({error:'follower va following kerak'});
        if (follower.toLowerCase()===following.toLowerCase()) return res.status(400).json({error:"O'zingizni follow qila olmaysiz"});
        const follows = getFollows();
        const fKey = follower.toLowerCase().trim();
        if (!follows[fKey]) follows[fKey] = [];
        const targetLower = following.toLowerCase().trim();
        const idx = follows[fKey].findIndex(n => n.toLowerCase()===targetLower);
        let action;
        if (idx === -1) { follows[fKey].push(following.trim()); action='followed'; }
        else { follows[fKey].splice(idx,1); action='unfollowed'; }
        saveFollows(follows);
        res.json({ success:true, action });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/follow-info', (req, res) => {
    try {
        const name = (req.query.name||'').toLowerCase().trim();
        const myName = (req.query.myName||'').toLowerCase().trim();
        if (!name) return res.status(400).json({error:'name kerak'});
        const follows = getFollows();
        const followers = Object.entries(follows).filter(([,list]) => list.some(n => n.toLowerCase()===name)).map(([follower]) => follower);
        const following = follows[name] || [];
        const isFollowing = myName ? (follows[myName]||[]).some(n => n.toLowerCase()===name) : false;
        res.json({ followers:followers.length, following:following.length, isFollowing });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/follow-list', (req, res) => {
    try {
        const { name, type } = req.query;
        if (!name) return res.status(400).json({error:'name kerak'});
        const follows = getFollows();
        const nameLow = name.toLowerCase().trim();
        if (type === 'followers') {
            const result = Object.entries(follows).filter(([,list]) => list.some(n => n.toLowerCase()===nameLow)).map(([follower]) => follower);
            res.json({ followers:result });
        } else res.json({ following:follows[nameLow]||[] });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});

// ─── Subjects ──────────────────────────────────────────────────────
app.get('/api/subjects', (req, res) => {
    try {
        const semester = req.query.semester || null; // '1-semestr' yoki '2-semestr'
        const yonalish = req.query.yonalish || null;
        const cfg = getConfig();
 
        // Foydalanuvchi semestrini hisobga olgan holda fanlar ro'yxatini olish
        let allowedKeys = null;
        if (semester && yonalish) {
            const yonalishKey = yonalish.toLowerCase().trim().replace(/'/g,'').replace(/ /g,'_');
            const dirData = cfg.subjectsByDirection?.[yonalish];
            if (dirData) {
                const subs = Array.isArray(dirData) ? dirData : (dirData[semester] || dirData['1-semestr'] || []);
                allowedKeys = new Set(subs.map(s => `${yonalishKey}_${s.key}`));
            }
        }
 
        const result = {};
        Object.entries(SUBJECTS).forEach(([key, sub]) => {
            if (sub && sub.questions && sub.questions.length > 0) {
                // Agar semester filtri berilgan bo'lsa, faqat shu semester fanlarini qaytarish
                if (allowedKeys && !allowedKeys.has(key)) return;
                result[key] = {
                    title: sub.title || key,
                    questions: sub.questions.map(q => ({
                        q: q.q, a: q.a, options: q.options,
                        hint: q.hint || null, image: q.image || null
                    }))
                };
            }
        });
        res.json(result);
    } catch (err) {
        console.error('[Subjects API]', err.message);
        res.status(500).json({error: 'Xatolik'});
    }
});

// ─── ✅ YAGONA va TO'G'RI Leaderboard — ball bo'yicha kamayish ──────
app.get('/api/leaderboard', (req, res) => {
    try {
        const db        = getDb();
        const webScores = getWebScores();
        const webUsers  = getWebUsers();

        // nickname map: name.lower -> nickname (web_users dan)
        const nickMap = {};
        Object.values(webUsers).forEach(wu => {
            if(wu.name && wu.nickname) nickMap[wu.name.toLowerCase().trim()] = wu.nickname;
        });

        const map = new Map(); // name.lower -> entry

        // 1. web_users — BIRINCHI (eng ishonchli manba, admin shu yerga yozadi)
        for (const [,wu] of Object.entries(webUsers)) {
            if(!wu.name || !wu.name.trim()) continue;
            const sc = parseFloat(wu.score) || 0;
            const k  = wu.name.trim().toLowerCase();
            // web-only har doim qo'shiladi (score=0 bo'lsa ham)
            // Odatiy web user - faqat score>0
            if(!wu.isWebOnly && sc <= 0) continue;
            map.set(k, {
                name:         wu.name.trim(),
                nickname:     wu.nickname || null,
                tgUsername:   wu.tgUsername || wu.username || '',
                univ:         wu.univ || '',
                kurs:         wu.kurs || '',
                yonalish:     wu.yonalish || '',
                score:        sc,
                totalTests:   parseInt(wu.totalTests)   || 0,
                totalCorrect: parseInt(wu.totalCorrect) || 0,
                totalWrong:   parseInt(wu.totalWrong)   || 0,
                isWebOnly:    wu.isWebOnly || false,
            });
        }

        // 2. Telegram (bot) foydalanuvchilari
        for (const [,u] of Object.entries(db.users||{})) {
            const sc = parseFloat(u.score) || 0;
            if(sc <= 0 || !u.name || !u.name.trim()) continue;
            const k = u.name.trim().toLowerCase();
            if(map.has(k)){
                // web_users da bor — scoreni KATTASINI olish
                const ex = map.get(k);
                const merged = Math.max(ex.score, sc);
                // Ikkalasini qo'shish (bot test + web test)
                const totalScore = sc + (ex.isWebOnly ? ex.score : 0);
                map.set(k, {...ex,
                    score:        totalScore || sc,
                    tgUsername:   (u.username||'').replace('@','') || ex.tgUsername,
                    univ:         u.univ || ex.univ,
                    kurs:         u.kurs || ex.kurs,
                    totalTests:   (parseInt(u.totalTests)||0) + (ex.isWebOnly ? parseInt(ex.totalTests)||0 : 0),
                    isWebOnly:    false,
                });
            } else {
                map.set(k, {
                    name:         u.name.trim(),
                    nickname:     nickMap[k] || null,
                    tgUsername:   (u.username||'').replace('@',''),
                    univ:         u.univ || '',
                    kurs:         u.kurs || '',
                    yonalish:     u.yonalish || '',
                    score:        sc,
                    totalTests:   parseInt(u.totalTests)   || 0,
                    totalCorrect: parseInt(u.totalCorrect) || 0,
                    totalWrong:   parseInt(u.totalWrong)   || 0,
                    isWebOnly:    false,
                });
            }
        }

        // 3. web_scores (admin qo'lda qo'shgan, boshqa joyda yo'qlar)
        for (const [,ws] of Object.entries(webScores)) {
            const sc = parseFloat(ws.score) || 0;
            if(sc <= 0 || !ws.name || !ws.name.trim()) continue;
            const k = ws.name.trim().toLowerCase();
            if(map.has(k)){
                // Allaqachon bor — scoreni yangilash (qo'shish)
                const ex = map.get(k);
                map.set(k, {...ex, score: ex.score + sc,
                    totalTests: ex.totalTests + (parseInt(ws.totalTests)||0)});
            } else {
                map.set(k, {
                    name:         ws.name.trim(),
                    nickname:     nickMap[k] || null,
                    tgUsername:   ws.username || '',
                    univ:'', kurs:'', yonalish:'',
                    score:        sc,
                    totalTests:   parseInt(ws.totalTests)   || 0,
                    totalCorrect: parseInt(ws.totalCorrect) || 0,
                    totalWrong:   parseInt(ws.totalWrong)   || 0,
                    isWebOnly:    false,
                });
            }
        }

        const sorted = Array.from(map.values()).sort((a,b) => b.score - a.score);
        res.json(sorted);
    } catch (err) { console.error('[leaderboard]', err.message); res.status(500).json({error:'Xatolik'}); }
});

// ─── ✅ YAGONA va TO'G'RI Admin add-score ──────────────────────────
// ─── Admin: Ball AYIRISH ────────────────────────────────────
app.post('/api/admin/sub-score', async (req, res) => {
    try {
        const { name, amount, fromWebapp, fromTg, clearAll } = req.body;
        if (!name || !name.trim()) return res.status(400).json({error:'Ism kiriting'});
        if (!fromWebapp && !fromTg) return res.status(400).json({error:'WebApp yoki TG tanlang'});
        // clearAll=true bo'lsa to'liq nolga tushirish, aks holda amount kerak
        if (!clearAll && (!amount || amount <= 0)) return res.status(400).json({error:'Miqdor kiriting'});

        const nameTrim = name.trim();
        const nameLow  = nameTrim.toLowerCase();
        const db  = getDb();
        let newWebScore = null;
        let newTgScore  = null;

        // ─── WebApp (web_users + web_scores) dan ayirish ────
        // MUHIM: IKKALASINI HAM tekshirish, chunki ball ikki joyda saqlanishi mumkin
        if (fromWebapp) {
            const wu = getWebUsers();
            const ws = getWebScores();

            // 1. web_users dan (Mercury, nikname bilan kirgan)
            for (const [k,v] of Object.entries(wu)) {
                const mn = (v.name||'').toLowerCase().trim() === nameLow;
                const mk = (v.nickname||'').toLowerCase() === nameLow;
                const mu = k.toLowerCase() === nameLow;
                if (!mn && !mk && !mu) continue;
                const before = parseFloat(v.score) || 0;
                v.score        = clearAll ? 0 : Math.max(0, before - amount);
                v.totalTests   = clearAll ? 0 : (parseInt(v.totalTests)||0);
                v.totalCorrect = clearAll ? 0 : (parseInt(v.totalCorrect)||0);
                v.totalWrong   = clearAll ? 0 : (parseInt(v.totalWrong)||0);
                if (clearAll) v.subjects = {};
                wu[k] = v;
                newWebScore = v.score;
                break;
            }
            saveWebUsers(wu);

            // 2. web_scores dan HAM (admin qo'shgan yozuvlar)
            // DOIM tekshirish — foundWu dan qat'iy nazar
            let wsChanged = false;
            for (const [k,v] of Object.entries(ws)) {
                const mn = (v.name||'').toLowerCase().trim() === nameLow;
                const mk = (v.nickname||'').toLowerCase() === nameLow;
                if (!mn && !mk) continue;
                const before = parseFloat(v.score) || 0;
                v.score        = clearAll ? 0 : Math.max(0, before - amount);
                v.totalTests   = clearAll ? 0 : (parseInt(v.totalTests)||0);
                v.totalCorrect = clearAll ? 0 : (parseInt(v.totalCorrect)||0);
                v.totalWrong   = clearAll ? 0 : (parseInt(v.totalWrong)||0);
                ws[k] = v;
                wsChanged = true;
                // newWebScore ni web_scores dan ham yangilash
                if (newWebScore === null) newWebScore = v.score;
            }
            if (wsChanged) saveWebScores(ws);

            if (newWebScore === null) newWebScore = 0;
        }

        // ─── Telegram (db.users) dan ayirish ────────────────
        if (fromTg) {
            for (const [uid, u] of Object.entries(db.users||{})) {
                if ((u.name||'').toLowerCase().trim() !== nameLow) continue;
                const before = parseFloat(u.score) || 0;
                u.score        = clearAll ? 0 : Math.max(0, before - amount);
                u.totalTests   = clearAll ? 0 : (parseInt(u.totalTests)||0);
                u.totalCorrect = clearAll ? 0 : (parseInt(u.totalCorrect)||0);
                u.totalWrong   = clearAll ? 0 : (parseInt(u.totalWrong)||0);
                if (clearAll) u.subjects = {};
                db.users[uid] = u; saveDb(db);
                newTgScore = u.score;
                // TG xabar
                const msg = clearAll
                    ? `Sizning barcha ballaringiz admin tomonidan tozalandi.`
                    : `Admin tomonidan -${amount} ball ayirildi. Yangi ball: ${u.score.toFixed(1)}`;
                bot.telegram.sendMessage(uid, msg).catch(()=>{});
                break;
            }
            if (newTgScore === null) newTgScore = 0;
        }

        console.log(`[sub-score] ${nameTrim}: ${clearAll?'CLEAR':'-'+amount} | webapp=${fromWebapp} tg=${fromTg}`);
        res.json({ success:true, name:nameTrim, amount, clearAll, newWebScore, newTgScore });
    } catch(err) {
        console.error('[sub-score]', err.message);
        res.status(500).json({error: err.message});
    }
});

app.post('/api/admin/add-score', async (req, res) => {
    try {
        const { name, addScore, addTests, addCorrect, addWrong, subjectKey, toWebapp, toTg } = req.body;
        if (!name||!name.trim()) return res.status(400).json({error:'Ism kiriting'});
        const nameTrim     = name.trim();
        const scoreToAdd   = parseFloat(addScore)  || 0;
        const testsToAdd   = parseInt(addTests)     || 0;
        const correctToAdd = parseInt(addCorrect)   || 0;
        const wrongToAdd   = parseInt(addWrong)     || 0;
        const subjKey      = (subjectKey||'').trim();
        // Qayerga qo'shish (default: WebApp)
        const addToWebapp  = toWebapp !== false; // default true
        const addToTg      = toTg === true;       // default false
        if (scoreToAdd <= 0 && testsToAdd <= 0) return res.status(400).json({error:'Ball yoki test miqdori kiriting'});

        const db = getDb();
        let found = false, foundId = null, newScore = 0, newTests = 0;

        // Fan statistikasini yangilash yordamchi funksiyasi
        function applySubject(u) {
            if (!subjKey) return;
            if (!u.subjects) u.subjects = {};
            if (!u.subjects[subjKey]) u.subjects[subjKey] = { tests:0, correct:0, wrong:0 };
            u.subjects[subjKey].tests   = (u.subjects[subjKey].tests   || 0) + testsToAdd;
            u.subjects[subjKey].correct = (u.subjects[subjKey].correct || 0) + correctToAdd;
            u.subjects[subjKey].wrong   = (u.subjects[subjKey].wrong   || 0) + wrongToAdd;
        }

        // 0. AVVAL web_users da tekshirish (Mercury kabi web-only foydalanuvchilar)
        if (addToWebapp) {
            const wu0 = getWebUsers();
            for (const [k,v] of Object.entries(wu0)) {
                const mn = (v.name||'').trim().toLowerCase() === nameTrim.toLowerCase();
                const mk = (v.nickname||'').trim().toLowerCase() === nameTrim.toLowerCase();
                const mu = k.toLowerCase() === nameTrim.toLowerCase();
                if (!mn && !mk && !mu) continue;
                // Bu web-only foydalanuvchi (tgId yo'q yoki isWebOnly=true)
                if (v.isWebOnly || !v.tgId) {
                    v.score        = (parseFloat(v.score)       ||0) + scoreToAdd;
                    v.totalTests   = (parseInt(v.totalTests)     ||0) + testsToAdd;
                    v.totalCorrect = (parseInt(v.totalCorrect)   ||0) + correctToAdd;
                    v.totalWrong   = (parseInt(v.totalWrong)     ||0) + wrongToAdd;
                    applySubject(v);
                    newScore = v.score; newTests = v.totalTests;
                    wu0[k] = v; saveWebUsers(wu0);
                    found = true; break;
                }
            }
        }

        // 1. Telegram foydalanuvchilarida — addToTg yoki addToWebapp
        if (!found) for (const [uid,user] of Object.entries(db.users||{})) {
            if ((user.name||'').trim().toLowerCase() !== nameTrim.toLowerCase()) continue;
            user.score        = (parseFloat(user.score)        ||0) + scoreToAdd;
            user.totalTests   = (parseInt(user.totalTests)      ||0) + testsToAdd;
            user.totalCorrect = (parseInt(user.totalCorrect)    ||0) + correctToAdd;
            user.totalWrong   = (parseInt(user.totalWrong)      ||0) + wrongToAdd;
            applySubject(user);
            newScore = user.score; newTests = user.totalTests;
            db.users[uid] = user; saveDb(db);
            found = true; foundId = parseInt(uid); break;
        }
        // 2. web_scores.json
        if (!found) {
            const ws = getWebScores();
            for (const [k,v] of Object.entries(ws)) {
                const mn=(v.name||'').trim().toLowerCase()===nameTrim.toLowerCase();
                const mk=(v.nickname||'').trim().toLowerCase()===nameTrim.toLowerCase();
                if (!mn && !mk) continue;
                v.score        = (parseFloat(v.score)       ||0) + scoreToAdd;
                v.totalTests   = (parseInt(v.totalTests)     ||0) + testsToAdd;
                v.totalCorrect = (parseInt(v.totalCorrect)   ||0) + correctToAdd;
                v.totalWrong   = (parseInt(v.totalWrong)     ||0) + wrongToAdd;
                applySubject(v);
                newScore = v.score; newTests = v.totalTests;
                ws[k] = v; saveWebScores(ws); found = true; break;
            }
        }
        // 3. web_users.json — ism YOKI nikname bo'yicha
        if (!found) {
            const wu = getWebUsers();
            for (const [k,v] of Object.entries(wu)) {
                const matchName = (v.name||'').trim().toLowerCase() === nameTrim.toLowerCase();
                const matchNick = (v.nickname||'').trim().toLowerCase() === nameTrim.toLowerCase();
                const matchUser = k.toLowerCase() === nameTrim.toLowerCase();
                if (!matchName && !matchNick && !matchUser) continue;
                v.score        = (parseFloat(v.score)       ||0) + scoreToAdd;
                v.totalTests   = (parseInt(v.totalTests)     ||0) + testsToAdd;
                v.totalCorrect = (parseInt(v.totalCorrect)   ||0) + correctToAdd;
                v.totalWrong   = (parseInt(v.totalWrong)     ||0) + wrongToAdd;
                applySubject(v);
                newScore = v.score; newTests = v.totalTests;
                wu[k] = v; saveWebUsers(wu); found = true; break;
            }
        }
        // 4. Topilmasa — web_users da yangi yaratish (getLeaderboard uchun)
        if (!found) {
            const wu4 = getWebUsers();
            const key4 = nameTrim.toLowerCase().replace(/\s+/g,'_');
            const newEntry = {
                username: key4, name: nameTrim, nickname: key4,
                score: scoreToAdd, totalTests: testsToAdd,
                totalCorrect: correctToAdd, totalWrong: wrongToAdd,
                subjects: {}, createdAt: Date.now(), addedByAdmin: true
            };
            applySubject(newEntry);
            wu4[key4] = newEntry;
            newScore = scoreToAdd; newTests = testsToAdd;
            saveWebUsers(wu4);
        }
        // 4b. Agar TG ga ham qo'shish kerak bo'lsa (addToTg=true)
        if (addToTg && !foundId) {
            // db.users dan nom bo'yicha topish va qo'shish
            const db2 = getDb();
            for (const [uid,u] of Object.entries(db2.users||{})) {
                if ((u.name||'').toLowerCase().trim() !== nameTrim.toLowerCase()) continue;
                u.score        = (parseFloat(u.score)||0) + scoreToAdd;
                u.totalTests   = (parseInt(u.totalTests)||0) + testsToAdd;
                u.totalCorrect = (parseInt(u.totalCorrect)||0) + correctToAdd;
                u.totalWrong   = (parseInt(u.totalWrong)||0) + wrongToAdd;
                db2.users[uid]=u; saveDb(db2);
                foundId=parseInt(uid);
                console.log(`[add-score] TG ga ham qoshildi: ${nameTrim} (${uid})`);
                break;
            }
        }

        // 5. Telegram xabarnoma
        if (foundId) {
            const subjName = subjKey ? Object.values(SUBJECTS).find(s=>s&&s.title&&subjKey.includes('_')?false:false)||SUBJECTS[subjKey]?.title||subjKey : '';
            bot.telegram.sendMessage(foundId,
                `🎉 <b>Tabriklaymiz!</b>\n\nAdmin sizga qo'shdi:\n`+
                (scoreToAdd>0   ? `⚡ <b>+${scoreToAdd} ball</b>\n`       : '')+
                (testsToAdd>0   ? `📝 <b>+${testsToAdd} ta test</b>\n`    : '')+
                (correctToAdd>0 ? `✅ <b>+${correctToAdd} to'g'ri</b>\n`  : '')+
                (wrongToAdd>0   ? `❌ <b>+${wrongToAdd} xato</b>\n`       : '')+
                (subjKey        ? `📚 <b>Fan: ${subjName||subjKey}</b>\n`  : '')+
                `\n📊 Jami: <b>${parseFloat(newScore).toFixed(1)} ball</b> · <b>${newTests} test</b>`,
                {parse_mode:'HTML'}
            ).catch(()=>{});
        }
        res.json({ success:true, name:nameTrim, newScore, newTests });
    } catch (err) { console.error('[admin/add-score]', err.message); res.status(500).json({error:err.message}); }
});

// ─── Tournament ────────────────────────────────────────────────────
app.get('/api/tournament', (req, res) => {
    const db = getDb();
    const tour = db.tournament || {isActive:false};
    if (tour.participants?.length) {
        tour.participantDetails = tour.participants.map(id => {
            const u = db.users[id];
            return u ? {id, name:u.name||'Foydalanuvchi', username:(u.username||'').replace('@',''), univ:u.univ||'—', kurs:u.kurs||'—', tourScore:u.tourScore||0, isVip:u.isVip||false} : {id, name:"Noma'lum", username:''};
        });
    }
    res.json(tour);
});
app.post('/api/tournament/add-all', async (req, res) => {
    try {
        const db = getDb();
        const tour = db.tournament;
        if (!tour?.isActive) return res.status(400).json({error:'Musobaqa faol emas'});
        const allUserIds = Object.keys(db.users).map(id => parseInt(id)).filter(id => !isNaN(id));
        let added = 0;
        for (const uid of allUserIds) { if (!tour.participants.includes(uid)) { tour.participants.push(uid); added++; } }
        db.tournament = tour; saveDb(db);
        let notified = 0;
        for (const uid of allUserIds) { try { await bot.telegram.sendMessage(uid,`🏆 <b>Musobaqaga qo'shildingiz!</b>\n\n📅 ${tour.date||'—'}\n🕒 ${tour.time||'—'}\n📝 ${tour.count||'—'} ta savol`,{parse_mode:'HTML'}); notified++; } catch {} }
        res.json({ success:true, total:allUserIds.length, added, notified });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.post('/api/tournament/add-user', async (req, res) => {
    try {
        const { userId } = req.body;
        const db = getDb();
        const tour = db.tournament;
        if (!tour?.isActive) return res.status(400).json({error:'Musobaqa faol emas'});
        const uid = parseInt(userId);
        if (isNaN(uid)||!db.users[uid]) return res.status(404).json({error:'Foydalanuvchi topilmadi'});
        if (!tour.participants.includes(uid)) { tour.participants.push(uid); db.tournament=tour; saveDb(db); await bot.telegram.sendMessage(uid,`🏆 <b>Musobaqaga qo'shildingiz!</b>\n\n📅 ${tour.date||'—'} · 🕒 ${tour.time||'—'}`,{parse_mode:'HTML'}).catch(()=>{}); }
        res.json({ success:true, name:db.users[uid].name||'Foydalanuvchi' });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.post('/api/reject', async (req, res) => {
    const db = getDb();
    db.tournament = {isActive:false, date:null, time:null, participants:[]};
    saveDb(db);
    for (const id of Object.keys(db.users||{})) {
        await bot.telegram.sendMessage(id,"🚫 <b>E'lon:</b> Rejalashtirilgan musobaqa bekor qilindi.",{parse_mode:'HTML',...Markup.keyboard([['📝 Akademik yozuv','📜 Tarix'],['➕ Matematika','📊 Reyting'],['👤 Profil']]).resize()}).catch(()=>{});
    }
    res.json({ success:true });
});

// ─── Web score ─────────────────────────────────────────────────────
app.post('/api/web-score', (req, res) => {
    try {
        const { name: nameRaw, username, totalQ, wrongCount: wrongRaw, subjectKey } = req.body;
        if (!requireWebUser(req, res, username)) return;
        const tq = Math.max(0, Math.min(200, parseInt(totalQ) || 0));
        const wrongCount = Math.max(0, Math.min(tq, parseInt(wrongRaw) || 0));
        const score = Math.max(0, Math.min(tq, parseFloat(req.body.score) || 0));
        // Web-only akkaunt (Mercury) uchun web_users ga yozish
        const wu2 = getWebUsers();
        const uKey2 = (username||'').toLowerCase().trim();
        const name = wu2[uKey2]?.name || nameRaw; // faqat o'z ismi bilan
        if(uKey2 && wu2[uKey2]) {
            wu2[uKey2].score        = (parseFloat(wu2[uKey2].score)||0) + (parseFloat(score)||0);
            wu2[uKey2].totalTests   = (parseInt(wu2[uKey2].totalTests)||0) + 1;
            wu2[uKey2].totalCorrect = (parseInt(wu2[uKey2].totalCorrect)||0) + Math.max(0,(parseInt(totalQ)||0)-(parseInt(wrongCount)||0));
            wu2[uKey2].totalWrong   = (parseInt(wu2[uKey2].totalWrong)||0) + (parseInt(wrongCount)||0);
            if(subjectKey) {
                if(!wu2[uKey2].subjects) wu2[uKey2].subjects={};
                if(!wu2[uKey2].subjects[subjectKey]) wu2[uKey2].subjects[subjectKey]={tests:0,correct:0,wrong:0};
                wu2[uKey2].subjects[subjectKey].tests++;
                wu2[uKey2].subjects[subjectKey].correct+=Math.max(0,(parseInt(totalQ)||0)-(parseInt(wrongCount)||0));
                wu2[uKey2].subjects[subjectKey].wrong+=parseInt(wrongCount)||0;
            }
            saveWebUsers(wu2);
        }
        if (!name) return res.status(400).json({error:'name va score kerak'});
        const db = getDb();
        // Telegram user: faqat shu web akkauntga bog'langan tgId (ism bo'yicha emas — boshqaning balliga yozib bo'lmasin)
        const linkedTg = wu2[uKey2]?.tgId;
        let realUserId = linkedTg && db.users[linkedTg] ? linkedTg : null;
        if (realUserId) {
            const u = db.users[realUserId];
            u.score        = (u.score        ||0) + score;
            u.totalTests   = (u.totalTests   ||0) + 1;
            u.totalCorrect = (u.totalCorrect ||0) + score;
            u.totalWrong   = (u.totalWrong   ||0) + (wrongCount||0);
            if (subjectKey) {
                if (!u.subjects) u.subjects = {};
                if (!u.subjects[subjectKey]) u.subjects[subjectKey] = {tests:0,correct:0,wrong:0};
                u.subjects[subjectKey].tests++;
                u.subjects[subjectKey].correct += score;
                u.subjects[subjectKey].wrong   += (wrongCount||0);
            }
            saveDb(db);
            return res.json({ success:true, source:'telegram_user', newScore:u.score });
        }
        const ws = getWebScores();
        const wKey = name.toLowerCase().trim();
        if (!ws[wKey]) ws[wKey] = { name, username:username||'', score:0, totalTests:0, totalCorrect:0, totalWrong:0, subjects:{}, createdAt:Date.now() };
        ws[wKey].score        += score;
        ws[wKey].totalTests   += 1;
        ws[wKey].totalCorrect += score;
        ws[wKey].totalWrong   += (wrongCount||0);
        ws[wKey].lastActive    = Date.now();
        if (subjectKey) {
            if (!ws[wKey].subjects[subjectKey]) ws[wKey].subjects[subjectKey] = {tests:0,correct:0,wrong:0};
            ws[wKey].subjects[subjectKey].tests++;
            ws[wKey].subjects[subjectKey].correct += score;
            ws[wKey].subjects[subjectKey].wrong   += (wrongCount||0);
        }
        saveWebScores(ws);
        res.json({ success:true, source:'web_only', newScore:ws[wKey].score });
    } catch (err) { console.error('[Web score]', err.message); res.status(500).json({error:'Xatolik'}); }
});
app.post('/api/notify-non-vip', async (req, res) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({error:'name kerak'});
        const db = getDb();
        let userId = null;
        for (const [id,u] of Object.entries(db.users||{})) { if ((u.name||'').toLowerCase().trim()===(name||'').toLowerCase().trim()) { userId=id; break; } }
        if (!userId) return res.status(404).json({error:'Foydalanuvchi topilmadi'});
        const cfgVip = getConfig();
        const vipPriceStr = (cfgVip.vipPrice || 10000).toLocaleString('uz-UZ');
        await bot.telegram.sendMessage(userId,`⭐ <b>Premium kerak!</b>\n\nWeb orqali test ishlash uchun Premium bo'lishingiz kerak. Botda ⭐ Premium tugmasini bosing.`,{parse_mode:'HTML', ...Markup.inlineKeyboard([[Markup.button.callback('⭐ Premium', 'pm:open')]])}).catch(()=>{});
        res.json({ success:true });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});

// ─── Activity Feed & Sessions ──────────────────────────────────────
app.post('/api/test-session', (req, res) => {
    try {
        const { name, tgUsername, subjectKey, subjectName, score, totalQ, wrongCount, durationMin } = req.body;
        if (!name||score===undefined) return res.status(400).json({error:'name va score kerak'});
        const sessions = getSessions();
        const session = { id:Date.now()+'_'+Math.random().toString(36).slice(2,7), name:name.trim(), tgUsername:(tgUsername||'').replace('@',''), subjectKey:subjectKey||'', subjectName:subjectName||subjectKey||'Test', score:score||0, totalQ:totalQ||0, wrongCount:wrongCount||0, correctCount:(totalQ||0)-(wrongCount||0), durationMin:durationMin||1, ts:Date.now() };
        sessions.unshift(session);
        saveSessions(sessions.slice(0,200));
        res.json({ success:true, session });
    } catch (err) { res.status(500).json({error:'Xatolik'}); }
});
app.get('/api/activity-feed', (req, res) => {
    try { const sessions = getSessions(); res.json(sessions.slice(0, Math.min(parseInt(req.query.limit)||30, 50))); }
    catch (err) { res.status(500).json({error:'Xatolik'}); }
});

// ─── Qo'shimcha endpointlar ───────────────────────────────────────
app.get('/api/get-photo', (req, res) => {
    try {
        const { username, isAdmin: isAdminUser } = req.query;
        const photos = getPhotos();
        const key = isAdminUser === 'true' ? '__admin__' : username;
        if (!key || !photos[key]) return res.status(404).json({ error: 'Rasm topilmadi' });
        res.json({ photoData: photos[key].data });
    } catch (err) { res.status(500).json({ error: 'Olishda xatolik' }); }
});

app.get('/api/top-user', (req, res) => {
    const db = getDb();
    const sorted = Object.values(db.users)
        .filter(u => u && isValidName(u.name) && (u.totalTests || 0) > 0)
        .sort((a, b) => (b.totalTests || 0) - (a.totalTests || 0));
    if (!sorted.length) return res.status(404).json({ error: "Hech kim yo'q" });
    const top = sorted[0];
    res.json({ name: top.name||'—', tgUsername: (top.username||'').replace('@',''), score: top.score||0, totalTests: top.totalTests||0, univ: top.univ||'—', kurs: top.kurs||'—', yonalish: top.yonalish||'—' });
});

app.get('/api/leaderboard-full', (req, res) => {
    try {
        const db = getDb();
        const sessions = getSessions();
        const sessionCounts = {};
        sessions.forEach(s => {
            const k = (s.name||'').toLowerCase().trim();
            if (!sessionCounts[k]) sessionCounts[k] = { count:0, totalMin:0 };
            sessionCounts[k].count++;
            sessionCounts[k].totalMin += (s.durationMin||1);
        });
        const users = Object.values(db.users||{})
            .filter(u => u && isValidName(u.name) && (u.score||0) > 0)
            .map(u => {
                const k = (u.name||'').toLowerCase().trim();
                const sc = sessionCounts[k] || { count:0, totalMin:0 };
                return { name:u.name, tgUsername:(u.username||'').replace('@',''), score:u.score||0, totalTests:u.totalTests||0, sessionCount:sc.count, totalMin:sc.totalMin, univ:u.univ||'', kurs:u.kurs||'', yonalish:u.yonalish||'' };
            })
            .sort((a,b) => (b.score||0) - (a.score||0));
        res.json(users);
    } catch (err) { res.status(500).json({ error: 'Xatolik' }); }
});

// ─── PWA fayllarini serve qilish ──────────────────────────────────
app.get('/manifest.json', (req, res) => {
    const p = path.join(__dirname, 'public', 'manifest.json');
    if (fs.existsSync(p)) res.sendFile(p);
    else res.status(404).json({error:'manifest.json topilmadi'});
});
app.get('/sw.js', (req, res) => {
    const p = path.join(__dirname, 'public', 'sw.js');
    if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Service-Worker-Allowed', '/');
        res.sendFile(p);
    } else res.status(404).send('// sw.js topilmadi');
});
app.get('/icon-192.png', (req, res) => {
    const p = path.join(__dirname, 'public', 'icon-192.png');
    if (fs.existsSync(p)) res.sendFile(p);
    else res.status(404).send('Not found');
});
app.get('/icon-512.png', (req, res) => {
    const p = path.join(__dirname, 'public', 'icon-512.png');
    if (fs.existsSync(p)) res.sendFile(p);
    else res.status(404).send('Not found');
});

app.get('/app', (req, res) => {
    const filePath = path.join(__dirname,'public','index.html');
    fs.readFile(filePath, (err, data) => {
        if (err) return res.status(404).send('HTML fayl topilmadi.');
        // Telegram WebApp cache ni o'chirish
        res.setHeader('Content-Type','text/html');
        res.setHeader('Cache-Control','no-cache, no-store, must-revalidate');
        res.setHeader('Pragma','no-cache');
        res.setHeader('Expires','0');
        res.setHeader('Surrogate-Control','no-store');
        res.send(data);
    });
});

// ============================================================
// XATOLARNI USHLASH
// ============================================================
bot.catch((err, ctx) => {
    if (err.response?.error_code === 403) { console.log(`🚫 User ${ctx.from?.id} botni bloklagan.`); return; }
    console.error('🔴 Xatolik:', err.message);
});

// ============================================================
// ISHGA TUSHIRISH
// ============================================================

// ═══════════════════════════════════════════════════════════
// YO'QOLGAN ENDPOINTLAR — QAYTA QO'SHILDI
// ═══════════════════════════════════════════════════════════

// ─── App versiyasi (force logout uchun) ──────────────────
const VER_PATH = path.join(DATA_DIR, 'app_version.json');
function getAppVer(){ try{ return JSON.parse(fs.readFileSync(VER_PATH,'utf8')).version||'2'; }catch{ return '2'; } }
function setAppVer(v){ try{ fs.writeFileSync(VER_PATH,JSON.stringify({version:String(v),updatedAt:Date.now()})); }catch{} }
if(!fs.existsSync(VER_PATH)) setAppVer('4'); else { const cur=parseInt(getAppVer()||'0'); if(cur<4) setAppVer('4'); }

app.get('/api/app-version',(req,res)=>{
    res.setHeader('Cache-Control','no-cache,no-store,must-revalidate');
    res.json({version:getAppVer()});
});

// ─── Force logout ─────────────────────────────────────────
app.post('/api/admin/force-logout',(req,res)=>{
    try{
        const cur=parseInt(getAppVer())||2;
        const next=String(cur+1);
        setAppVer(next);
        const wu=getWebUsers();
        let count=0;
        Object.keys(wu).forEach(k=>{ if(!wu[k].isAdmin){wu[k].nickname=null;wu[k].updatedAt=Date.now();count++;} });
        saveWebUsers(wu);
        console.log(`[Force Logout] v${cur}->v${next}, ${count} nickname tozalandi`);
        res.json({success:true,oldVersion:String(cur),newVersion:next,clearedCount:count});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── Nikname mavjudligini tekshirish ─────────────────────
app.get('/api/nickname/check',(req,res)=>{
    try{
        const nick=(req.query.nickname||'').toLowerCase().trim().replace(/^@/,'');
        if(!nick||nick.length<3) return res.status(400).json({error:'invalid'});
        if(!/^[a-z0-9_.]{3,30}$/.test(nick)) return res.status(400).json({error:'invalid',message:'Faqat lotin, raqam, _ va . (3-30 belgi)'});
        const wu=getWebUsers();
        const taken=Object.values(wu).some(u=>(u.nickname||'').toLowerCase()===nick);
        if(taken) return res.json({available:false});
        const db=getDb();
        const tgTaken=Object.values(db.users||{}).some(u=>(u.username||'').replace('@','').toLowerCase()===nick);
        res.json({available:!tgTaken});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── Nikname o'rnatish ────────────────────────────────────
app.post('/api/nickname/set',(req,res)=>{
    try{
        const {username,nickname}=req.body;
        if(!username||!nickname) return res.status(400).json({error:'missing'});
        if(!requireWebUser(req,res,username)) return;
        const nick=nickname.toLowerCase().trim().replace(/^@/,'');
        if(!/^[a-z0-9_.]{3,30}$/.test(nick)) return res.status(400).json({error:'invalid'});
        const wu=getWebUsers();
        const u=username.toLowerCase().trim();
        if(!wu[u]) return res.status(404).json({error:'notfound'});
        const taken=Object.entries(wu).some(([k,v])=>k!==u&&(v.nickname||'').toLowerCase()===nick);
        if(taken) return res.status(409).json({error:'taken',message:'Bu nikname band!'});
        wu[u].nickname=nick; wu[u].updatedAt=Date.now();
        saveWebUsers(wu);
        res.json({success:true,nickname:nick});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── Login uchun nikname bo'yicha user topish ─────────────
app.get('/api/user-by-nick',(req,res)=>{
    try{
        const nick=(req.query.nickname||'').toLowerCase().trim().replace(/^@/,'');
        if(!nick) return res.status(400).json({error:'missing'});
        const wu=getWebUsers();
        // 1. nickname bo'yicha
        let found=Object.entries(wu).find(([,u])=>(u.nickname||'').toLowerCase()===nick);
        // 2. username bo'yicha
        if(!found) found=Object.entries(wu).find(([k,])=>k.toLowerCase()===nick);
        // 3. TG username bo'yicha
        if(!found) found=Object.entries(wu).find(([,u])=>(u.tgUsername||'').toLowerCase()===nick);
        if(!found) return res.status(404).json({error:'notfound'});
        const [uKey,uData]=found;
        res.json({username:uKey,name:uData.name||'',nickname:uData.nickname||uKey,univ:uData.univ||'',kurs:uData.kurs||''});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── TG orqali avtomatik login/register ──────────────────
app.post('/api/tg-auth', async (req, res) => {
    try {
        const { tgId, tgUsername, tgFirstName, tgLastName } = req.body;
        if (!tgId) return res.status(400).json({error:'tgId kerak'});

        const tgIdStr = String(tgId);

        // Bloklangan foydalanuvchi tekshirish
        const blockedUsers = getBlocked();
        if (blockedUsers.includes(parseInt(tgIdStr)) || blockedUsers.includes(tgIdStr)) {
            return res.status(403).json({ error: 'blocked', message: 'Siz admin tomonidan bloklangansiz. Test yecholmaysiz.' });
        }
        const tgName  = [tgFirstName, tgLastName].filter(Boolean).join(' ') || tgUsername || 'Foydalanuvchi';
        const tgUsr   = (tgUsername||'').replace('@','').toLowerCase();
        const wu      = getWebUsers();
        const db      = getDb();

        // 1. web_users da tgId bilan bog'liq akkaunt bormi?
        let found = Object.entries(wu).find(([,u]) => u.tgId === tgIdStr);

        // 2. TG username bo'yicha izlash
        if (!found && tgUsr) {
            found = Object.entries(wu).find(([,u]) =>
                (u.tgUsername||'').toLowerCase() === tgUsr ||
                (u.username||'').toLowerCase() === tgUsr
            );
        }

        // 3. Bot foydalanuvchi — db.users dan ismni olish
        let botUser = db.users[tgIdStr] || null;
        if (!botUser && tgUsr) {
            for (const u of Object.values(db.users||{})) {
                if ((u.username||'').replace('@','').toLowerCase() === tgUsr) {
                    botUser = u; break;
                }
            }
        }

        const realName = botUser?.name || tgName;

        if (found) {
            // Akkaunt bor — tgId yangilash va qaytarish
            const [uKey, uData] = found;
            if (!uData.tgId) { uData.tgId = tgIdStr; wu[uKey] = uData; saveWebUsers(wu); }
            // Bot dan score sinxronlash
            if (botUser && botUser.score > (uData.score||0)) {
                uData.score        = botUser.score;
                uData.totalTests   = botUser.totalTests||0;
                uData.totalCorrect = botUser.totalCorrect||0;
                uData.totalWrong   = botUser.totalWrong||0;
                wu[uKey] = uData; saveWebUsers(wu);
            }
            return res.json({
                success: true,
                isNew:   false,
                user: {
                    username:   uKey,
                    name:       uData.name || realName,
                    nickname:   uData.nickname || uKey,
                    tgId:       tgIdStr,
                    tgUsername: tgUsr,
                    score:      uData.score || 0,
                    univ:       uData.univ || botUser?.univ || '',
                    kurs:       uData.kurs || botUser?.kurs || '',
                }
            });
        }

        // 4. Yangi akkaunt yaratish — tgUsername nikname sifatida
        let nickname = tgUsr || realName.toLowerCase().replace(/[^a-z0-9]/g,'_').slice(0,20);
        // Nikname band bo'lsa raqam qo'shish
        let base = nickname, i = 1;
        while (Object.values(wu).some(u => (u.nickname||'').toLowerCase() === nickname)) {
            nickname = base + i++;
        }
        const newKey = nickname;
        wu[newKey] = {
            username:    newKey,
            name:        realName,
            nickname:    nickname,
            password:    null, // parolsiz
            tgId:        tgIdStr,
            tgUsername:  tgUsr,
            univ:        botUser?.univ || '',
            kurs:        botUser?.kurs || '',
            yonalish:    botUser?.yonalish || '',
            score:       botUser?.score || 0,
            totalTests:  botUser?.totalTests || 0,
            totalCorrect:botUser?.totalCorrect || 0,
            totalWrong:  botUser?.totalWrong || 0,
            subjects:    botUser?.subjects || {},
            isWebOnly:   false,
            createdAt:   Date.now(),
        };
        saveWebUsers(wu);

        res.json({
            success: true,
            isNew:   true,
            user: {
                username:   newKey,
                name:       realName,
                nickname:   nickname,
                tgId:       tgIdStr,
                tgUsername: tgUsr,
                score:      wu[newKey].score,
                univ:       wu[newKey].univ,
                kurs:       wu[newKey].kurs,
            }
        });
    } catch(err) {
        console.error('[tg-auth]', err.message);
        res.status(500).json({error: err.message});
    }
});

// ─── TG profil ma'lumotlari ───────────────────────────────
app.get('/api/tg-profile',(req,res)=>{
    try{
        const {tgId,tgUsername}=req.query;
        const db=getDb();
        let user=null;
        if(tgId) user=db.users[tgId];
        if(!user&&tgUsername){
            const uLow=tgUsername.replace('@','').toLowerCase();
            for(const u of Object.values(db.users||{})){
                if((u.username||'').replace('@','').toLowerCase()===uLow){user=u;break;}
            }
        }
        if(!user||!user.isRegistered) return res.status(404).json({error:'notfound'});
        res.json({name:user.name||'',univ:user.univ||'',kurs:user.kurs||'',yonalish:user.yonalish||'',tgUsername:(user.username||'').replace('@',''),score:user.score||0,totalTests:user.totalTests||0,isVip:user.isVip||false,vipEnd:user.vipEnd||null});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── TG ID bilan bog'lash ─────────────────────────────────
app.post('/api/web-auth/link-tg',(req,res)=>{
    try{
        const {username,tgId,tgUsername}=req.body;
        if(!username) return res.status(400).json({error:'missing'});
        if(!requireWebUser(req,res,username)) return;
        const u=username.toLowerCase().trim();
        const wu=getWebUsers();
        if(!wu[u]) return res.status(404).json({error:'notfound'});
        if(tgId) wu[u].tgId=String(tgId);
        if(tgUsername) wu[u].tgUsername=tgUsername.replace('@','');
        wu[u].updatedAt=Date.now();
        saveWebUsers(wu);
        res.json({success:true});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── Admin: nikname statistikasi ─────────────────────────
app.get('/api/admin/nick-stats',(req,res)=>{
    try{
        const wu=getWebUsers();
        const all=Object.values(wu);
        const users=all
            .filter(u=>u.nickname&&u.nickname.trim()&&u.nickname!=='null')
            .map(u=>({username:u.username,name:u.name||u.username,nickname:u.nickname,score:u.score||0,totalTests:u.totalTests||0,totalCorrect:u.totalCorrect||0,totalWrong:u.totalWrong||0,isWebOnly:u.isWebOnly||false,createdAt:u.createdAt||Date.now()}))
            .sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
        res.json({total:users.length,totalUsers:all.length,noNickname:all.length-users.length,users});
    }catch(err){res.status(500).json({error:err.message});}
});


// ─── Admin: barcha web-users ro'yxati (adminSearchUser uchun) ────
app.get('/api/admin/all-web-users',(req,res)=>{
    try{
        const wu  = getWebUsers();
        const db  = getDb();
        const ws  = readJSON(WEB_SCORES_PATH, {});

        const users = Object.values(wu).map(u => {
            // web_scores dan qo'shimcha ball
            const wsKey = Object.keys(ws).find(k => k.toLowerCase() === (u.name||'').toLowerCase());
            const wsScore = wsKey ? (parseFloat(ws[wsKey]?.score)||0) : 0;
            const totalScore = Math.max(parseFloat(u.score)||0, wsScore);
            return {
                name:         u.name||u.username||'',
                nickname:     u.nickname||null,
                username:     u.username||'',
                score:        totalScore,
                totalTests:   parseInt(u.totalTests)||0,
                totalCorrect: parseInt(u.totalCorrect)||0,
                totalWrong:   parseInt(u.totalWrong)||0,
                isVip:        u.isVip||false,
                vipEnd:       u.vipEnd||null,
                isWebOnly:    u.isWebOnly||true,
                createdAt:    u.createdAt||0,
            };
        });
        res.json({users, total: users.length});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── Admin: duplicate chatlarni tozalash ─────────────────
app.post('/api/admin/fix-chats',(req,res)=>{
    try{
        const chats=getChatMsgs();
        const merged={};
        let fixedCount=0;
        Object.entries(chats).forEach(([cid,msgs])=>{
            const parts=cid.split('__CHAT__');
            if(parts.length!==2){merged[cid]=msgs;return;}
            const canonical=[parts[0].toLowerCase().trim(),parts[1].toLowerCase().trim()].sort().join('__CHAT__');
            if(!merged[canonical]) merged[canonical]=[];
            const existing=new Set(merged[canonical].map(m=>m.id));
            msgs.forEach(m=>{if(!existing.has(m.id)){merged[canonical].push(m);existing.add(m.id);}});
            if(canonical!==cid) fixedCount++;
        });
        Object.values(merged).forEach(msgs=>msgs.sort((a,b)=>a.ts-b.ts));
        saveChatMsgs(merged);
        res.json({success:true,fixedCount,totalChats:Object.keys(merged).length});
    }catch(err){res.status(500).json({error:err.message});}
});

// ─── Parol tiklash — Telegram orqali ─────────────────────
const resetTokens=new Map();
function genToken(){return Math.random().toString(36).slice(2,9)+Date.now().toString(36);}

app.post('/api/reset-request',async(req,res)=>{
    try{
        const{nickname,newPassword,requesterUsername,fingerprint}=req.body;
        if(!nickname||!newPassword) return res.status(400).json({error:'missing'});
        if(newPassword.length<6) return res.status(400).json({error:'short_pass',message:'Parol kamida 6 belgi'});
        const nick=nickname.toLowerCase().trim().replace(/^@/,'');
        const wu=getWebUsers();
        let found=Object.entries(wu).find(([,u])=>(u.nickname||'').toLowerCase()===nick);
        if(!found) found=Object.entries(wu).find(([k,])=>k.toLowerCase()===nick);
        if(!found){
            const db=getDb();
            for(const[uid,u]of Object.entries(db.users||{})){
                const tgU=(u.username||'').replace('@','').toLowerCase();
                if(tgU===nick||(u.name||'').toLowerCase().trim()===nick){
                    const wuEntry=Object.entries(wu).find(([,w])=>(w.name||'').toLowerCase().trim()===(u.name||'').toLowerCase().trim());
                    if(wuEntry){found=wuEntry;}
                    break;
                }
            }
        }
        if(!found) return res.status(404).json({error:'notfound',message:'Bu nikname topilmadi'});
        const[uKey,uData]=found;
        let tgId=uData.tgId||null;
        if(!tgId){
            const db=getDb();
            for(const[uid,u]of Object.entries(db.users||{})){
                if((u.name||'').toLowerCase().trim()===(uData.name||'').toLowerCase().trim()){tgId=uid;break;}
            }
        }
        if(!tgId) return res.status(400).json({error:'no_tg',message:'Akkaunt Telegram ga boglanmagan'});
        for(const[t,v]of resetTokens.entries()){if(v.username===uKey)resetTokens.delete(t);}
        const token=genToken();
        const expiresAt=Date.now()+5*60*1000;
        resetTokens.set(token,{username:uKey,nickname:nick,newPassword,tgId:String(tgId),status:'pending',expiresAt,requesterUsername:(requesterUsername||'').toLowerCase().trim()||null,fingerprint:fingerprint||null,ip:req.headers['x-forwarded-for']?.split(',')[0]?.trim()||req.socket?.remoteAddress||null});
        await bot.telegram.sendMessage(tgId,
            `Parol ozgartirish sorovi\n\nAkkaunt: @${nick}\nAgar siz soramagan bolsangiz — Bekor qilish ni bosing!\n\nSorov 5 daqiqadan keyin bekor boladi.`,
            {reply_markup:{inline_keyboard:[[{text:'Tasdiqlash',callback_data:`reset_ok_${token}`},{text:'Bekor qilish',callback_data:`reset_no_${token}`}]]}}
        );
        res.json({success:true,token,expiresIn:300});
    }catch(err){console.error('[reset-request]',err.message);res.status(500).json({error:'server_error',message:'Server xatosi'});}
});

app.get('/api/reset-status',(req,res)=>{
    const{token}=req.query;
    if(!token) return res.status(400).json({error:'missing'});
    const data=resetTokens.get(token);
    if(!data) return res.json({status:'expired'});
    if(Date.now()>data.expiresAt){resetTokens.delete(token);return res.json({status:'expired'});}
    res.json({status:data.status});
});

bot.action(/^reset_ok_(.+)$/,async(ctx)=>{
    const token=ctx.match[1];
    const data=resetTokens.get(token);
    if(!data){return ctx.answerCbQuery("Sorov topilmadi yoki eskirgan");}
    if(Date.now()>data.expiresAt){resetTokens.delete(token);return ctx.answerCbQuery("Sorov vaqti tugagan");}
    const wu=getWebUsers();
    if(wu[data.username]){wu[data.username].password=hashPassword(data.newPassword);wu[data.username].updatedAt=Date.now();saveWebUsers(wu);}
    resetTokens.set(token,{...data,status:'approved'});
    setTimeout(()=>resetTokens.delete(token),30000);
    await ctx.editMessageText(`Parol muvaffaqiyatli ozgartirildi!\n\nAkkaunt: @${data.nickname}\nEndi yangi parol bilan kiring.`).catch(()=>{});
    ctx.answerCbQuery('Parol yangilandi!');
});

bot.action(/^reset_no_(.+)$/,async(ctx)=>{
    const token=ctx.match[1];
    const data=resetTokens.get(token);
    if(!data){return ctx.answerCbQuery("Sorov topilmadi");}
    let penaltyMsg='';
    try{
        const wu=getWebUsers();
        if(data.requesterUsername){
            const req2=wu[data.requesterUsername];
            if(req2){req2.score=(parseFloat(req2.score)||0)-100;req2.updatedAt=Date.now();wu[data.requesterUsername]=req2;saveWebUsers(wu);
            const db=getDb();for(const[uid,u]of Object.entries(db.users||{})){if((u.name||'').toLowerCase().trim()===(req2.name||'').toLowerCase().trim()){db.users[uid].score=(parseFloat(db.users[uid].score)||0)-100;saveDb(db);break;}}
            penaltyMsg=`\n\n@${req2.nickname||data.requesterUsername} dan 100 ball ayirildi!`;}
        }
    }catch(e){console.error('[Penalty]',e.message);}
    resetTokens.set(token,{...data,status:'rejected'});
    setTimeout(()=>resetTokens.delete(token),10000);
    await ctx.editMessageText(`Parol ozgartirish rad etildi.\nKimdir @${data.nickname} akkauntingizga kirmoqchi boldi.${penaltyMsg}`).catch(()=>{});
    ctx.answerCbQuery('Rad etildi');
});



// ═══════════════════════════════════════════════════════════
// YANGI FEATURE ENDPOINTLAR
// ═══════════════════════════════════════════════════════════

// ─── File paths ──────────────────────────────────────────
const STREAKS_PATH    = path.join(DATA_DIR, 'streaks.json');
const LIKES_PATH      = path.join(DATA_DIR, 'likes.json');
const BADGES_PATH     = path.join(DATA_DIR, 'badges.json');
const NOTIFS_PATH     = path.join(DATA_DIR, 'notifs.json');
const CHALLENGES_PATH = path.join(DATA_DIR, 'challenges.json');
const STORIES_PATH    = path.join(DATA_DIR, 'stories.json');
const GROUPS_PATH     = path.join(DATA_DIR, 'groups.json');
const DARK_PATH       = path.join(DATA_DIR, 'dark_prefs.json');

const getStreaks    = () => readJSON(STREAKS_PATH, {});
const saveStreaks   = (d) => writeJSON(STREAKS_PATH, d);
const getLikes      = () => readJSON(LIKES_PATH, {});
const saveLikes     = (d) => writeJSON(LIKES_PATH, d);
const getBadges     = () => readJSON(BADGES_PATH, {});
const saveBadges    = (d) => writeJSON(BADGES_PATH, d);
const getNotifs     = () => readJSON(NOTIFS_PATH, {});
const saveNotifs    = (d) => writeJSON(NOTIFS_PATH, d);
const getChallenges = () => readJSON(CHALLENGES_PATH, {});
const saveChallenges= (d) => writeJSON(CHALLENGES_PATH, d);
const getStories    = () => readJSON(STORIES_PATH, []);
const saveStories   = (d) => writeJSON(STORIES_PATH, d);
const getGroups     = () => readJSON(GROUPS_PATH, {});
const saveGroups    = (d) => writeJSON(GROUPS_PATH, d);

// ─── Badge tariflar ───────────────────────────────────────
const BADGE_DEFS = {
  first_test:   { id:'first_test',   emoji:'🎯', name:'Birinchi test',    desc:'Birinchi testni ishladi' },
  tests_10:     { id:'tests_10',     emoji:'📝', name:'10 ta test',       desc:'10 ta test ishladi' },
  tests_50:     { id:'tests_50',     emoji:'📚', name:'50 ta test',       desc:'50 ta test ishladi' },
  tests_100:    { id:'tests_100',    emoji:'🏆', name:'100 ta test',      desc:'100 ta test ishladi' },
  streak_3:     { id:'streak_3',     emoji:'🔥', name:'3 kun streak',     desc:'3 kun ketma-ket test' },
  streak_7:     { id:'streak_7',     emoji:'⚡', name:'Haftalik streak',  desc:'7 kun ketma-ket test' },
  streak_30:    { id:'streak_30',    emoji:'💎', name:'Oylik streak',     desc:'30 kun ketma-ket test' },
  accuracy_90:  { id:'accuracy_90',  emoji:'🎯', name:'Aniq nishot',      desc:'90%+ aniqlik' },
  top_10:       { id:'top_10',       emoji:'🥇', name:'Top 10',           desc:'Reytingda Top 10 ga kirdi' },
  social_10:    { id:'social_10',    emoji:'👥', name:'Mashhur',          desc:'10 ta follower' },
};

function checkAndAwardBadges(userName) {
    const wu  = getWebUsers();
    const db  = getDb();
    const badges = getBadges();
    if (!badges[userName]) badges[userName] = [];
    const userBadges = new Set(badges[userName]);
    const newBadges  = [];

    // Foydalanuvchi ma'lumotlarini topish
    let userData = Object.values(wu).find(u=>(u.nickname||u.username||'').toLowerCase()===userName.toLowerCase()||
        (u.name||'').toLowerCase()===userName.toLowerCase());
    if(!userData){
        for(const u of Object.values(db.users||{})){
            if((u.name||'').toLowerCase()===userName.toLowerCase()){userData=u;break;}
        }
    }
    if(!userData) return [];

    const tests   = parseInt(userData.totalTests)||0;
    const correct = parseInt(userData.totalCorrect)||0;
    const accuracy = tests>0 ? (correct/tests*100) : 0;

    // Streak
    const streaks = getStreaks();
    const streak  = (streaks[userName]||{}).current||0;

    // Followers
    const follows = getFollows();
    let followerCount = 0;
    Object.values(follows).forEach(list=>{
        if((list||[]).some(n=>n.toLowerCase()===userName.toLowerCase())) followerCount++;
    });

    // Badge tekshirish
    const checks = [
        ['first_test',  tests>=1],
        ['tests_10',    tests>=10],
        ['tests_50',    tests>=50],
        ['tests_100',   tests>=100],
        ['streak_3',    streak>=3],
        ['streak_7',    streak>=7],
        ['streak_30',   streak>=30],
        ['accuracy_90', accuracy>=90 && tests>=10],
        ['social_10',   followerCount>=10],
    ];

    checks.forEach(([id, cond])=>{
        if(cond && !userBadges.has(id)){
            userBadges.add(id);
            newBadges.push(BADGE_DEFS[id]);
        }
    });

    if(newBadges.length>0){
        badges[userName]=[...userBadges];
        saveBadges(badges);
    }
    return newBadges;
}

function addNotif(toUser, type, fromUser, data={}) {
    const notifs = getNotifs();
    if(!notifs[toUser]) notifs[toUser]=[];
    notifs[toUser].unshift({
        id: Date.now()+'_'+Math.random().toString(36).slice(2,5),
        type, fromUser, data,
        ts: Date.now(),
        read: false,
    });
    // Max 100 ta
    if(notifs[toUser].length>100) notifs[toUser]=notifs[toUser].slice(0,100);
    saveNotifs(notifs);
}

function updateStreak(userName) {
    const streaks = getStreaks();
    if(!streaks[userName]) streaks[userName]={current:0,max:0,lastDate:null};
    const s = streaks[userName];
    const today = new Date().toDateString();
    const yesterday = new Date(Date.now()-86400000).toDateString();
    if(s.lastDate===today) return s; // bugun allaqachon
    if(s.lastDate===yesterday) s.current++;
    else s.current=1;
    s.max = Math.max(s.max||0, s.current);
    s.lastDate=today;
    streaks[userName]=s;
    saveStreaks(streaks);
    return s;
}

// ─── STREAK ───────────────────────────────────────────────
app.get('/api/streak', (req,res)=>{
    const name=(req.query.name||'').trim();
    if(!name) return res.status(400).json({error:'name kerak'});
    const streaks=getStreaks();
    const s=streaks[name]||{current:0,max:0,lastDate:null};
    res.json(s);
});

app.post('/api/streak/update', (req,res)=>{
    const {name}=req.body;
    if(!name) return res.status(400).json({error:'name kerak'});
    const s=updateStreak(name);
    const newBadges=checkAndAwardBadges(name);
    res.json({...s, newBadges});
});

// ─── LIKE ─────────────────────────────────────────────────
app.post('/api/like', (req,res)=>{
    try{
        const {likerName, targetName, itemId, itemType}=req.body;
        if(!likerName||!targetName||!itemId) return res.status(400).json({error:'missing'});
        const likes=getLikes();
        if(!likes[itemId]) likes[itemId]={count:0,users:[]};
        const idx=likes[itemId].users.indexOf(likerName);
        let action;
        if(idx===-1){
            likes[itemId].users.push(likerName);
            likes[itemId].count++;
            action='liked';
            if(likerName!==targetName){
                addNotif(targetName,'like',likerName,{itemId,itemType});
            }
        } else {
            likes[itemId].users.splice(idx,1);
            likes[itemId].count--;
            action='unliked';
        }
        saveLikes(likes);
        res.json({success:true,action,count:likes[itemId].count});
    }catch(err){res.status(500).json({error:err.message});}
});

app.get('/api/likes', (req,res)=>{
    const {itemId,userName}=req.query;
    if(!itemId) return res.status(400).json({error:'itemId kerak'});
    const likes=getLikes();
    const item=likes[itemId]||{count:0,users:[]};
    res.json({count:item.count, liked:userName?item.users.includes(userName):false});
});

// ─── BADGES ───────────────────────────────────────────────
app.get('/api/badges', (req,res)=>{
    const name=(req.query.name||'').trim();
    if(!name) return res.status(400).json({error:'name kerak'});
    const badges=getBadges();
    const userBadges=(badges[name]||[]).map(id=>BADGE_DEFS[id]).filter(Boolean);
    res.json({badges:userBadges, all:Object.values(BADGE_DEFS)});
});

app.post('/api/badges/check', (req,res)=>{
    const {name}=req.body;
    if(!name) return res.status(400).json({error:'name kerak'});
    const newBadges=checkAndAwardBadges(name);
    res.json({newBadges});
});

// ─── BILDIRISHNOMALAR ─────────────────────────────────────
app.get('/api/notifs', (req,res)=>{
    const name=(req.query.name||'').trim();
    if(!name) return res.status(400).json({error:'name kerak'});
    const notifs=getNotifs();
    const list=notifs[name]||[];
    const unread=list.filter(n=>!n.read).length;
    res.json({notifs:list.slice(0,50), unread});
});

app.post('/api/notifs/read', (req,res)=>{
    const {name}=req.body;
    if(!name) return res.status(400).json({error:'name kerak'});
    const notifs=getNotifs();
    if(notifs[name]) notifs[name].forEach(n=>n.read=true);
    saveNotifs(notifs);
    res.json({success:true});
});

// ─── CHALLENGE ────────────────────────────────────────────
app.get('/api/challenges', (req,res)=>{
    const challenges=getChallenges();
    const active=Object.values(challenges.active||{});
    res.json({challenges:active});
});

app.post('/api/challenge/join', (req,res)=>{
    try{
        const {name,challengeId}=req.body;
        if(!name||!challengeId) return res.status(400).json({error:'missing'});
        const ch=getChallenges();
        if(!ch.active) ch.active={};
        if(!ch.active[challengeId]) return res.status(404).json({error:'topilmadi'});
        if(!ch.active[challengeId].participants) ch.active[challengeId].participants=[];
        if(!ch.active[challengeId].participants.includes(name)){
            ch.active[challengeId].participants.push(name);
        }
        saveChallenges(ch);
        res.json({success:true});
    }catch(err){res.status(500).json({error:err.message});}
});

app.post('/api/challenge/create', (req,res)=>{
    try{
        const{title,description,goal,type,endsAt,createdBy}=req.body;
        if(!title||!goal||!type) return res.status(400).json({error:'missing'});
        const ch=getChallenges();
        if(!ch.active) ch.active={};
        const id='ch_'+Date.now();
        ch.active[id]={id,title,description:description||'',goal,type,
            endsAt:endsAt||Date.now()+7*24*60*60*1000,
            createdBy:createdBy||'Admin',
            participants:[],progress:{},
            createdAt:Date.now()};
        saveChallenges(ch);
        res.json({success:true,id});
    }catch(err){res.status(500).json({error:err.message});}
});

app.get('/api/challenge/progress', (req,res)=>{
    const{challengeId,name}=req.query;
    const ch=getChallenges();
    const c=(ch.active||{})[challengeId];
    if(!c) return res.status(404).json({error:'topilmadi'});
    res.json({challenge:c, myProgress:(c.progress||{})[name]||0});
});

// ─── STORIES (24 soat) ────────────────────────────────────
app.post('/api/story/add', (req,res)=>{
    try{
        const{name,text,score,subject,imageData}=req.body;
        if(!name) return res.status(400).json({error:'name kerak'});
        let stories=getStories();
        // 24 soatdan eski storylarni o'chirish
        const now=Date.now();
        stories=stories.filter(s=>now-s.ts<24*60*60*1000);
        stories.unshift({
            id:'s_'+Date.now(),
            name,text:text||'',score:score||0,
            subject:subject||'',
            imageData:imageData||null,
            ts:now, views:[], likes:[]
        });
        if(stories.length>200) stories=stories.slice(0,200);
        saveStories(stories);
        res.json({success:true});
    }catch(err){res.status(500).json({error:err.message});}
});

app.get('/api/stories', (req,res)=>{
    const {viewerName}=req.query;
    let stories=getStories();
    const now=Date.now();
    stories=stories.filter(s=>now-s.ts<24*60*60*1000);
    saveStories(stories); // Eski larni tozalash
    // Viewer ni qo'shish
    if(viewerName){
        const name=viewerName.trim();
        const myIdx=stories.findIndex(s=>s.name===name);
        // Mening story larimi boshiga
        const mine=myIdx>=0?stories.splice(myIdx,1):[];
        stories=[...mine,...stories];
    }
    res.json(stories.map(s=>({
        id:s.id, name:s.name, text:s.text,
        score:s.score, subject:s.subject,
        ts:s.ts, viewCount:s.views.length,
        likeCount:s.likes.length,
        viewed:viewerName?s.views.includes(viewerName):false,
        liked:viewerName?s.likes.includes(viewerName):false,
        imageData:s.imageData||null,
    })));
});

app.post('/api/story/view', (req,res)=>{
    const{storyId,viewerName}=req.body;
    let stories=getStories();
    const s=stories.find(s=>s.id===storyId);
    if(s&&viewerName&&!s.views.includes(viewerName)){
        s.views.push(viewerName);
        saveStories(stories);
    }
    res.json({success:true});
});

app.post('/api/story/like', (req,res)=>{
    const{storyId,likerName}=req.body;
    let stories=getStories();
    const s=stories.find(s=>s.id===storyId);
    if(!s) return res.status(404).json({error:'topilmadi'});
    const idx=s.likes.indexOf(likerName);
    if(idx===-1){s.likes.push(likerName);}
    else{s.likes.splice(idx,1);}
    saveStories(stories);
    res.json({success:true,liked:idx===-1,count:s.likes.length});
});

// ─── STUDY GROUPS ─────────────────────────────────────────
app.post('/api/group/create', (req,res)=>{
    try{
        const{name,groupName,description}=req.body;
        if(!name||!groupName) return res.status(400).json({error:'missing'});
        const groups=getGroups();
        const id='g_'+Date.now();
        groups[id]={id,name:groupName,description:description||'',
            creator:name,members:[name],
            createdAt:Date.now()};
        saveGroups(groups);
        res.json({success:true,id});
    }catch(err){res.status(500).json({error:err.message});}
});

app.get('/api/groups', (req,res)=>{
    const{name}=req.query;
    const groups=getGroups();
    const list=Object.values(groups);
    if(name) {
        const myGroups=list.filter(g=>g.members.includes(name));
        const otherGroups=list.filter(g=>!g.members.includes(name));
        return res.json({myGroups,otherGroups});
    }
    res.json({groups:list});
});

app.post('/api/group/join', (req,res)=>{
    const{name,groupId}=req.body;
    const groups=getGroups();
    if(!groups[groupId]) return res.status(404).json({error:'topilmadi'});
    if(!groups[groupId].members.includes(name)) groups[groupId].members.push(name);
    saveGroups(groups);
    res.json({success:true});
});

app.get('/api/group/leaderboard', (req,res)=>{
    const{groupId}=req.query;
    const groups=getGroups();
    const g=groups[groupId];
    if(!g) return res.status(404).json({error:'topilmadi'});
    const wu=getWebUsers();
    const db=getDb();
    const members=g.members.map(mName=>{
        let score=0,tests=0;
        const wUser=Object.values(wu).find(u=>(u.nickname||u.username||'').toLowerCase()===mName.toLowerCase()||(u.name||'').toLowerCase()===mName.toLowerCase());
        if(wUser){score=wUser.score||0;tests=wUser.totalTests||0;}
        else{
            for(const u of Object.values(db.users||{})){
                if((u.name||'').toLowerCase()===mName.toLowerCase()){score=u.score||0;tests=u.totalTests||0;break;}
            }
        }
        return{name:mName,score,tests};
    }).sort((a,b)=>b.score-a.score);
    res.json({group:g,leaderboard:members});
});

// ─── Dark mode preference ─────────────────────────────────
app.post('/api/dark-mode', (req,res)=>{
    const{name,dark}=req.body;
    if(!name) return res.status(400).json({error:'missing'});
    const prefs=readJSON(DARK_PATH,{});
    prefs[name]=!!dark;
    writeJSON(DARK_PATH,prefs);
    res.json({success:true});
});

// ─── Test tugagandan so'ng streak va badge yangilash ──────
// /api/web-score ga hook

// ─── Admin: Bloklash ──────────────────────────────────────
app.post('/api/admin/block-user', async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: 'userId kerak' });
        const id = parseInt(userId);
        if (isNaN(id)) return res.status(400).json({ error: 'Notogri ID' });
        const blocked = getBlocked();
        if (blocked.includes(id)) return res.json({ success: true, alreadyBlocked: true, userId: id });
        blocked.push(id);
        saveBlocked(blocked);
        const db = getDb();
        const user = db.users[id];
        const name  = escapeHTML(user?.name || 'Foydalanuvchi');
        const uname = user?.username ? '@' + escapeHTML(user.username) : '';
        const uids = Object.keys(db.users);
        let notified = 0;
        const blockMsg =
            `🚫 <b>E'LON</b>\n\n` +
            `Foydalanuvchi: <b>${name}</b>\n` +
            `ID: <code>${id}</code>${uname ? '\n' + uname : ''}\n\n` +
            `<b>Bot'dan bloklandi.</b>\n\n` +
            `━━━━━━━━━━━━━━━━━━━\n` +
            `⚠️ <i>Ogohlantirish: Bot bilan chiroyli muomila qiling. Siz ham bloklab qo'yish — patir uchidan ignadek gap. Huslas.</i>`;
        for (let i = 0; i < uids.length; i += 25) {
            const chunk = uids.slice(i, i + 25);
            await Promise.allSettled(
                chunk.map(uid => bot.telegram.sendMessage(uid, blockMsg, { parse_mode: 'HTML' }).catch(() => {}))
            );
            notified += chunk.length;
            if (i + 25 < uids.length) await new Promise(r => setTimeout(r, 600));
        }
        res.json({ success: true, name: user?.name || 'Foydalanuvchi', userId: id, notified });
    } catch (err) {
        console.error('[block-user]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ─── Admin: Blokdan chiqarish ─────────────────────────────
app.post('/api/admin/unblock-user', async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: 'userId kerak' });
        const id = parseInt(userId);
        let blocked = getBlocked();
        const was = blocked.includes(id);
        blocked = blocked.filter(b => b !== id);
        saveBlocked(blocked);
        if (was) {
            await bot.telegram.sendMessage(id,
                `✅ <b>Blokdan chiqarildingiz!</b>\n\nEndi botdan yana foydalanishingiz mumkin.`,
                { parse_mode: 'HTML' }
            ).catch(() => {});
        }
        res.json({ success: true, wasBlocked: was, userId: id });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Admin: Bloklangan ro'yxat ────────────────────────────
app.get('/api/admin/blocked-users', (req, res) => {
    try {
        const blocked = getBlocked();
        const db = getDb();
        const list = blocked.map(id => {
            const u = db.users[id] || {};
            return { id, name: u.name || "Noma'lum", username: u.username || '' };
        });
        res.json({ blocked: list, total: blocked.length });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// ─── Admin: VIP berish ────────────────────────────────────
app.post('/api/admin/give-vip', async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: 'userId kerak' });
        const id = parseInt(userId);
        if (isNaN(id)) return res.status(400).json({ error: 'Notogri ID' });
        const db = getDb();
        const now = Date.now();
        const vipEnd = now + 30*24*60*60*1000;
        let name = "Noma'lum";
        if (db.users[id]) {
            db.users[id].isVip = true;
            db.users[id].vipStart = now;
            db.users[id].vipEnd = vipEnd;
            name = db.users[id].name || name;
            saveDb(db);
        }
        if (!vipUsers.includes(id)) { vipUsers.push(id); saveVip(); }
        const fmt = ts => new Date(ts).toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric'});
        await bot.telegram.sendMessage(id,
            `🎉 <b>VIP a'zolik berildi!</b>\n\n📅 Boshlanish: <b>${fmt(now)}</b>\n⏳ Tugaydi: <b>${fmt(vipEnd)}</b>`,
            { parse_mode: 'HTML' }
        ).catch(() => {});
        res.json({ success: true, name, userId: id, vipEnd });
    } catch (err) {
        console.error('[give-vip]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ─── Admin: VIP o'chirish ─────────────────────────────────
app.post('/api/admin/remove-vip', async (req, res) => {
    try {
        const { userId } = req.body;
        if (!userId) return res.status(400).json({ error: 'userId kerak' });
        const id = parseInt(userId);
        if (isNaN(id)) return res.status(400).json({ error: 'Notogri ID' });
        const db = getDb();
        let found = false;
        let userName = "Noma'lum";
        if (db.users[id]) {
            userName = db.users[id].name || userName;
            db.users[id].isVip = false;
            db.users[id].vipEnd = null;
            db.users[id].vipStart = null;
            saveDb(db);
            found = true;
        }
        const vipIdx = vipUsers.indexOf(id);
        if (vipIdx !== -1) { vipUsers.splice(vipIdx, 1); saveVip(); found = true; }
        const wu = getWebUsers();
        for (const [k, u] of Object.entries(wu)) {
            if (u.tgId === String(id)) {
                u.isVip = false; u.vipEnd = null; u.vipStart = null;
                wu[k] = u; found = true;
            }
        }
        saveWebUsers(wu);
        if (found) {
            await bot.telegram.sendMessage(id,
                `⚠️ <b>VIP a'zoligingiz admin tomonidan bekor qilindi.</b>`,
                { parse_mode: 'HTML' }
            ).catch(() => {});
        }
        res.json({ success: true, found, userId: id, name: userName });
    } catch (err) {
        console.error('[remove-vip]', err.message);
        res.status(500).json({ error: err.message });
    }
});

// ─── Admin: VIP ro'yxat ───────────────────────────────────
app.get('/api/admin/vip-users', (req, res) => {
    try {
        const db = getDb();
        const list = [];
        Object.entries(db.users || {}).forEach(([uid, u]) => {
            if (u.isVip || vipUsers.includes(parseInt(uid))) {
                list.push({
                    id: parseInt(uid),
                    name: u.name || "Noma'lum",
                    username: u.username || '',
                    vipEnd: u.vipEnd || null,
                    expired: u.vipEnd ? Date.now() > u.vipEnd : false
                });
            }
        });
        res.json({ vipUsers: list, total: list.length });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

server.listen(PORT, '0.0.0.0', () => console.log(`🌐 Express+Socket.io server ${PORT}-portda`));

// ─── Socket.io connection handler ─────────────────────────
io.on('connection', (socket) => {
    const userName = socket.handshake.auth?.name;
    if (!userName) return;

    const key = userName.toLowerCase().trim();
    onlineUsers.set(key, { socketId: socket.id, name: userName });
    console.log(`🟢 [Socket] ${userName} ulandi (${onlineUsers.size} online)`);

    // Hamma ga online statusni yuborish
    io.emit('user_online', { name: userName });

    // ─── Xabar yuborish (WebSocket orqali) ────────────────
    socket.on('chat_message', async (data) => {
        try {
            const { fromName, toName, text, imageData } = data;
            if (!fromName || !toName || (!text?.trim() && !imageData)) return;

            // Bazaga saqlash
            const chats = getChatMsgs();
            const [n1, n2] = [fromName.toLowerCase().trim(), toName.toLowerCase().trim()].sort();
            const cid = n1 + '__CHAT__' + n2;
            if (!chats[cid]) chats[cid] = [];

            const msg = {
                id: Date.now() + '_' + Math.random().toString(36).slice(2,7),
                from: fromName,
                to: toName,
                text: text?.trim() || '',
                imageData: imageData || null,
                ts: Date.now(),
                read: false,
            };
            chats[cid].push(msg);
            if (chats[cid].length > 500) chats[cid] = chats[cid].slice(-500);
            saveChatMsgs(chats);

            // Yuboruvchiga confirm (tempId bilan)
            socket.emit('message_sent', { msg, tempId: data.tempId||null });

            // Qabul qiluvchiga real-time yuborish
            const toKey = toName.toLowerCase().trim();
            const toSocket = onlineUsers.get(toKey);
            if (toSocket) {
                io.to(toSocket.socketId).emit('new_message', { msg });
                console.log(`📨 [Socket] ${fromName} → ${toName} (online, realtime)`);
            } else {
                // Offline — Telegram orqali xabar
                console.log(`📭 [Socket] ${toName} offline — TG xabar yuboriladi`);
                const db = getDb();
                for (const [uid, u] of Object.entries(db.users || {})) {
                    if ((u.name||'').toLowerCase().trim() === toKey) {
                        const preview = imageData ? '🖼️ Rasm' : (text||'').slice(0,100);
                        bot.telegram.sendMessage(uid,
                            `💬 <b>Yangi xabar!</b>\n👤 <b>Kimdan:</b> ${fromName}\n📝 ${preview}`,
                            { parse_mode: 'HTML' }
                        ).catch(()=>{});
                        break;
                    }
                }
            }
        } catch (err) {
            console.error('[Socket chat_message]', err.message);
        }
    });

    // ─── Xabarni o'qilgan deb belgilash ───────────────────
    socket.on('mark_read', (data) => {
        try {
            const { myName, otherName } = data;
            if (!myName || !otherName) return;
            const chats = getChatMsgs();
            const [n1, n2] = [myName.toLowerCase().trim(), otherName.toLowerCase().trim()].sort();
            const cid = n1 + '__CHAT__' + n2;
            const myLow = myName.toLowerCase().trim();
            if (chats[cid]) {
                chats[cid].forEach(m => { if ((m.to||'').toLowerCase().trim() === myLow) m.read = true; });
                saveChatMsgs(chats);
            }
            // Yuboruvchiga ✓✓ signali
            const fromKey = otherName.toLowerCase().trim();
            const fromSocket = onlineUsers.get(fromKey);
            if (fromSocket) {
                io.to(fromSocket.socketId).emit('messages_read', { by: myName, chatWith: otherName });
            }
        } catch (err) { console.error('[Socket mark_read]', err.message); }
    });

    // ─── Typing indicator ─────────────────────────────────
    socket.on('typing', (data) => {
        const { fromName, toName, isTyping } = data;
        if (!fromName || !toName) return;
        const toKey = toName.toLowerCase().trim();
        const toSocket = onlineUsers.get(toKey);
        if (toSocket) {
            io.to(toSocket.socketId).emit('user_typing', { name: fromName, isTyping });
        }
    });

    // ─── Disconnect ───────────────────────────────────────
    socket.on('disconnect', () => {
        onlineUsers.delete(key);
        io.emit('user_offline', { name: userName });
        console.log(`🔴 [Socket] ${userName} uzildi (${onlineUsers.size} online)`);
    });
});

// Online foydalanuvchilar soni API
app.get('/api/online-count', (req, res) => {
    res.json({ count: onlineUsers.size, users: Array.from(onlineUsers.values()).map(u => u.name) });
});

const WEBHOOK_URL = process.env.WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL || process.env.RAILWAY_STATIC_URL || null;

// Server tirikligini tekshirish (Render health check / UptimeRobot)
app.get('/health', (req, res) => res.json({ ok: true, uptime: Math.round(process.uptime()) }));

// Mercury va boshqa default akkauntlarni yaratish
function ensureDefaultChallenges(){
    const ch = getChallenges();
    if(!ch.active || Object.keys(ch.active).length === 0){
        ch.active = {
            'ch_daily': {
                id:'ch_daily', title:'Kunlik 20 ta savol',
                description:'Bugun 20 ta savol ishlang',
                goal:20, type:'tests_today',
                endsAt: Date.now()+24*60*60*1000,
                createdBy:'Admin', participants:[], progress:{},
                createdAt: Date.now()
            },
            'ch_weekly': {
                id:'ch_weekly', title:'Haftalik 100 ball',
                description:'Bu hafta 100 ball topling',
                goal:100, type:'score_week',
                endsAt: Date.now()+7*24*60*60*1000,
                createdBy:'Admin', participants:[], progress:{},
                createdAt: Date.now()
            },
            'ch_accuracy': {
                id:'ch_accuracy', title:'Aniqlik ustasi',
                description:'80%+ aniqlik bilan 10 ta test ishlang',
                goal:10, type:'accuracy_tests',
                endsAt: Date.now()+7*24*60*60*1000,
                createdBy:'Admin', participants:[], progress:{},
                createdAt: Date.now()
            },
        };
        saveChallenges(ch);
        console.log('[Init] Default challengelar yaratildi');
    }
}
ensureDefaultChallenges();

function ensureDefaultAccounts() {
    const wu = getWebUsers();
    const defaults = [
        {
            username:'mercury', name:'Mercury', nickname:'mercury',
            password:'Yusuf_bro01', tgId:'7777', tgUsername:'',
            score:0, totalTests:0, totalCorrect:0, totalWrong:0,
            subjects:{}, isWebOnly:true, addedByAdmin:true, createdAt:Date.now(),
        },
        {
            username:'cmbk', name:'CMBK', nickname:'cmbk',
            password:'Yusuf_bro01', tgId:'3333', tgUsername:'',
            score:0, totalTests:0, totalCorrect:0, totalWrong:0,
            subjects:{}, isWebOnly:true, addedByAdmin:true, createdAt:Date.now(),
        },
    ];
    let changed = false;
    for (const acc of defaults) {
        if (!wu[acc.username]) { wu[acc.username]=acc; changed=true; }
    }
    if (changed) saveWebUsers(wu);
}
ensureDefaultAccounts();

async function startBot() {
    if (WEBHOOK_URL) {
        // Manzilda token emas, uning hashi; Telegram har so'rovga maxfiy kalit qo'shadi (secret_token)
        const tokenHash = require('crypto').createHash('sha256').update(BOT_TOKEN).digest('hex');
        const webhookPath = `/webhook/${tokenHash.slice(0, 32)}`;
        const secretToken = tokenHash.slice(32, 64);
        const fullUrl = `${(WEBHOOK_URL.startsWith('http') ? WEBHOOK_URL : 'https://' + WEBHOOK_URL).replace(/\/$/,'')}${webhookPath}`;
        app.use(bot.webhookCallback(webhookPath, { secretToken }));
        // Server uyg'onganda (Render) kelgan xabarlar yo'qolmasligi uchun: webhook o'zgarmagan bo'lsa qayta o'rnatmaymiz
        // va navbatdagi xabarlarni o'chirmaymiz
        const info = await bot.telegram.getWebhookInfo().catch(() => null);
        if (info?.url !== fullUrl) {
            await bot.telegram.setWebhook(fullUrl, { allowed_updates:['message','callback_query','inline_query'], drop_pending_updates: process.env.DROP_PENDING_UPDATES === '1', secret_token: secretToken });
        }
        console.log(`✅ Bot WEBHOOK rejimida ishga tushdi!`);
        console.log(`🔗 Webhook: ${fullUrl.replace(webhookPath, '/webhook/***')}`);
    } else {
        try { await bot.telegram.deleteWebhook(); } catch {}
        let attempt = 0;
        const maxAttempts = 5;
        const tryLaunch = async () => {
            attempt++;
            try { await bot.launch({ allowedUpdates:['message','callback_query','inline_query'], dropPendingUpdates:true }); console.log('✅ Bot POLLING rejimida ishga tushdi!'); }
            catch (err) {
                console.error(`❌ Bot ishga tushmadi (${attempt}/${maxAttempts}):`, err.message);
                if (attempt < maxAttempts) { const delay=attempt*3000; console.log(`⏳ ${delay/1000}s dan keyin qayta urinish...`); setTimeout(tryLaunch, delay); }
                else console.error('💀 Bot ishga tushmadi — barcha urinishlar tugadi');
            }
        };
        await tryLaunch();
    }
}

startBot().catch(err => console.error('❌ startBot xatolik:', err.message));
// Botning "Menu" tugmasi (yozish maydoni yonida) Reyting WebApp'ini ochadi
(function setMenuButton() {
    const base = publicUrl();
    if (!base.startsWith('https://')) return;
    bot.telegram.setChatMenuButton({ menuButton: { type: 'web_app', text: '🏆 Reyting', web_app: { url: `${base}/leaderboard/` } } })
        .then(() => console.log('✅ Menu tugmasi: 🏆 Reyting WebApp'))
        .catch((e) => console.error('[menu button]', e.message));
})();
// Avtomatik testlar uchun (faqat NODE_ENV=test)
if (process.env.NODE_ENV === 'test') global.__studentai = { payments, library, bank, uploadFeature, leaderboard };
// 💳 Userbot: saqlangan sessiya bo'lsa CardXabar xabarlarini tinglashni boshlaydi
userbot.start().catch((err) => console.error('❌ [userbot]', err.message));
// To'xtashda: botni to'xtatish va (bo'lsa) ma'lumotlarni Postgres'ga oxirgi marta yozish
async function shutdown(sig) {
    try { bot.stop(sig); } catch {}
    try { stats.flush(); } catch {}
    if (typeof global.__beforeExit === 'function') { try { await global.__beforeExit(sig); } catch (e) { console.error('[shutdown]', e.message); } }
    process.exit(0);
}
process.once('SIGINT',  () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));