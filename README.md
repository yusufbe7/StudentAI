# StudentAI

Talabalar uchun Telegram test boti + web ilova + admin panel.

## Tuzilma

| Joy | Nima |
|---|---|
| `index.js` | Telegram bot (Telegraf), Express API, Socket.io chat |
| `lib/questionParser.js` | Test fayllarini o'qish (AI'siz): `.doc .docx .pdf .xlsx .xls .csv .txt` |
| `lib/ai.js` | Claude (Anthropic API): tartibsiz fayl, javobsiz savollar, "💡 Tushuntirish" |
| `lib/uploadFeature.js` | 📤 Test yuklash, 📚 Mening testlarim, yodlash, xatolar, Excel |
| `lib/userTests.js` | Foydalanuvchi testlarini saqlash (`<DATA_DIR>/user_tests/`) |
| `public/` | Web ilova (Telegram WebApp) |
| `admin/` | Admin panel (React + Vite), hozircha prototip |
| `mobile/` | Expo mobil ilova |

## Ro'yxatdan o'tish (/start)

`REG_NAME → REG_PHONE → REG_UNIVERSITY → MAIN_MENU` (`lib/onboarding.js`)

1. Ism: 2–50 belgi, faqat harflar (o'zbekcha ismlar uchun `'` va `-` ham), emoji va raqamsiz.
2. Telefon: faqat **📱 Raqamni ulashish** tugmasi (`request_contact`). `contact.user_id == from.id` tekshiriladi, qo'lda yozilgan raqam qabul qilinmaydi.
3. Universitet: qidiruv bo'yicha eng mos 5 ta + **➕ Ro'yxatda yo'q — "…" deb saqlash** (`university_raw`, pending). Admin botda yoki panelda (**Universitetlar**) yangi OTM qiladi yoki mavjudiga birlashtiradi.

Asosiy menyu: 📤 Test yuklash · 🧠 Yodlash · 📚 Mening testlarim · 📊 Statistika · 👤 Profil · ⭐ Premium.
Til (o'zbek lotin/kirill, rus) Profil → 🌐 Til orqali.

## Test yuklash (`lib/uploadFeature.js`)

`UPLOAD_WAIT_FILE → UPLOAD_PROCESSING → UPLOAD_CONFIRM → UPLOAD_NAME → UPLOAD_PRIVACY → UPLOAD_DONE`

- .docx/.doc/.pdf/.txt/.xlsx/.csv yoki rasm, 20 MB gacha (Telegram Bot API cheklovi), faylda ≤1000 savol.
- Fayl hashi: aynan shu fayl oldin yuklangan bo'lsa tahlil o'tkazib yuboriladi.
- Avval parser (HEMIS `++++`/`====`/`#`, `+`, `*`, `A) B) C)`), topilmasa yoki shubhali bo'lsa AI (Haiku). Rasm va skaner PDF — AI.
- Har savol bankda: `hash = sha256(normallashgan savol + saralangan variantlar)` (`lib/questionBank.js`), deyarli bir xillari trigram o'xshashligi ≥0.9 bilan topiladi. Bankdagi javoblar qayta ishlatiladi, faqat yangilari AI'ga boradi.
- ≥80% moslik (kamida 10 savol) → mavjud testga ulanish; 30–80% → yangi test, umumiy javoblar bankdan.
- Javobsiz savollar AI navbatida (Sonnet, 40 talik), foydalanuvchi kutmaydi; budjet tugasa navbat kutadi.

## Premium va to'lovlar (`lib/payments.js`, `lib/userbot.js`)

| | Bepul | Premium |
|---|---|---|
| Test yuklash | 1 marta (kutubxonadagi testga ulanish ham) | Cheksiz |
| Ko'rinadigan savollar | Har testdan tasodifiy 100 ta | Hammasi |

Narxlar, karta, bepul limitlar — admin panel → **Premium va to'lovlar → Sozlamalar** (kodda yo'q).

- Noyob summa: narx + suffix (pending va oxirgi 24 soatdagilar band). Bitta foydalanuvchida bitta faol to'lov.
- Userbot (GramJS, shu jarayonda) karta botidan kelgan xabardagi summa bo'yicha to'lovni avtomatik tasdiqlaydi.
  Sozlash: Render Environment'ga `USERBOT_API_ID`, `USERBOT_API_HASH` (my.telegram.org) qo'ying → botga `/userbot`
  (yoki admin panel → Premium → Sozlamalar → "QR orqali ulash") → telefonda Sozlamalar → Qurilmalar → Qurilmani ulash → QR'ni skanerlang.
  Sessiya `DATA_DIR/userbot/session.json` da saqlanadi (Postgres zaxirasiga ham tushadi). Noyob summa: narx + 11…99 so'm.
  Xabardagi karta oxiri (`***4625`) sozlamadagi karta bilan mos bo'lmasa, to'lov hisoblanmaydi.
- Userbot o'chiq bo'lsa yoki tasdiq kelmasa: **✅ To'ladim** → 2–3 daqiqadan keyin chek skrinshoti so'raladi → admin tasdiqlaydi.
- Bank xabari (`lib/cardNotices.js`): ➕ qatori yoki kirim so'zi (popolnenie, perevod na kartu…) → summa; 💵 qoldiq hech qachon olinmaydi; chiqim (➖, oplata…) e'tiborsiz.
- Har bir xabar `payment_notices.json` jurnaliga yoziladi (kalit yagona — ikki marta hisoblanmaydi). Natijalar: matched, late, matched_manual, ambiguous, unmatched, fractional, other_card, not_income.
- Bir xil summali 2+ to'lov → hech biri tasdiqlanmaydi (ambiguous). Kasrli summa hech qachon mos kelmaydi.
- Kech to'lov: summa (ttl + `lateMin`, standart 120 daqiqa) davomida band turadi, shu oynada kelgan pul avtomatik tasdiqlanadi.
- Avto-tasdiq panelda o'chirilsa — adminga "Tasdiqlash" tugmasi bilan boradi. Mos kelmaganlar haqida admin faqat kimdir to'lov kutayotganda xabar oladi.
- Zaxira: userbot ishlamasa, CardXabar xabarini botga forward qiling — xuddi shu tekshiruvdan o'tadi.
- Fon vazifasi (5 daqiqa): muddati o'tganlar `expired`, premium tugashiga 1 kun qolganda eslatma.
- Admin: `/premium USER_ID KUNLAR`, `/ulash UNMATCHED_ID USER_ID week|month`.

## 🏆 Reyting WebApp (`webapp/` → `public/leaderboard/`, `lib/leaderboard.js`)

- React + Vite + TypeScript + Tailwind. Botda 📊 Statistika → **🏆 Reytingni ochish** (server manzili https bo'lishi kerak: `PUBLIC_URL` yoki `RENDER_EXTERNAL_URL`).
- Kunlik / haftalik / oylik (Asia/Tashkent), 🎓 Universitetim / 🌍 Hammasi, shohsupa, 30 talik cheksiz scroll, qidiruv, profil oynasi, "Mening o'rnim" paneli.
- Ball: to'g'ri javob +10, bitta savol uchun kuniga bir marta, kuniga ko'pi bilan 2000. Faqat serverda tekshirilgan javoblar (test va imtihon simulyatsiyasi); kartochkadagi "Bildim" hisoblanmaydi.
- API: `GET /api/leaderboard`, `/api/leaderboard/me`, `/api/leaderboard/user/:id` — `Authorization: tma <initData>`, imzo bot tokeni bilan tekshiriladi, `auth_date` ≤ 24 soat, foydalanuvchi ID faqat initData'dan. Natijalar 60 soniya keshlanadi.
- Profil → 🙈 Reytingda ko'rinmaslik: ro'yxatda "Anonim talaba".
- O'zgartirgandan keyin: `cd webapp && npm install && npm run build` (natija `public/leaderboard/` ga yoziladi va git'ga qo'shiladi).

Ma'lumotlar tuzilmasi: `docs/schema.sql` (hozir JSON fayllarda, Neon'ga zaxiralanadi).

## Xavfsizlik

- `/api/admin/*`, `/api/reject`, `/api/tournament/add-*`, `/api/notify-non-vip`: admin panel sessiyasi (`Authorization: Bearer`) kerak.
  Web ilovada admin kirishi — admin panel login/paroli (botda `/parol login YangiParol`).
- Web akkauntlar: parollar scrypt bilan xeshlanadi, kirishda `X-Web-Token` beriladi; o'z akkauntini o'zgartirish, ball yozish uchun shart.
- `/api/tg-auth` Telegram WebApp `initData` imzosini tekshiradi.
- JSON fayllar atomar yoziladi; buzilgan fayl `<fayl>.corrupt-<vaqt>` ga nusxalanadi.

## Muhit o'zgaruvchilari

| O'zgaruvchi | Standart | Izoh |
|---|---|---|
| `BOT_TOKEN`, `ADMIN_ID` | — | majburiy |
| `ANTHROPIC_API_KEY` | — | bo'lmasa AI funksiyalari o'chiq, qolgani ishlaydi |
| `AI_MODEL_EXTRACT` | `claude-haiku-5-5` | tartibsiz fayldan savol ajratish |
| `AI_MODEL_SOLVE` | `claude-sonnet-5-5` | javobsiz savollarga javob topish |
| `AI_MODEL_EXPLAIN` | `claude-haiku-5-5` | "💡 Tushuntirish" |
| `AI_MONTHLY_BUDGET_USD` | `20` | oylik AI budjet (cheksiz rejim yo'q; panelda o'zgaradi) |
| `FREE_AI_EXTRACT_CHARS` | `30000` | bepul AI o'qishda matn chegarasi (~150 savol) |
| `FREE_EXPLAIN_DAILY` / `VIP_EXPLAIN_DAILY` | `3` / `100` | kunlik tushuntirishlar |
| `MAX_UPLOAD_MB` | `20` | fayl hajmi chegarasi (20 dan oshmaydi — Telegram cheklovi) |
| `USERBOT_API_ID`, `USERBOT_API_HASH` | — | to'lovni avtomatik tasdiqlash; ulash — botda `/userbot` (QR) |
| `USERBOT_SESSION` | — | ixtiyoriy: tayyor sessiya satri (bo'lmasa `/userbot` orqali olingani ishlatiladi) |
| `CARD_NOTIFY_BOTS` (yoki `CARDXABAR_BOT`) | `CardXabarBot` | bank xabarlari keladigan botlar, vergul bilan |
| `CARD_LAST4` | karta raqamidan | faqat shu karta xabarlari hisobga olinadi |
| `CARD_NOTIFY_REGEX` | — | boshqa bank formati: `(?<amount>...)` nomli guruhli regex |

Skaner fayllarda ajratish sifati past bo'lsa: `AI_MODEL_EXTRACT=claude-sonnet-5-5`. Modellarni admin paneldan ham o'zgartirish mumkin.
Har bir AI so'rovi va uning taxminiy narxi `<DATA_DIR>/ai_usage.json` ga yoziladi.
