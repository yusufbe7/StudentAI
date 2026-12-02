'use strict';
// ============================================================
// TESTLAR KUTUBXONASI
//  tests       — kutubxonadagi testlar: savollar bank hashlari ro'yxati (savol ko'p testda bo'lishi mumkin)
//  user_tests  — foydalanuvchi kabineti: (user, test) bog'lanishi, o'z nomi, maxfiylik,
//                bepul foydalanuvchi uchun tasodifiy 100 ta savol (free_question_ids)
//  files       — fayl hashi → test (aynan shu fayl oldin yuklangan bo'lsa, tahlil o'tkazib yuboriladi)
//
// Ma'lumot: <DATA_DIR>/library/{tests,user_tests,files}.json — docs/schema.sql dagi jadvallarga mos.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MATCH_RATIO = 0.8;     // ≥ 80% moslik → mavjud test
const PARTIAL_RATIO = 0.3;   // 30–80% → yangi test, umumiy savollar javobi bankdan
const MIN_MATCH_SIZE = 10;   // 10 tadan kam savolli fayl avtomatik birlashtirilmaydi

function sample(arr, n) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, n);
}

function createLibrary({ DATA_DIR, bank, readJSON, writeJSON }) {
    const dir = path.join(DATA_DIR, 'library');
    fs.mkdirSync(dir, { recursive: true });
    const P = { tests: path.join(dir, 'tests.json'), links: path.join(dir, 'user_tests.json'), files: path.join(dir, 'files.json') };
    const getTests = () => readJSON(P.tests, {});
    const saveTests = (t) => writeJSON(P.tests, t);
    const getLinks = () => readJSON(P.links, {});
    const saveLinks = (l) => writeJSON(P.links, l);
    const getFiles = () => readJSON(P.files, {});
    const saveFiles = (f) => writeJSON(P.files, f);

    // ─── Testlar ───────────────────────────────────────────────
    // univKey — yuklagan talabaning universiteti (onboarding.univKeyOf): universitet statistikasi va bonus uchun
    function createTest({ id, ownerId, title, isPrivate = false, questions, builtin = false, univId = null, univKey = null }) {
        const tests = getTests();
        id ||= crypto.randomBytes(5).toString('hex');
        bank.addQuestions(questions, { testId: id });
        const hashes = [...new Set(questions.map((q) => q.bankHash).filter(Boolean))];
        tests[id] = { id, title: String(title || 'Test').slice(0, 80), ownerId: ownerId ? String(ownerId) : null, isPrivate: !!isPrivate, builtin, univId, univKey, hashes, createdAt: Date.now(), updatedAt: Date.now() };
        saveTests(tests);
        return tests[id];
    }
    // Mavjud testga yangi savollar qo'shish (umumiy testga ulanishda). Qo'shilganlar soni qaytadi
    function addToTest(testId, questions) {
        const tests = getTests();
        const t = tests[testId];
        if (!t) return 0;
        bank.addQuestions(questions, { testId });
        const set = new Set(t.hashes);
        let added = 0;
        for (const q of questions) if (q.bankHash && !set.has(q.bankHash)) { set.add(q.bankHash); added++; }
        t.hashes = [...set];
        t.updatedAt = Date.now();
        saveTests(tests);
        return added;
    }
    const getTest = (id) => getTests()[id] || null;
    function updateTest(id, patch) { const tests = getTests(); if (!tests[id]) return null; Object.assign(tests[id], patch, { updatedAt: Date.now() }); saveTests(tests); return tests[id]; }

    // Savollar: yashirilganlarsiz, test mexanizmi formatida
    function questionsOf(testId) {
        const t = getTest(testId);
        if (!t) return [];
        return t.hashes.map((h) => bank.toQuestion(h)).filter((q) => q && !q.hidden);
    }

    // ─── Moslikni topish ───────────────────────────────────────
    // hashes — yuklangan fayldagi savollarning bank hashlari (aniq yoki o'xshash moslik bilan)
    // Natija: { test, ratio, hits } — eng mos umumiy (yoki shu foydalanuvchining o'z) testi
    function findMatch(hashes, { userId } = {}) {
        const uniq = [...new Set(hashes.filter(Boolean))];
        if (uniq.length < MIN_MATCH_SIZE) return null;
        let best = null;
        for (const t of Object.values(getTests())) {
            if (t.isPrivate && t.ownerId !== String(userId)) continue;
            if (t.hiddenTest) continue; // admin kutubxonada yashirgan
            const set = new Set(t.hashes);
            let hits = 0;
            for (const h of uniq) if (set.has(h)) hits++;
            if (!hits) continue;
            const ratio = hits / uniq.length;
            if (!best || ratio > best.ratio || (ratio === best.ratio && t.hashes.length > best.test.hashes.length)) best = { test: t, ratio, hits };
        }
        if (!best) return null;
        best.kind = best.ratio >= MATCH_RATIO ? 'match' : best.ratio >= PARTIAL_RATIO ? 'partial' : 'none';
        return best;
    }

    // ─── Fayl hashi ────────────────────────────────────────────
    const fileHash = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
    const fileInfo = (h) => getFiles()[h] || null;
    function rememberFile(h, info) { const f = getFiles(); f[h] = { ...(f[h] || {}), ...info, at: Date.now() }; saveFiles(f); }

    // ─── Kabinet (user_tests) ──────────────────────────────────
    const linksOf = (uid) => getLinks()[String(uid)] || [];
    const hasTest = (uid, testId) => linksOf(uid).some((l) => l.testId === testId);
    // freeCount: bepul foydalanuvchi uchun ochiq savollar soni. premium bo'lsa ham namuna saqlanadi —
    // premium tugaganda shu 100 talik ko'rinishga qaytadi, progress saqlanadi
    // fullAccess: eski (ko'chirilgan) testlar — bepul tarifda ham to'liq ochiq
    function link(uid, testId, { customName = null, isPrivate = false, freeCount = 100, fullAccess = false } = {}) {
        const links = getLinks();
        const list = (links[String(uid)] ||= []);
        if (list.some((l) => l.testId === testId)) return { already: true };
        const t = getTest(testId);
        if (!t) return { error: 'notfound' };
        list.unshift({ testId, customName, isPrivate: !!isPrivate, freeIds: fullAccess ? null : sample(t.hashes, freeCount), fullAccess: !!fullAccess, addedAt: Date.now() });
        saveLinks(links);
        return { linked: true };
    }
    function unlink(uid, testId) {
        const links = getLinks();
        links[String(uid)] = linksOf(uid).filter((l) => l.testId !== testId);
        saveLinks(links);
    }
    function renameLink(uid, testId, name) {
        const links = getLinks();
        const l = (links[String(uid)] || []).find((x) => x.testId === testId);
        if (l) { l.customName = String(name).slice(0, 80); saveLinks(links); }
    }
    const linkOf = (uid, testId) => linksOf(uid).find((l) => l.testId === testId) || null;
    function usersCount(testId) {
        let n = 0;
        for (const list of Object.values(getLinks())) if (list.some((l) => l.testId === testId)) n++;
        return n;
    }

    // Foydalanuvchiga ko'rinadigan savollar: premium — hammasi; bepul — freeIds (yangi qo'shilganlar yopiq)
    function visibleFor(uid, testId, premium, freeCount = 100) {
        const all = questionsOf(testId);
        const l = linkOf(uid, testId);
        if (premium || l?.fullAccess) return { visible: all, locked: 0, total: all.length };
        let ids = l?.freeIds;
        if (!ids) ids = getTest(testId)?.hashes.slice(0, freeCount) || [];
        const set = new Set(ids.slice(0, freeCount));
        const visible = all.filter((q) => set.has(q._id));
        return { visible, locked: all.length - visible.length, total: all.length };
    }

    // Admin panel va statistika uchun
    function allTests() { return Object.values(getTests()); }
    function deleteTest(id) {
        const tests = getTests(); delete tests[id]; saveTests(tests);
        const links = getLinks();
        for (const k of Object.keys(links)) links[k] = links[k].filter((l) => l.testId !== id);
        saveLinks(links);
    }

    return {
        createTest, addToTest, getTest, updateTest, questionsOf, findMatch, fileHash, fileInfo, rememberFile,
        linksOf, hasTest, link, unlink, renameLink, linkOf, usersCount, visibleFor, allTests, deleteTest,
        MATCH_RATIO, PARTIAL_RATIO, MIN_MATCH_SIZE,
    };
}

module.exports = { createLibrary };
