'use strict';
// ============================================================
// 💳 BANK XABARINI O'QISH (CardXabar va shunga o'xshash botlar)
//
//   🟢 Popolnenie scheta          ← kirim so'zi
//   ➕ 381 216.00 UZS             ← TO'LOV SUMMASI (shu olinadi)
//   💳 ***4625                    ← karta oxirgi 4 raqami
//   📍 TOSHKENT SH., ORIENT FINANS KHAT BANKI, UZ
//   🕓 27.07.26 14:34
//   💵 381 810.84 UZS             ← kartadagi QOLDIQ — hech qachon to'lov deb olinmaydi
//
// Kirim: "➕"/"+" summa qatori bor, yoki kirim so'zi bor va chiqim belgisi yo'q.
// Summa: avval ➕ qatori; bo'lmasa (faqat kirim so'zi bo'lsa) qoldiq bo'lmagan birinchi "… UZS/so'm/сум".
// Boshqa format: CARD_NOTIFY_REGEX env — (?<amount>...) nomli guruhli regex.
// Natija summasi tiyinda emas, so'mda; kasr qismi nol bo'lmasa fractional=true (butun so'mli to'lovga mos kelmaydi).
// ============================================================

const INCOME_WORDS = ['popolnenie', 'пополнение', 'zachislenie', 'зачисление', 'kirim', "o'tkazma keldi", 'perevod na kartu', 'перевод на карту', 'postuplenie', 'поступление'];
const OUTCOME_WORDS = ['spisanie', 'списание', 'oplata', 'оплата', 'pokupka', 'покупка', 'snyatie', 'снятие', 'chiqim', 'perevod s karty', 'перевод с карты'];
const BALANCE_LINE = /💵|ostatok|остаток|balans|баланс|qoldiq|dostupno|доступно/i;
const CUR = String.raw`(?:UZS|so['ʻ’]?m|сум|sum)`;
const NUM = String.raw`(\d{1,3}(?:[\s.,  ]\d{3})+|\d+)(?:[.,](\d{1,2}))?`;
const PLUS_RE = new RegExp(String.raw`(?:➕️?|\+)\s*` + NUM + String.raw`\s*` + CUR, 'i');
const ANY_RE = new RegExp(NUM + String.raw`\s*` + CUR, 'i');
const LAST4_RE = /\*{2,}\s*(\d{4})|(?:karta|карта|card)\D{0,6}(\d{4})\b/i;

function toAmount(intPart, frac) {
    const amount = parseInt(String(intPart).replace(/\D/g, ''), 10);
    const fractional = !!frac && parseInt(frac, 10) > 0;
    return { amount: Number.isFinite(amount) ? amount : null, fractional };
}

function parseNotice(text) {
    const t = String(text || '');
    const low = t.toLowerCase();
    const last4m = t.match(LAST4_RE);
    const last4 = last4m ? (last4m[1] || last4m[2]) : null;
    // Maxsus format (env)
    if (process.env.CARD_NOTIFY_REGEX) {
        try {
            const m = t.match(new RegExp(process.env.CARD_NOTIFY_REGEX, 'i'));
            if (m?.groups?.amount) {
                const [ip, fp] = m.groups.amount.split(/[.,](?=\d{1,2}$)/);
                return { income: true, last4, ...toAmount(ip, fp) };
            }
        } catch { /* noto'g'ri regex — oddiy usulga o'tamiz */ }
    }
    // 1) ➕ qatori — eng ishonchli kirim belgisi
    for (const line of t.split('\n')) {
        if (BALANCE_LINE.test(line)) continue;
        const m = line.match(PLUS_RE);
        if (m) return { income: true, last4, ...toAmount(m[1], m[2]) };
    }
    // 2) Kirim so'zi bor, chiqim belgisi yo'q → qoldiq bo'lmagan birinchi summa
    const isOut = t.includes('➖') || OUTCOME_WORDS.some((w) => low.includes(w));
    const isIn = INCOME_WORDS.some((w) => low.includes(w));
    if (isIn && !isOut) {
        for (const line of t.split('\n')) {
            if (BALANCE_LINE.test(line)) continue;
            const m = line.match(ANY_RE);
            if (m) return { income: true, last4, ...toAmount(m[1], m[2]) };
        }
        return { income: true, amount: null, fractional: false, last4 };
    }
    return { income: false, amount: null, fractional: false, last4 };
}

module.exports = { parseNotice };
