'use strict';
// ============================================================
// 🏆 REYTING (WebApp: /leaderboard/)
//  Ball qoidasi: to'g'ri javob +10; bitta savol uchun kuniga faqat birinchi to'g'ri javob;
//  kunlik maksimal 2000 ball. Ball faqat shu yerda, javob serverda tekshirilganda yoziladi
//  (test va imtihon simulyatsiyasi; kartochkadagi "Bildim" — o'z-o'zini baholash, hisoblanmaydi).
//  Davrlar Asia/Tashkent bo'yicha: kunlik — bugun 00:00, haftalik — dushanba, oylik — 1-kun.
//
//  Ma'lumot (<DATA_DIR>/points/):
//    log-YYYY-MM.ndjson  — points_log (user_id, points, reason, question_id, created_at)
//    day-YYYY-MM-DD.json — kunlik yig'indi { uid: { p, q: [savol hashlari] } } (tez hisoblash uchun)
//    totals.json         — umumiy ball { uid: total }
//  Postgres'da: docs/schema.sql → points_log (indekslar: created_at, (user_id, created_at)).
//
//  API (Authorization: tma <initData> — HMAC-SHA256 bot tokeni bilan, auth_date ≤ 24 soat):
//    GET /api/leaderboard?period=daily|weekly|monthly&scope=university|all&offset=0&limit=30&q=
//    GET /api/leaderboard/me?period=&scope=
//    GET /api/leaderboard/user/:id
//    POST /api/leaderboard/privacy { hidden: true|false }
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');

const POINTS_PER_CORRECT = 10;
const DAILY_MAX = 2000;
const CACHE_MS = 60 * 1000;
const TZ_OFFSET = 5 * 3600 * 1000; // Asia/Tashkent (UTC+5, yozgi vaqt yo'q)

const tkDate = (ts = Date.now()) => new Date(ts + TZ_OFFSET).toISOString().slice(0, 10);
function periodDays(period, now = Date.now()) {
    const d = new Date(now + TZ_OFFSET); // UTC getter'lar Toshkent vaqtini beradi
    const days = [];
    let count = 1;
    if (period === 'weekly') count = ((d.getUTCDay() + 6) % 7) + 1; // dushanbadan
    if (period === 'monthly') count = d.getUTCDate();
    for (let i = 0; i < count; i++) days.push(tkDate(now - i * 86400000));
    return days;
}

// Telegram WebApp initData tekshiruvi (rasmiy algoritm)
function verifyInitData(initData, botToken, maxAgeSec = 24 * 3600) {
    try {
        const params = new URLSearchParams(String(initData || ''));
        const hash = params.get('hash');
        if (!hash) return null;
        params.delete('hash');
        const dataCheck = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
        const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
        const calc = crypto.createHmac('sha256', secret).update(dataCheck).digest('hex');
        if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
        const authDate = parseInt(params.get('auth_date') || '0', 10);
        if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
        const user = JSON.parse(params.get('user') || 'null');
        return user?.id ? user : null;
    } catch { return null; }
}

function shortUniv(u) {
    if (!u) return '';
    const m = String(u.name || '').match(/\(([^)]{2,10})\)/);
    if (m) return m[1];
    const first = String(u.alias || '').split(' ')[0];
    if (first && first.length <= 5) return first.toUpperCase();
    const w = String(u.name || '').split(/\s+/)[0];
    if (w && w.length <= 12) return w;
    return String(u.name || '').split(/\s+/).filter((w) => /^\p{Lu}/u.test(w)).map((w) => w[0]).join('').slice(0, 6) || String(u.name || '').slice(0, 6);
}

function createLeaderboard({ DATA_DIR, BOT_TOKEN, getDb, saveDb, readJSON, writeJSON, onboarding, getStudy, isPremium }) {
    const dir = path.join(DATA_DIR, 'points');
    fs.mkdirSync(dir, { recursive: true });
    const dayPath = (d) => path.join(dir, `day-${d}.json`);
    const totalsPath = path.join(dir, 'totals.json');

    // ─── Ball yozish ───────────────────────────────────────────
    function award(uid, questionId, reason = 'correct_answer') {
        uid = String(uid);
        const qid = String(questionId || '').slice(0, 24);
        const day = tkDate();
        const data = readJSON(dayPath(day), {});
        const e = (data[uid] ||= { p: 0, q: [] });
        if (qid && e.q.includes(qid)) return 0;          // shu savol bugun allaqachon hisoblangan
        if (e.p >= DAILY_MAX) return 0;                  // kunlik maksimal
        const pts = Math.min(POINTS_PER_CORRECT, DAILY_MAX - e.p);
        e.p += pts;
        if (qid) e.q.push(qid);
        writeJSON(dayPath(day), data);
        const totals = readJSON(totalsPath, {});
        totals[uid] = (totals[uid] || 0) + pts;
        writeJSON(totalsPath, totals);
        const line = JSON.stringify({ user_id: Number(uid), points: pts, reason, question_id: qid || null, created_at: new Date().toISOString() });
        fs.appendFile(path.join(dir, `log-${day.slice(0, 7)}.ndjson`), `${line}\n`, () => {});
        cache.clear();
        return pts;
    }

    // ─── Hisoblash (60 soniya kesh) ────────────────────────────
    const cache = new Map();
    function totalsFor(period) {
        const key = `t:${period}`;
        const hit = cache.get(key);
        if (hit && hit.at > Date.now() - CACHE_MS) return hit.value;
        const sum = {};
        for (const d of periodDays(period)) for (const [uid, e] of Object.entries(readJSON(dayPath(d), {}))) sum[uid] = (sum[uid] || 0) + (e.p || 0);
        cache.set(key, { at: Date.now(), value: sum });
        return sum;
    }
    // Universitet nomi talaba yozganicha saqlanadi: kichik harf, tinish belgilarisiz solishtiriladi
    const normU = (s) => String(s || '').toLowerCase().replace(/[ʻʼ‘’'`".,()-]/g, '').replace(/\s+/g, ' ').trim();
    const univKey = (u) => { const n = normU(u?.univ || u?.universityRaw); return n ? `u:${n}` : (u?.univId || null); };
    function ranking(period, scope, viewer) {
        const key = `r:${period}:${scope}:${scope === 'university' ? univKey(viewer) : ''}`;
        const hit = cache.get(key);
        if (hit && hit.at > Date.now() - CACHE_MS) return hit.value;
        const db = getDb();
        const sum = totalsFor(period);
        const vk = univKey(viewer);
        let rows = Object.entries(db.users || {})
            .filter(([uid, u]) => /^\d+$/.test(uid) && (u?.isRegistered || (sum[uid] || 0) > 0))
            .map(([uid]) => [uid, sum[uid] || 0]);
        if (scope === 'university') rows = rows.filter(([uid]) => vk && univKey(db.users[uid]) === vk);
        const nm = (uid) => String(db.users[uid]?.name || '');
        rows.sort((a, b) => b[1] - a[1] || nm(a[0]).localeCompare(nm(b[0])) || Number(a[0]) - Number(b[0]));
        // Teng ballar — bir xil o'rin (1, 2, 2, 4)
        const out = [];
        rows.forEach(([uid, p], i) => out.push({ uid, points: p, rank: i > 0 && p === rows[i - 1][1] ? out[i - 1].rank : i + 1 }));
        cache.set(key, { at: Date.now(), value: out });
        return out;
    }

    function badgesOf(uid) {
        const s = getStudy()?.publicStats(uid) || {};
        const b = [];
        if ((s.streak || 0) >= 7) b.push({ key: 'streak', label: `${s.streak} kun ketma-ket` });
        if ((s.learned || 0) >= 100) b.push({ key: 'scholar', label: `${s.learned} ta savol yodlagan` });
        if (isPremium(uid)) b.push({ key: 'premium', label: 'Premium' });
        return b;
    }
    function publicRow(r, viewerId) {
        const u = getDb().users[r.uid] || {};
        const me = String(r.uid) === String(viewerId);
        const hidden = !!u.hideFromLeaderboard && !me;
        const univ = onboarding.univById(u.univId || onboarding.univIdOf(u));
        return {
            rank: r.rank, user_id: hidden ? null : Number(r.uid), is_me: me,
            name: hidden ? 'Anonim talaba' : (u.name || 'Talaba'),
            avatar_url: hidden ? null : `/api/telegram-photo/${r.uid}`,
            university_short: hidden ? '' : (univ ? shortUniv(univ) : (u.universityRaw || '').slice(0, 8)),
            badges: hidden ? [] : badgesOf(r.uid), points: r.points,
        };
    }

    // ─── API ───────────────────────────────────────────────────
    const r = express.Router();
    r.use(express.json());
    r.use((req, res, next) => {
        const auth = String(req.headers.authorization || '');
        const tgUser = auth.startsWith('tma ') ? verifyInitData(auth.slice(4), BOT_TOKEN) : null;
        if (!tgUser) return res.status(401).json({ error: 'invalid_init_data' });
        // Frontend yuborgan user_id'ga ishonilmaydi — faqat tekshirilgan initData'dagi user.id
        req.tgUserId = String(tgUser.id);
        req.viewer = getDb().users[req.tgUserId] || null;
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
    const params = (req) => ({
        period: ['daily', 'weekly', 'monthly'].includes(req.query.period) ? req.query.period : 'daily',
        scope: req.query.scope === 'university' ? 'university' : 'all',
    });

    r.get('/', (req, res) => {
        const { period, scope } = params(req);
        const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 30));
        let list = ranking(period, scope, req.viewer);
        const q = String(req.query.q || '').trim().toLowerCase();
        if (q) {
            const db = getDb();
            list = list.filter((x) => { const u = db.users[x.uid]; return !u?.hideFromLeaderboard && String(u?.name || '').toLowerCase().includes(q); });
        }
        res.json({ items: list.slice(offset, offset + limit).map((x) => publicRow(x, req.tgUserId)), total: list.length, period, scope });
    });

    r.get('/me', (req, res) => {
        const { period, scope } = params(req);
        const list = ranking(period, scope, req.viewer);
        const i = list.findIndex((x) => x.uid === req.tgUserId);
        const u = req.viewer || {};
        const base = { user_id: Number(req.tgUserId), name: u.name || 'Siz', avatar_url: `/api/telegram-photo/${req.tgUserId}`, registered: !!u.isRegistered, hidden: !!u.hideFromLeaderboard };
        if (i < 0) return res.json({ ...base, rank: null, points: 0, points_to_next_rank: list.length ? list[list.length - 1].points + 1 : POINTS_PER_CORRECT });
        const me = list[i];
        const above = list.slice(0, i).reverse().find((x) => x.points > me.points);
        res.json({ ...base, rank: me.rank, points: me.points, points_to_next_rank: above ? above.points - me.points + 1 : 0 });
    });

    r.get('/user/:id', (req, res) => {
        const id = String(req.params.id);
        const u = getDb().users[id];
        if (!u || (u.hideFromLeaderboard && id !== req.tgUserId)) return res.status(404).json({ error: 'not_found' });
        const univ = onboarding.univById(u.univId || onboarding.univIdOf(u));
        const s = getStudy()?.publicStats(id) || {};
        res.json({
            user_id: Number(id), name: u.name || 'Talaba', avatar_url: `/api/telegram-photo/${id}`,
            university: univ?.name || u.universityRaw || '', university_short: univ ? shortUniv(univ) : '',
            total_points: readJSON(totalsPath, {})[id] || 0, learned: s.learned || 0, streak: s.streak || 0, badges: badgesOf(id),
        });
    });

    r.post('/privacy', (req, res) => {
        const db = getDb();
        const u = db.users[req.tgUserId];
        if (!u) return res.status(404).json({ error: 'not_registered' });
        u.hideFromLeaderboard = !!req.body?.hidden;
        saveDb(db);
        cache.clear();
        res.json({ ok: true, hidden: u.hideFromLeaderboard });
    });

    return { router: r, award, ranking, totalsFor, verifyInitData, periodDays, POINTS_PER_CORRECT, DAILY_MAX };
}

module.exports = { createLeaderboard, verifyInitData, periodDays, shortUniv };
