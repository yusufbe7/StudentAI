'use strict';
// ============================================================
// KO'P TILLILIK: o'zbek (lotin), o'zbek (kirill), rus
//  • Matnlar modullarda add({ uz: {...}, ru: {...} }) bilan ro'yxatga olinadi
//  • Kirill — lotin matndan avtomatik (toCyr). Kirill tanlagan foydalanuvchiga
//    botning BARCHA chiquvchi xabarlari kirillga o'giriladi (wrapTelegram)
//  • Tugmalar: kiruvchi matn (rus yoki kirill) asl lotin nomiga qaytariladi,
//    shuning uchun bot.hears() lar faqat lotin nom bilan ishlayveradi
// ============================================================

const LANGS = ['uz', 'uzc', 'ru'];
const LANG_LABELS = { uz: "🇺🇿 O'zbekcha", uzc: '🇺🇿 Ўзбекча', ru: '🇷🇺 Русский' };
const dict = { uz: {}, ru: {} };

function add(d) {
    Object.assign(dict.uz, d.uz || {});
    Object.assign(dict.ru, d.ru || {});
    for (const [k, v] of Object.entries(d.ru || {})) if (k.startsWith('btn_')) buttonMap.set(v, dict.uz[k]);
    for (const [k, v] of Object.entries(d.uz || {})) if (k.startsWith('btn_')) { buttonMap.set(toCyr(v), v); knownButtons.add(v); }
}
const knownButtons = new Set(); // lotin tugma nomlari (menyu)
const isKnownButton = (text) => knownButtons.has(text);

function fill(s, vars) {
    if (!vars) return s;
    return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

// t('ru', 'key', {n: 5}). Kirill uchun lotin matn qaytadi — u chiqishda avtomatik o'giriladi
function t(lang, key, vars) {
    const l = lang === 'ru' ? 'ru' : 'uz';
    const s = dict[l][key] ?? dict.uz[key] ?? key;
    return fill(s, vars);
}

// ─── Lotin → kirill ──────────────────────────────────────────
const APOS = "['‘’ʻʼ`]";
const VOWELS = 'aeiouAEIOU';
const SINGLE = {
    a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о',
    p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', c: 'ц', w: 'в',
};
const MULTI = [
    [new RegExp(`^o${APOS}`, 'i'), 'ў'], [new RegExp(`^g${APOS}`, 'i'), 'ғ'],
    [/^sh/i, 'ш'], [/^ch/i, 'ч'], [new RegExp(`^yo(?!${APOS})`, 'i'), 'ё'], [/^yu/i, 'ю'], [/^ya/i, 'я'], [/^ye/i, 'е'],
];
const isUp = (c) => !!c && c !== c.toLowerCase() && c === c.toUpperCase();
const caseLike = (src, out) => {
    if (!isUp(src[0])) return out;
    return src.length > 1 && isUp(src[1]) ? out.toUpperCase() : out[0].toUpperCase() + out.slice(1);
};

function wordToCyr(w) {
    let out = '';
    let i = 0;
    while (i < w.length) {
        const rest = w.slice(i);
        let done = false;
        for (const [re, cyr] of MULTI) {
            const m = rest.match(re);
            if (m) {
                // "s'h" kabi holatlarda ham to'g'ri
                out += caseLike(m[0][0] + (m[0][1] || ''), cyr);
                i += m[0].length; done = true; break;
            }
        }
        if (done) continue;
        const ch = w[i];
        const low = ch.toLowerCase();
        if (low === 'e' && (i === 0 || !/[a-zA-Z]/.test(w[i - 1]))) { out += ch === low ? 'э' : 'Э'; i++; continue; }
        if (new RegExp(APOS).test(ch)) {
            // tutuq belgisi (ma'no → маъно)
            out += i > 0 && VOWELS.includes(w[i - 1]) ? 'ъ' : '';
            i++; continue;
        }
        if (SINGLE[low]) { out += ch === low ? SINGLE[low] : SINGLE[low].toUpperCase(); i++; continue; }
        out += ch; i++;
    }
    return out;
}

// HTML teglar, entity'lar, havolalar, @username, /buyruq, <code>/<pre> ichi o'girilmaydi
function toCyr(text) {
    if (!text || typeof text !== 'string') return text;
    const re = /(<(code|pre)[^>]*>[\s\S]*?<\/\2>|<[^>]+>|&[#\w]+;|https?:\/\/\S+|t\.me\/\S+|@\w+|\/[a-z_]+\b|[A-Za-z]+(?:['‘’ʻʼ`][A-Za-z]+)*['‘’ʻʼ`]?)/g;
    const WORD = /^[A-Za-z]+(?:['‘’ʻʼ`][A-Za-z]+)*['‘’ʻʼ`]?$/;
    return text.replace(re, (m) => (WORD.test(m) ? wordToCyr(m) : m));
}

// ─── Kiruvchi tugma matnini asl (lotin) nomiga qaytarish ─────
const buttonMap = new Map(); // ko'rinadigan matn → lotin asl
const MAX_MAP = 20000;
function remember(shown, original) {
    if (shown === original) return;
    if (buttonMap.size > MAX_MAP) buttonMap.clear();
    buttonMap.set(shown, original);
}
const canonButton = (text) => buttonMap.get(text) ?? text;

function cyrMarkup(markup) {
    if (!markup) return markup;
    const m = typeof markup === 'string' ? JSON.parse(markup) : markup;
    const conv = (rows) => rows.map((row) => row.map((b) => {
        if (typeof b === 'string') { const c = toCyr(b); remember(c, b); return c; }
        if (b && typeof b.text === 'string') { const c = toCyr(b.text); remember(c, b.text); return { ...b, text: c }; }
        return b;
    }));
    const out = { ...m };
    if (Array.isArray(m.keyboard)) out.keyboard = conv(m.keyboard);
    if (Array.isArray(m.inline_keyboard)) out.inline_keyboard = conv(m.inline_keyboard);
    return out;
}

// Kirill foydalanuvchi uchun ctx.telegram ni o'rab oladi: barcha matnlar kirillga o'tadi
function wrapTelegram(telegram) {
    const w = Object.create(telegram);
    w.callApi = function (method, payload = {}, opts) {
        const p = { ...payload };
        for (const k of ['text', 'caption']) if (typeof p[k] === 'string') p[k] = toCyr(p[k]);
        if (p.reply_markup) p.reply_markup = cyrMarkup(p.reply_markup);
        if (method === 'answerCallbackQuery' && typeof p.text === 'string') p.text = toCyr(p.text);
        return telegram.callApi.call(telegram, method, p, opts);
    };
    return w;
}

module.exports = { LANGS, LANG_LABELS, add, t, toCyr, canonButton, wrapTelegram, isKnownButton };
