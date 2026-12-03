'use strict';
// ============================================================
// TEST FAYLLARINI O'QISH (AI'siz, bepul)
// Qo'llab-quvvatlanadi: .doc .docx .txt .pdf .xlsx .xls .csv .tsv
// Formatlar:
//   1) Raqamlangan:  "1. Savol"  +  "A. variant" / "А) variant"  ( * yoki + to'g'ri javob)
//   2) HEMIS:        ++++ savol ==== #to'g'ri ==== xato ...
//   3) Jadval:       Savol | To'g'ri javob | Xato | Xato | Xato | (til)
// Natija: [{ q, options: [...], correct: index | null }]
// ============================================================

const path = require('path');

const MAX_OPTIONS = 6;

// ─── Fayldan matn yoki jadval olish ─────────────────────────
async function extractContent(buffer, fileName) {
    const ext = path.extname(fileName || '').toLowerCase();

    if (['.xlsx', '.xls', '.csv', '.tsv', '.ods'].includes(ext)) {
        // Ba'zi ".xls" lar aslida tab bilan ajratilgan matn (sizning shabloningiz kabi)
        const asText = decodeText(buffer);
        if (ext !== '.xlsx' && ext !== '.ods' && looksLikeDelimitedText(asText)) {
            return { type: 'rows', rows: splitDelimited(asText) };
        }
        const XLSX = require('xlsx');
        const wb = XLSX.read(buffer, { type: 'buffer' });
        // Har bir varaq alohida o'qiladi: varaqlarning ustunlari har xil bo'lishi mumkin (masalan, "Shablon" varag'i)
        const rows = [];
        const sheets = [];
        for (const name of wb.SheetNames) {
            const sheetRows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '' });
            rows.push(...sheetRows);
            sheets.push(sheetRows);
        }
        return { type: 'rows', rows, sheets };
    }

    if (ext === '.doc' || ext === '.docx') {
        const WordExtractor = require('word-extractor');
        const doc = await new WordExtractor().extract(buffer);
        return { type: 'text', text: doc.getBody() };
    }

    if (ext === '.pdf') {
        const { PDFParse } = require('pdf-parse');
        const parser = new PDFParse({ data: buffer });
        try {
            const res = await parser.getText();
            return { type: 'text', text: res.text || '' };
        } finally {
            await parser.destroy().catch(() => {});
        }
    }

    // .txt va noma'lum — matn sifatida
    return { type: 'text', text: decodeText(buffer) };
}

// UTF-8 bo'lmasa (eski Windows fayllari) — windows-1251
function decodeText(buffer) {
    const utf8 = buffer.toString('utf8');
    const bad = (utf8.match(/�/g) || []).length;
    if (bad > 5) {
        try { return new TextDecoder('windows-1251').decode(buffer); } catch { /* ignore */ }
    }
    return utf8.replace(/^﻿/, '');
}

function looksLikeDelimitedText(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length || /[\u0000-\u0008]/.test(text.slice(0, 2000))) return false;
    const withTabs = lines.filter((l) => (l.match(/\t/g) || []).length >= 2).length;
    return withTabs / lines.length > 0.6;
}

function splitDelimited(text) {
    return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split('\t'));
}

// ─── Yordamchilar ───────────────────────────────────────────
const clean = (s) => String(s ?? '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim();

// Variant belgisi: A. / a) / А. / Б) / 1) emas. Lotin A-F, kirill А-Е (Д bilan)
const OPTION_RE = /^\s*([*+#]?)\s*([A-Fa-fА-Еа-еЁё])\s*[.)\-:]\s*(.*)$/u;
const QUESTION_RE = /^\s*(\d{1,4})\s*[.)]\s*(.+)$/u;
// Mavzu sarlavhasi: "1-mavzu. Nomi" / "Mavzu 3: Nomi" / "2-mavzu: Nomi"
const TOPIC_RE = /^\s*(?:(\d{1,3})\s*-?\s*mavzu|mavzu\s*(\d{1,3}))\s*[.:)\-–]?\s*(.*)$/iu;
const ANSWER_LINE_RE = /^\s*(?:javob|to['‘’`]?g['‘’`]?ri\s+javob|ответ|answer)\s*[:\-]\s*([A-Fa-fА-Еа-е])\b/iu;

const LETTER_INDEX = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, 'а': 0, 'б': 1, 'в': 2, 'г': 3, 'д': 4, 'е': 5 };

// To'g'ri javob belgisi: boshida yoki oxirida * / + / #
function stripMarker(text, prefixMarker) {
    let t = clean(text);
    let marked = !!prefixMarker;
    if (/^[*+#]\s*/.test(t)) { marked = true; t = t.replace(/^[*+#]\s*/, ''); }
    if (/\s*\*+$/.test(t)) { marked = true; t = t.replace(/\s*\*+$/, ''); }
    if (/\s+[+#]$/.test(t)) { marked = true; t = t.replace(/\s+[+#]$/, ''); }
    return { text: clean(t), marked };
}

// ─── 1) Raqamlangan format ─────────────────────────────────
function parseNumbered(text) {
    const lines = text.split(/\r?\n/).map((l) => l.replace(/ /g, ' ')).filter((l) => l.trim());
    const out = [];
    let cur = null;
    let topic = null; // joriy mavzu (bo'lsa)

    const push = () => {
        if (cur && cur.q && cur.options.length >= 2) { delete cur.closed; out.push(cur); }
        cur = null;
    };
    const start = (q) => { push(); cur = { q: clean(q), options: [], correct: null, ...(topic ? { topic } : {}) }; };

    for (const raw of lines) {
        const line = raw.trim();
        const optM = line.match(OPTION_RE);
        const qM = line.match(QUESTION_RE);
        const ansM = line.match(ANSWER_LINE_RE);
        const topicM = line.match(TOPIC_RE);

        if (topicM && !optM) {
            push();
            const n = topicM[1] || topicM[2];
            topic = clean(`${n}-mavzu${topicM[3] ? `. ${topicM[3]}` : ''}`);
            continue;
        }
        if (cur && ansM) {
            const idx = LETTER_INDEX[ansM[1].toLowerCase()];
            if (idx !== undefined && idx < cur.options.length) cur.correct = idx;
            cur.closed = true; // "To'g'ri javob" qatoridan keyin yangi savol boshlanadi
            continue;
        }
        // Variant (savol ochilgan bo'lsa). "A" harfi bilan boshlanadigan savol matnini
        // variant deb o'ylab qolmaslik uchun: variantlar ketma-ket bo'lishi kerak
        if (cur && optM) {
            const expected = cur.options.length;
            const idx = LETTER_INDEX[optM[2].toLowerCase()];
            if (idx === expected) {
                const { text: t, marked } = stripMarker(optM[3], optM[1]);
                if (marked && cur.correct === null) cur.correct = idx;
                cur.options.push(t);
                continue;
            }
        }
        if (qM && (!cur || cur.options.length >= 2 || !cur.q)) {
            start(qM[2]);
            continue;
        }
        // Raqamsiz savol: oldingi savol "To'g'ri javob" bilan yopilgan bo'lsa yoki hali savol yo'q bo'lsa
        if (!cur || cur.closed) {
            start(line);
            continue;
        }
        // Davom etayotgan qator: savol yoki oxirgi variantga qo'shiladi
        if (cur) {
            if (cur.options.length === 0) cur.q = clean(`${cur.q} ${line}`);
            else {
                const last = cur.options.length - 1;
                const { text: t, marked } = stripMarker(`${cur.options[last]} ${line}`);
                cur.options[last] = t;
                if (marked && cur.correct === null) cur.correct = last;
            }
        }
    }
    push();
    return out;
}

// ─── 2) HEMIS formati (++++ / ====) ────────────────────────
function parseHemis(text) {
    if (!/\+{4}/.test(text) || !/={4}/.test(text)) return [];
    const out = [];
    for (const block of text.split(/\+{4,}/)) {
        const parts = block.split(/={4,}/).map((p) => clean(p.replace(/\r?\n/g, ' '))).filter(Boolean);
        if (parts.length < 3) continue;
        const q = parts[0].replace(/^\d{1,4}\s*[.)]\s*/, '');
        const options = [];
        let correct = null;
        parts.slice(1).forEach((p) => {
            const marked = p.startsWith('#');
            const t = clean(p.replace(/^#\s*/, ''));
            if (marked && correct === null) correct = options.length;
            options.push(t);
        });
        out.push({ q, options, correct });
    }
    return out;
}

// ─── 3) Jadval (Excel / CSV) ───────────────────────────────
// Ustunlar avtomatik aniqlanadi (fayl tuzilishi har xil bo'ladi):
//  • Sarlavha qatori bo'lsa: "savol / вопрос / question", "to'g'ri javob / kalit / ответ / answer",
//    "A, B, C, D / variant / вариант", "№ / fan / mavzu / тема / til" (tashlab ketiladi)
//  • Sarlavha bo'lmasa: savol — eng uzun matnli, ko'p qatorda to'ldirilgan va takrorlanmaydigan ustun.
//    Fan/mavzu ustuni (takrorlanadi yoki birlashtirilgan katak tufayli bo'sh) va № ustuni tashlab ketiladi.
//  • To'g'ri javob: javob ustuni (A–F, 1–6 yoki variant matni) → variantdagi belgi (#, +, *) →
//    bo'lmasa shablon qoidasi: savoldan keyingi birinchi variant to'g'ri.
const LANG_CELL = /^(uz|uzb|ru|rus|en|eng)$/i;
const H_Q = /^(savol|savollar|savol matni|test|test savoli|вопрос|вопросы|question|questions|topshiriq)(?!\p{L})/iu;
const H_ANS = /(to['ʻ’‘`]?g['ʻ’‘`]?ri|togri|javob kaliti|kalit|правильн|ответ|answer|correct|key)/i;
const H_OPT = /^(([a-fа-е])\)?|variant\s*\d*|вариант\s*\d*|option\s*\d*|javob\s*[a-fа-е1-6]|[a-fа-е]\s*variant|noto['ʻ’‘`]?g['ʻ’‘`]?ri.*|неправильн.*|wrong.*|distractor.*)$/i;
const H_SKIP = /^(№|#|n|no|nomer|raqam|t\/r|п\/п|id|fan|fan nomi|mavzu|тема|предмет|subject|topic|daraja|qiyinlik|level|til|язык|lang|ball|балл)\.?$/i;
const letterIdx = (v) => {
    const t = clean(v).replace(/[.)]/g, '').toUpperCase();
    if (/^[A-F]$/.test(t)) return t.charCodeAt(0) - 65;
    const cyr = 'АБВГДЕ'.indexOf(t);
    if (cyr >= 0) return cyr;
    if (/^[1-6]$/.test(t)) return Number(t) - 1;
    return null;
};

function detectHeader(rows) {
    for (let i = 0; i < Math.min(3, rows.length); i++) {
        const cells = rows[i];
        // Sarlavha katagi qisqa bo'ladi ("Savol", "Вопрос"); "Savol 1: ..." kabi uzun matn — bu ma'lumot qatori
        const qCol = cells.findIndex((c) => c && c.length <= 30 && H_Q.test(c) && !/\d\s*[:.)]/.test(c));
        if (qCol < 0) continue;
        const map = { headerRow: i, qCol, ansCol: -1, optCols: [], skip: new Set() };
        cells.forEach((c, j) => {
            if (j === qCol || !c) return;
            if (H_SKIP.test(c)) map.skip.add(j);
            else if (H_ANS.test(c) && !H_OPT.test(c) && map.ansCol < 0 && !/^javob\s*[a-fа-е1-6]$/i.test(c)) map.ansCol = j;
            else if (j > qCol) map.optCols.push(j);
        });
        return map;
    }
    return null;
}

function detectColumns(rows) {
    const width = Math.max(...rows.map((r) => r.length));
    const stats = [];
    for (let j = 0; j < width; j++) {
        const vals = rows.map((r) => r[j] || '');
        const filled = vals.filter(Boolean);
        const fill = filled.length / rows.length;
        const distinct = filled.length ? new Set(filled.map((v) => v.toLowerCase())).size / filled.length : 0;
        const avgLen = filled.length ? filled.reduce((s, v) => s + v.length, 0) / filled.length : 0;
        const numeric = filled.length && filled.filter((v) => /^\d{1,5}[.)]?$/.test(v)).length / filled.length > 0.8;
        const lang = filled.length && filled.filter((v) => LANG_CELL.test(v)).length / filled.length > 0.8;
        const letters = filled.length && filled.filter((v) => letterIdx(v) !== null).length / filled.length > 0.8;
        stats.push({ j, fill, distinct, avgLen, numeric, lang, letters });
    }
    // Savol: to'ldirilgan (≥60%), takrorlanmaydigan (≥70%) va eng uzun matnli ustunlardan chapdagisi
    const cands = stats.filter((c) => c.fill >= 0.6 && c.distinct >= 0.7 && !c.numeric && !c.lang && !c.letters && c.avgLen >= 3);
    if (!cands.length) return null;
    const maxLen = Math.max(...cands.map((c) => c.avgLen));
    const q = cands.find((c) => c.avgLen >= maxLen * 0.6) || cands[0];
    const after = stats.filter((c) => c.j > q.j && c.fill >= 0.3 && !c.lang && !c.numeric);
    const ans = after.find((c) => c.letters && c.fill >= 0.5);
    const optCols = after.filter((c) => !c.letters || c !== ans).filter((c) => c !== ans).map((c) => c.j);
    return { headerRow: -1, qCol: q.j, ansCol: ans ? ans.j : -1, optCols, skip: new Set() };
}

function parseRows(rawRows) {
    const rows = (rawRows || []).map((r) => (r || []).map(clean)).filter((r) => r.some(Boolean));
    if (!rows.length) return [];
    const map = detectHeader(rows) || detectColumns(rows.slice(0, 400));
    if (!map) return [];
    // Sarlavhada "javob" ustuni bor-u, deyarli bo'sh bo'lsa — yo'q deb hisoblaymiz (shablon qoidasi ishlaydi)
    if (map.ansCol >= 0) {
        const data = rows.filter((_, i) => i !== map.headerRow && rows[i][map.qCol]);
        const filled = data.filter((r) => r[map.ansCol]).length;
        if (!data.length || filled < data.length * 0.5) map.ansCol = -1;
    }
    const out = [];
    rows.forEach((cells, i) => {
        if (i === map.headerRow) return;
        const q = (cells[map.qCol] || '').replace(/^\d{1,4}\s*[.)]\s+/, ''); // "12. Savol" → "Savol"
        if (!q) return;
        if (/^savol(\s+matni)?$/i.test(q)) return; // takroriy sarlavha
        let options = [];
        let correct = null;
        for (const j of map.optCols.slice(0, MAX_OPTIONS + 1)) {
            const v = cells[j];
            if (!v || LANG_CELL.test(v)) continue;
            const { text, marked } = stripMarker(v);
            if (!text) continue;
            if (marked && correct === null) correct = options.length;
            options.push(text);
        }
        if (options.length < 2) return;
        // Javob ustuni: harf/raqam yoki variant matni
        if (map.ansCol >= 0 && cells[map.ansCol]) {
            const av = cells[map.ansCol];
            const li = letterIdx(av);
            const ti = options.findIndex((o) => o.toLowerCase() === av.toLowerCase());
            if (ti >= 0) correct = ti;
            else if (li !== null && li < options.length) correct = li;
            else if (av.length > 1) { options = [av, ...options]; correct = 0; } // "to'g'ri javob" + "noto'g'rilar" shabloni
        }
        // Shablon qoidasi: belgi ham, javob ustuni ham bo'lmasa — birinchi variant to'g'ri
        let assumed = false;
        if (correct === null && map.ansCol < 0) { correct = 0; assumed = true; }
        out.push({ q, options, correct, ...(assumed ? { assumedFirst: true } : {}) });
    });
    return out;
}

// ─── Umumiy ────────────────────────────────────────────────
function normalizeQuestions(list) {
    const seen = new Set();
    const out = [];
    for (const item of list) {
        const q = clean(item.q);
        let options = item.options.map(clean).filter(Boolean).slice(0, MAX_OPTIONS);
        if (!q || options.length < 2) continue;
        let correct = Number.isInteger(item.correct) && item.correct < options.length ? item.correct : null;
        // Takroriy variantlarni olib tashlash (to'g'ri javob indeksini saqlagan holda)
        const correctText = correct !== null ? options[correct] : null;
        options = options.filter((o, i, a) => a.indexOf(o) === i);
        if (correctText !== null) correct = options.indexOf(correctText);
        const key = `${q}|${options.join('|')}`.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ q, options, correct, ...(item.topic ? { topic: clean(item.topic) } : {}), ...(item.assumedFirst && correct === 0 ? { assumedFirst: true } : {}) });
    }
    return out;
}

function parseContent(content) {
    if (content.type === 'rows') {
        const sheets = content.sheets?.length ? content.sheets : [content.rows];
        return normalizeQuestions(sheets.flatMap((rows) => parseRows(rows)));
    }
    const text = content.text || '';
    const hemis = parseHemis(text);
    const numbered = parseNumbered(text);
    return normalizeQuestions(hemis.length > numbered.length ? hemis : numbered);
}

// Matn tilini taxminiy aniqlash (kirill ko'p bo'lsa — rus)
function detectLang(questions) {
    const sample = questions.slice(0, 30).map((q) => q.q).join(' ');
    const cyr = (sample.match(/[А-Яа-яЁё]/g) || []).length;
    const lat = (sample.match(/[A-Za-z]/g) || []).length;
    return cyr > lat ? 'ru' : 'uz';
}

module.exports = { extractContent, parseContent, normalizeQuestions, detectLang, MAX_OPTIONS, _raw: { parseNumbered, parseHemis, parseRows } };
