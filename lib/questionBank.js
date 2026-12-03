'use strict';
// ============================================================
// SAVOLLAR BANKI — bir xil savollarni qayta yuklamaslik va AI'ni qayta chaqirmaslik
//
//  • Har savolga "barmoq izi": hash = sha256(normallashgan savol + saralangan normallashgan variantlar)
//    Normallashtirish: kichik harf, o' / oʻ / o‘ / o` → bitta belgi, tinish belgilari va ortiqcha probel yo'q,
//    variantlar alifbo tartibida (tartib farq qilmaydi).
//  • Deyarli bir xil savollar: trigram o'xshashligi (PostgreSQL pg_trgm similarity() kabi) ≥ 0.9
//  • AI keshi: tartibsiz fayl matni bo'laklarga bo'linadi, har bo'lakning hashi bo'yicha AI natijasi saqlanadi
//
// Ma'lumot (<DATA_DIR>/bank/):
//   questions.json  { [hash]: { q, options, correct, source, conf, reports, pools, tests, at } }
//                   correct — to'g'ri variantning normallashgan matni (variantlar tartibidan mustaqil)
//                   source  — 'file' | 'ai' | 'verified'
//   ai_cache.json   { [chunkHash]: { questions, at } }
// Tuzilma docs/schema.sql dagi questions / test_questions jadvallariga mos — Postgres'ga ko'chirish oson.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const APOS_RE = /[ʻʼ‘’`´']/g;
function normText(s) {
    return String(s || '')
        .toLowerCase()
        .replace(/^🤖\s*/u, '')
        .replace(APOS_RE, "'")
        .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
        .replace(/'(?!\p{L})|(?<!\p{L})'/gu, ' ') // so'z ichidagi apostrof qoladi (o'qish), chetidagisi — yo'q
        .replace(/\s+/g, ' ')
        .trim();
}
function hashOf(q, options = []) {
    const opts = (options || []).map(normText).filter(Boolean).sort();
    return crypto.createHash('sha256').update(`${normText(q)}\u0001${opts.join('\u0002')}`).digest('hex');
}

// pg_trgm kabi: har so'z "  so'z " ko'rinishida to'ldirilib trigrammalarga bo'linadi
function trigrams(text) {
    const set = new Set();
    for (const w of normText(text).split(' ')) {
        if (!w) continue;
        const p = `  ${w} `;
        for (let i = 0; i < p.length - 2; i++) set.add(p.slice(i, i + 3));
    }
    return set;
}
function similarity(a, b) {
    if (!a.size || !b.size) return 0;
    let inter = 0;
    for (const t of a) if (b.has(t)) inter++;
    return inter / (a.size + b.size - inter);
}
const words = (text) => [...new Set(normText(text).split(' ').filter((w) => w.length >= 3))];
const fullText = (q, options) => `${q} ${(options || []).map(normText).sort().join(' ')}`;

function atomicWrite(file, data) {
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data));
    fs.renameSync(tmp, file);
}

function createBank(dataDir, { similarThreshold = 0.9 } = {}) {
    const dir = path.join(dataDir, 'bank');
    fs.mkdirSync(dir, { recursive: true });
    const qPath = path.join(dir, 'questions.json');
    const cPath = path.join(dir, 'ai_cache.json');
    const load = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return {}; } };
    const Q = load(qPath);
    const C = load(cPath);

    // So'z → savollar indeksi (o'xshash savollarni tez topish uchun; trigram indeksiga qaraganda xotira kam)
    const wordIdx = new Map();
    const indexOne = (h, e) => { for (const w of words(e.q)) { let s = wordIdx.get(w); if (!s) wordIdx.set(w, (s = new Set())); s.add(h); } };
    for (const [h, e] of Object.entries(Q)) indexOne(h, e);

    // Yozish: bir necha o'zgarish bitta yozuvga birlashtiriladi
    let dirtyQ = false, dirtyC = false, timer = null;
    const flush = () => {
        timer = null;
        try { if (dirtyQ) atomicWrite(qPath, Q); if (dirtyC) atomicWrite(cPath, C); } catch (e) { console.error('[bank] write', e.message); }
        dirtyQ = dirtyC = false;
    };
    const schedule = () => { if (!timer) timer = setTimeout(flush, 1500); };
    process.once('beforeExit', flush);

    function correctText(q) {
        return q.correct !== null && q.correct !== undefined && q.options?.[q.correct] !== undefined ? normText(q.options[q.correct]) : null;
    }

    // Eng o'xshash savol (≥ threshold) yoki null
    // Tezlik: nomzodlar faqat eng KAM uchraydigan so'zlardan olinadi (≥60% so'z mos kelishi kerak bo'lgani uchun
    // mos savol albatta shu so'zlardan birini o'z ichiga oladi), keng tarqalgan so'zlar ("qaysi", "nima") ro'yxati
    // aylanib chiqilmaydi — faqat Set.has bilan tekshiriladi. Trigrammalar keshlanadi.
    const triCache = new Map();
    const triOf = (h, e) => { let t = triCache.get(h); if (!t) { t = trigrams(fullText(e.q, e.options)); if (triCache.size > 50000) triCache.clear(); triCache.set(h, t); } return t; };
    function findSimilar(q, options) {
        const ws = words(q);
        if (ws.length < 2) return null;
        const need = Math.ceil(ws.length * 0.6);
        const sets = ws.map((w) => wordIdx.get(w) || new Set()).sort((a, b) => a.size - b.size);
        const counts = new Map();
        for (const set of sets.slice(0, ws.length - need + 1)) {
            for (const h of set) {
                if (counts.has(h)) continue;
                let c = 0;
                for (const s2 of sets) if (s2.has(h)) c++;
                counts.set(h, c);
            }
        }
        const cands = [...counts.entries()].filter(([, c]) => c >= need).sort((a, b) => b[1] - a[1]).slice(0, 30);
        if (!cands.length) return null;
        const tri = trigrams(fullText(q, options));
        let best = null;
        for (const [h] of cands) {
            const e = Q[h];
            const s = similarity(tri, triOf(h, e));
            if (s >= similarThreshold && (!best || s > best.score)) best = { hash: h, score: s };
        }
        return best;
    }

    // Savolni bankdan topish: { hash, entry, exact, score } | null
    function lookup(q) {
        const h = hashOf(q.q, q.options);
        if (Q[h]) return { hash: h, entry: Q[h], exact: true, score: 1 };
        const sim = findSimilar(q.q, q.options);
        return sim ? { hash: sim.hash, entry: Q[sim.hash], exact: false, score: sim.score } : null;
    }

    // Bankdagi to'g'ri javobni yangi savol variantlari ichidan topish (tartib boshqacha bo'lishi mumkin)
    function answerIndexFor(q, entry) {
        if (!entry?.correct) return null;
        const i = q.options.findIndex((o) => normText(o) === entry.correct);
        return i >= 0 ? i : null;
    }

    // Yuklangan savollar ro'yxatini tahlil qilish:
    //  • bankdagi javoblar bilan to'ldiradi (q.correct, q.bankSource)
    //  • qaysi umumiy to'plamga (pool) qancha mos kelishini hisoblaydi
    function analyze(questions) {
        let known = 0, filled = 0;
        const poolHits = new Map();
        for (const q of questions) {
            const hit = lookup(q);
            if (!hit) continue;
            known++;
            q.bankHash = hit.hash;
            if ((q.correct === null || q.correct === undefined)) {
                const idx = answerIndexFor(q, hit.entry);
                if (idx !== null) { q.correct = idx; q.bankSource = hit.entry.source; if (hit.entry.source === 'ai') { q.aiGuess = true; q.confidence = hit.entry.conf || null; } filled++; }
            }
            for (const p of hit.entry.pools || []) poolHits.set(p, (poolHits.get(p) || 0) + 1);
        }
        let bestPool = null;
        for (const [p, n] of poolHits) if (!bestPool || n > bestPool.hits) bestPool = { poolId: p, hits: n };
        if (bestPool) bestPool.ratio = questions.length ? bestPool.hits / questions.length : 0;
        return { total: questions.length, known, fresh: questions.length - known, filled, bestPool };
    }

    // Test savollarini bankka yozish (mavjud bo'lsa yangilanadi). source: 'file' | 'ai'
    function addQuestions(questions, { testId, poolId } = {}) {
        let added = 0;
        for (const q of questions) {
            if (!q?.q || !Array.isArray(q.options) || q.options.length < 2) continue;
            const h = q.bankHash && Q[q.bankHash] ? q.bankHash : hashOf(q.q, q.options);
            let e = Q[h];
            const ct = correctText(q);
            const src = q.aiGuess ? 'ai' : 'file';
            if (!e) {
                e = Q[h] = { q: q.q.replace(/^🤖\s*/u, ''), options: q.options, correct: ct, source: ct ? src : null, conf: q.confidence || null, reports: 0, pools: [], tests: [], at: Date.now() };
                indexOne(h, e);
                added++;
            } else if (ct && (!e.correct || (e.source === 'ai' && src === 'file'))) {
                // Fayldagi javob AI taxminidan ustun; tasdiqlangan javob o'zgarmaydi
                if (e.source !== 'verified') { e.correct = ct; e.source = src; e.conf = q.confidence || null; }
            }
            if (testId && !e.tests.includes(testId)) e.tests.push(testId);
            if (poolId && !e.pools.includes(poolId)) e.pools.push(poolId);
            q.bankHash = h;
        }
        dirtyQ = true; schedule();
        return added;
    }

    function setAiAnswer(q, idx, confidence) {
        const h = q.bankHash || hashOf(q.q, q.options);
        const e = Q[h];
        if (!e || e.source === 'verified' || e.source === 'file') return;
        e.correct = normText(q.options[idx]); e.source = 'ai'; e.conf = confidence || null;
        dirtyQ = true; schedule();
    }
    function verify(hash, optionText) {
        const e = Q[hash];
        if (!e) return false;
        e.correct = normText(optionText); e.source = 'verified';
        dirtyQ = true; schedule();
        return true;
    }
    // Shikoyat: 3 xil foydalanuvchi → savol yashiriladi. true qaytsa — hozir yashirildi
    function report(hash, userId) {
        const e = Q[hash];
        if (!e) return false;
        e.reporters ||= [];
        if (!e.reporters.includes(String(userId))) e.reporters.push(String(userId));
        e.reports = e.reporters.length;
        let justHidden = false;
        if (!e.hidden && !e.restored && e.reports >= 3) { e.hidden = true; justHidden = true; }
        dirtyQ = true; schedule();
        return justHidden;
    }
    // Telegram tugma ma'lumoti 64 baytdan oshmasin: hash prefiksi bilan ham ishlaydi
    function unhide(hashOrPrefix) { const hash = Q[hashOrPrefix] ? hashOrPrefix : Object.keys(Q).find((k) => k.startsWith(hashOrPrefix)); const e = hash && Q[hash]; if (e) { e.hidden = false; e.restored = true; dirtyQ = true; schedule(); } }
    const get = (hash) => Q[hash] || null;

    // ─── Admin panel ───────────────────────────────────────────
    // Shikoyat qilingan / yashirilgan savollar (resolved — admin ko'rib chiqqan)
    function reported() {
        return Object.entries(Q).filter(([, e]) => (e.reports || 0) > 0 || e.hidden || e.resolvedAt)
            .map(([hash, e]) => ({ hash, ...toQuestion(hash), correct: e.correct, reports: e.reports || 0, hidden: !!e.hidden, resolved: !!e.resolvedAt && !(e.reports > 0), resolvedAt: e.resolvedAt || null, tests: e.tests || [], at: e.at }))
            .sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.reports - a.reports);
    }
    // Savolni tahrirlash: matn, variantlar, to'g'ri javob (indeks; null — javobsiz). Hash o'zgarmaydi (testlar unga bog'langan)
    function edit(hash, { q, options, correctIndex } = {}) {
        const e = Q[hash];
        if (!e) return null;
        if (typeof q === 'string' && q.trim()) { e.q = q.trim(); indexOne(hash, e); triCache.delete(hash); }
        if (Array.isArray(options)) {
            const opts = options.map((o) => String(o).trim()).filter(Boolean);
            if (opts.length >= 2) { e.options = opts; triCache.delete(hash); }
        }
        if (correctIndex === null) { e.correct = null; e.source = null; }
        else if (Number.isInteger(correctIndex) && e.options[correctIndex] !== undefined) { e.correct = normText(e.options[correctIndex]); e.source = 'verified'; }
        else if (e.correct && !e.options.some((o) => normText(o) === e.correct)) { e.correct = null; e.source = null; }
        dirtyQ = true; schedule();
        return toQuestion(hash);
    }
    // Shikoyatni yopish: shikoyatlar tozalanadi; hidden — savolni yashirish/qaytarish
    function resolveReport(hash, { hidden } = {}) {
        const e = Q[hash];
        if (!e) return false;
        e.reporters = []; e.reports = 0; e.resolvedAt = Date.now();
        if (hidden === true) e.hidden = true;
        if (hidden === false) { e.hidden = false; e.restored = true; }
        dirtyQ = true; schedule();
        return true;
    }
    function setHidden(hash, hidden) { const e = Q[hash]; if (!e) return false; e.hidden = !!hidden; if (!hidden) e.restored = true; dirtyQ = true; schedule(); return true; }
    // Test mexanizmi uchun: { q, options, a (to'g'ri variant matni) } — javobsiz bo'lsa a: null
    function toQuestion(hash) {
        const e = Q[hash];
        if (!e) return null;
        const a = e.correct ? e.options.find((o) => normText(o) === e.correct) ?? null : null;
        return { q: e.q, options: e.options, a, source: e.source, conf: e.conf, hidden: !!e.hidden, _id: hash };
    }

    // ─── AI ajratish keshi (bo'lak matni bo'yicha) ──────────────
    const chunkKey = (text) => crypto.createHash('sha256').update(normText(text)).digest('hex');
    const aiCache = {
        get: (text) => C[chunkKey(text)]?.questions || null,
        set: (text, questions) => { C[chunkKey(text)] = { questions, at: Date.now() }; dirtyC = true; schedule(); },
    };

    const stats = () => ({ questions: Object.keys(Q).length, withAnswer: Object.values(Q).filter((e) => e.correct).length, aiChunks: Object.keys(C).length });

    return { lookup, analyze, addQuestions, setAiAnswer, verify, report, unhide, get, toQuestion, reported, edit, resolveReport, setHidden, aiCache, stats, flush, hashOf, normText, similarity, trigrams };
}

module.exports = { createBank, normText, hashOf, trigrams, similarity };
