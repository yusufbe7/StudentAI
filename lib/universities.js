'use strict';
// ============================================================
// O'ZBEKISTON OLIY TA'LIM MUASSASALARI (OTM) RO'YXATI
// Ro'yxatdan o'tishda qidiruv va viloyat bo'yicha tanlash uchun.
// Ro'yxat to'liq emas: talaba "Ro'yxatda yo'q" orqali yangi OTM so'raydi,
// admin tasdiqlasa u bot_config.json → customUniversities ga qo'shiladi.
// `id` o'zgarmasin (foydalanuvchilarda saqlanadi). `name` — ko'rsatiladigan nom.
// `alias` — qidiruvda ishlatiladigan qisqa nomlar (kichik harf).
// ============================================================

const REGIONS = [
    { id: 'tsh', name: 'Toshkent shahri' },
    { id: 'tshv', name: 'Toshkent viloyati' },
    { id: 'sam', name: 'Samarqand' },
    { id: 'bux', name: 'Buxoro' },
    { id: 'and', name: 'Andijon' },
    { id: 'fer', name: "Farg'ona" },
    { id: 'nam', name: 'Namangan' },
    { id: 'qash', name: 'Qashqadaryo' },
    { id: 'sur', name: 'Surxondaryo' },
    { id: 'jiz', name: 'Jizzax' },
    { id: 'sir', name: 'Sirdaryo' },
    { id: 'nav', name: 'Navoiy' },
    { id: 'xor', name: 'Xorazm' },
    { id: 'qq', name: "Qoraqalpog'iston" },
];

// [id, nom, viloyat, aliaslar]
const RAW = [
    // ── Toshkent shahri ──
    ['alfraganus', 'Alfraganus Universiteti', 'tsh', 'alfraganus alfra alfragan'],
    ['perfect', 'Perfect Universiteti', 'tsh', 'perfect'],
    ['tatu', 'Muhammad al-Xorazmiy nomidagi TATU', 'tsh', "tatu toshkent axborot texnologiyalari xorazmiy"],
    ['nuu', "O'zbekiston Milliy universiteti (O'zMU)", 'tsh', "ozmu nuu milliy universitet mirzo ulugbek"],
    ['tdtu', 'Toshkent davlat texnika universiteti (TDTU)', 'tsh', 'tdtu texnika politex beruniy'],
    ['tdiu', 'Toshkent davlat iqtisodiyot universiteti (TDIU)', 'tsh', 'tdiu iqtisodiyot tgeu'],
    ['tdpu', 'Nizomiy nomidagi TDPU', 'tsh', 'tdpu pedagogika nizomiy'],
    ['tdyu', 'Toshkent davlat yuridik universiteti (TDYU)', 'tsh', 'tdyu yuridik tsul'],
    ['tma', 'Toshkent tibbiyot akademiyasi (TTA)', 'tsh', 'tta tma tibbiyot akademiya'],
    ['tpti', 'Toshkent pediatriya tibbiyot instituti', 'tsh', 'pediatriya tpmi tpti'],
    ['tfi', 'Toshkent farmatsevtika instituti', 'tsh', 'farmatsevtika tfi'],
    ['tdsi', 'Toshkent davlat stomatologiya instituti', 'tsh', 'stomatologiya tdsi'],
    ['tkti', 'Toshkent kimyo-texnologiya instituti', 'tsh', 'kimyo texnologiya tkti'],
    ['tayi', 'Toshkent arxitektura-qurilish universiteti', 'tsh', 'arxitektura qurilish taqi tasi'],
    ['tdtrnu', 'Toshkent davlat transport universiteti', 'tsh', 'transport tdtru tashiit'],
    ['tiiame', 'TIQXMMI — Milliy tadqiqot universiteti', 'tsh', 'tiqxmmi tiiame irrigatsiya'],
    ['jidu', "Jahon iqtisodiyoti va diplomatiya universiteti (JIDU)", 'tsh', 'jidu diplomatiya uwed'],
    ['uzdjtu', "O'zbekiston davlat jahon tillari universiteti", 'tsh', "jahon tillari uzdjtu uzswlu"],
    ['tdshu', 'Toshkent davlat sharqshunoslik universiteti', 'tsh', 'sharqshunoslik tdshu'],
    ['uzjoku', "O'zbekiston jurnalistika va ommaviy kommunikatsiyalar universiteti", 'tsh', 'jurnalistika ujoku'],
    ['tdau', 'Toshkent davlat agrar universiteti', 'tsh', 'agrar tdau'],
    ['moliya', 'Toshkent moliya instituti', 'tsh', 'moliya tmi tfi'],
    ['bank', 'Bank-moliya akademiyasi', 'tsh', 'bank moliya akademiya'],
    ['uzdsmi', "O'zbekiston davlat san'at va madaniyat instituti", 'tsh', "sanat madaniyat"],
    ['uzdjtsu', "O'zbekiston davlat jismoniy tarbiya va sport universiteti", 'tsh', 'sport jismoniy tarbiya'],
    ['konservatoriya', "O'zbekiston davlat konservatoriyasi", 'tsh', 'konservatoriya musiqa'],
    ['tiu', 'Toshkent islom universiteti (Xalqaro)', 'tsh', 'islom universiteti xalqaro'],
    ['inha', 'Toshkentdagi Inha universiteti', 'tsh', 'inha iut'],
    ['wiut', 'Toshkentdagi Vestminster xalqaro universiteti', 'tsh', 'westminster vestminster wiut'],
    ['turin', 'Toshkentdagi Turin politexnika universiteti', 'tsh', 'turin politexnika ttpu'],
    ['amity', 'Toshkentdagi Amity universiteti', 'tsh', 'amity'],
    ['webster', 'Toshkentdagi Webster universiteti', 'tsh', 'webster'],
    ['mdis', 'MDIS Toshkent', 'tsh', 'mdis singapur'],
    ['tsue_kimyo', 'Kimyo xalqaro universiteti (Toshkent)', 'tsh', 'kimyo xalqaro kiut'],
    ['millat', 'Millat Umidi universiteti', 'tsh', 'millat umidi'],
    ['ajou', 'Toshkentdagi Ajou universiteti', 'tsh', 'ajou'],
    ['akfa', 'AKFA universiteti', 'tsh', 'akfa'],
    ['newuu', "Yangi O'zbekiston universiteti", 'tsh', "yangi ozbekiston newuu"],
    ['cau', 'Markaziy Osiyo universiteti', 'tsh', 'markaziy osiyo cau'],
    ['tdmu_mgu', 'M.V. Lomonosov nomidagi MDU Toshkent filiali', 'tsh', 'lomonosov mgu mdu'],
    ['plexanov', 'Plexanov nomidagi REU Toshkent filiali', 'tsh', 'plexanov plekhanov reu'],
    ['gubkin', 'Gubkin nomidagi universitet Toshkent filiali', 'tsh', 'gubkin neft gaz'],
    ['tdtu_olmaliq', 'TDTU Olmaliq filiali', 'tshv', 'olmaliq tdtu'],
    ['iiau', 'Iqtisodiyot va pedagogika universiteti', 'tsh', 'iqtisodiyot pedagogika'],
    ['tatu_sam', 'TATU Samarqand filiali', 'sam', 'tatu samarqand'],
    ['tatu_fer', "TATU Farg'ona filiali", 'fer', 'tatu fargona'],
    ['tatu_qarshi', 'TATU Qarshi filiali', 'qash', 'tatu qarshi'],
    ['tatu_nukus', 'TATU Nukus filiali', 'qq', 'tatu nukus'],
    ['tatu_urganch', 'TATU Urganch filiali', 'xor', 'tatu urganch'],
    // ── Toshkent viloyati ──
    ['cspu', 'Chirchiq davlat pedagogika universiteti', 'tshv', 'chirchiq pedagogika cspi'],
    ['tvchdpi', 'Angren universiteti', 'tshv', 'angren'],
    // ── Samarqand ──
    ['samdu', 'Samarqand davlat universiteti (SamDU)', 'sam', 'samdu samarqand davlat'],
    ['samdtu', 'Samarqand davlat tibbiyot universiteti', 'sam', 'samdtu samarqand tibbiyot'],
    ['samiseu', 'Samarqand iqtisodiyot va servis instituti', 'sam', 'samisi iqtisodiyot servis'],
    ['samdaqi', 'Samarqand davlat arxitektura-qurilish universiteti', 'sam', 'samdaqu arxitektura'],
    ['samdcti', 'Samarqand davlat chet tillar instituti', 'sam', 'chet tillar samdchti'],
    ['samvmi', 'Samarqand davlat veterinariya meditsinasi universiteti', 'sam', 'veterinariya'],
    ['silkroad', 'Ipak yo\'li turizm va madaniy meros universiteti', 'sam', "ipak yoli turizm silk road"],
    // ── Buxoro ──
    ['budu', 'Buxoro davlat universiteti (BuxDU)', 'bux', 'buxdu buxoro davlat'],
    ['butmi', 'Buxoro davlat tibbiyot instituti', 'bux', 'buxoro tibbiyot bdti'],
    ['bmti', 'Buxoro muhandislik-texnologiya instituti', 'bux', 'buxoro muhandislik bmti'],
    ['bdpi', 'Buxoro davlat pedagogika instituti', 'bux', 'buxoro pedagogika'],
    ['asia', 'Osiyo xalqaro universiteti', 'bux', 'osiyo xalqaro asia international'],
    // ── Andijon ──
    ['adu', 'Andijon davlat universiteti', 'and', 'andijon davlat adu'],
    ['admi', 'Andijon davlat tibbiyot instituti', 'and', 'andijon tibbiyot admi'],
    ['amti', 'Andijon mashinasozlik instituti', 'and', 'mashinasozlik andijon'],
    ['aqxai', 'Andijon qishloq xo\'jaligi va agrotexnologiyalar instituti', 'and', 'andijon agro'],
    ['adpi', 'Andijon davlat pedagogika instituti', 'and', 'andijon pedagogika'],
    ['adcti', 'Andijon davlat chet tillari instituti', 'and', 'andijon chet tillari'],
    // ── Farg'ona ──
    ['fdu', "Farg'ona davlat universiteti", 'fer', 'fargona davlat fdu'],
    ['fpi', "Farg'ona politexnika instituti", 'fer', 'fargona politexnika fpi'],
    ['fjsti', "Farg'ona jamoat salomatligi tibbiyot instituti", 'fer', 'fargona tibbiyot'],
    ['qdu', "Qo'qon davlat pedagogika instituti", 'fer', 'qoqon pedagogika'],
    ['kokand', "Qo'qon universiteti", 'fer', 'qoqon universiteti kokand university'],
    // ── Namangan ──
    ['namdu', 'Namangan davlat universiteti', 'nam', 'namdu namangan davlat'],
    ['nammqi', 'Namangan muhandislik-qurilish instituti', 'nam', 'namangan muhandislik qurilish'],
    ['nammti', 'Namangan muhandislik-texnologiya instituti', 'nam', 'namangan texnologiya'],
    ['namdpi', 'Namangan davlat pedagogika instituti', 'nam', 'namangan pedagogika'],
    // ── Qashqadaryo ──
    ['qarshidu', 'Qarshi davlat universiteti', 'qash', 'qarshi davlat qardu'],
    ['qmii', 'Qarshi muhandislik-iqtisodiyot instituti', 'qash', 'qarshi muhandislik iqtisodiyot'],
    ['shdpi', 'Shahrisabz davlat pedagogika instituti', 'qash', 'shahrisabz'],
    // ── Surxondaryo ──
    ['termizdu', 'Termiz davlat universiteti', 'sur', 'termiz davlat terdu'],
    ['termizmti', 'Termiz muhandislik-texnologiya instituti', 'sur', 'termiz muhandislik'],
    ['termizpi', 'Termiz davlat pedagogika instituti', 'sur', 'termiz pedagogika'],
    // ── Jizzax ──
    ['jdpu', 'Jizzax davlat pedagogika universiteti', 'jiz', 'jizzax pedagogika jdpu'],
    ['jizpi', 'Jizzax politexnika instituti', 'jiz', 'jizzax politexnika'],
    // ── Sirdaryo ──
    ['gdu', 'Guliston davlat universiteti', 'sir', 'guliston davlat gdu'],
    // ── Navoiy ──
    ['ndkti', "Navoiy davlat konchilik va texnologiyalar universiteti", 'nav', 'navoiy konchilik ndki'],
    ['ndpi', 'Navoiy davlat pedagogika instituti', 'nav', 'navoiy pedagogika'],
    // ── Xorazm ──
    ['urdu', 'Urganch davlat universiteti', 'xor', 'urganch davlat urdu'],
    ['xmi', "Ma'mun universiteti (Xiva)", 'xor', 'mamun xiva'],
    ['urdpi', 'Urganch davlat pedagogika instituti', 'xor', 'urganch pedagogika'],
    // ── Qoraqalpog'iston ──
    ['qqdu', "Qoraqalpoq davlat universiteti", 'qq', 'qoraqalpoq nukus davlat berdaq'],
    ['ntdi', 'Nukus davlat pedagogika instituti', 'qq', 'nukus pedagogika ajiniyoz'],
    ['qqtti', 'Toshkent tibbiyot akademiyasi Nukus filiali', 'qq', 'nukus tibbiyot'],
];

const BASE_UNIVERSITIES = RAW.map(([id, name, region, alias]) => ({ id, name, region, alias: alias || '' }));

// Ko'p uchraydigan yo'nalishlar (qidiruvda taklif qilinadi). Talaba boshqasini yozib qo'shishi mumkin.
const COMMON_DIRECTIONS = [
    'Dasturiy injiniring', 'Kiberxavfsizlik', "Sun'iy intellekt", 'Kompyuter injiniringi',
    'Axborot tizimlari va texnologiyalari', 'Telekommunikatsiya texnologiyalari', "Axborot xavfsizligi",
    'Amaliy matematika', 'Matematika', 'Fizika', 'Kimyo', 'Biologiya', 'Geografiya', 'Tarix', 'Filologiya',
    "O'zbek tili va adabiyoti", 'Ingliz tili', 'Rus tili', 'Xorijiy til va adabiyoti', 'Tarjimashunoslik',
    'Iqtisodiyot', 'Moliya va moliyaviy texnologiyalar', 'Buxgalteriya hisobi va audit', 'Bank ishi',
    'Menejment', 'Marketing', 'Biznes boshqaruvi', 'Turizm', 'Logistika', 'Soliqlar va soliqqa tortish',
    'Yurisprudensiya', 'Xalqaro munosabatlar', 'Jurnalistika', 'Psixologiya', 'Sotsiologiya',
    "Boshlang'ich ta'lim", "Maktabgacha ta'lim", 'Pedagogika', 'Jismoniy madaniyat', 'Musiqa ta\'limi',
    'Davolash ishi', 'Pediatriya ishi', 'Stomatologiya', 'Farmatsiya', 'Tibbiy profilaktika', 'Hamshiralik ishi',
    'Arxitektura', 'Qurilish', 'Energetika', 'Elektr energetikasi', 'Mashinasozlik', 'Transport logistikasi',
    'Avtomobilsozlik', 'Neft va gaz ishi', 'Konchilik ishi', 'Kimyoviy texnologiya', 'Oziq-ovqat texnologiyasi',
    'Agronomiya', 'Veterinariya', 'Ekologiya', 'Dizayn',
];

// Lotin qidiruv uchun normallashtirish: kirill → lotin, apostroflar, kichik harf
const CYR = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y',
    'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f',
    'х': 'x', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
    'ў': 'o', 'қ': 'q', 'ғ': 'g', 'ҳ': 'h',
};
function norm(s) {
    return String(s || '').toLowerCase()
        .replace(/[а-яёўқғҳ]/g, (c) => CYR[c] ?? c)
        .replace(/[`'‘’ʻʼ"]/g, '')
        .replace(/[^a-z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

// Qidiruv: so'rovning har bir so'zi nom yoki aliasda bo'lishi kerak; to'liq mos kelganlar oldinda
function search(list, query, limit = 8) {
    const q = norm(query);
    if (!q) return [];
    const words = q.split(' ');
    const scored = [];
    for (const it of list) {
        const hay = norm(`${it.name} ${it.alias || ''}`);
        const tokens = hay.split(' ');
        if (!words.every((w) => tokens.some((t) => t.startsWith(w)) || hay.includes(w))) continue;
        let score = 0;
        for (const w of words) {
            if (tokens.includes(w)) score += 3;
            else if (tokens.some((t) => t.startsWith(w))) score += 2;
            else score += 1;
        }
        if (norm(it.alias || '').split(' ').includes(q)) score += 5;
        scored.push({ it, score });
    }
    return scored.sort((a, b) => b.score - a.score || a.it.name.localeCompare(b.it.name)).slice(0, limit).map((x) => x.it);
}

module.exports = { REGIONS, BASE_UNIVERSITIES, COMMON_DIRECTIONS, norm, search };
