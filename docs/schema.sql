-- ============================================================
-- StudentAI — ma'lumotlar tuzilmasi (PostgreSQL)
--
-- Hozir bot bu jadvallarni JSON fayllarda saqlaydi (DATA_DIR) va lib/pgSync.js
-- ularni Neon'dagi bitta jadvalga zaxiralaydi. Quyidagi sxema — Postgres'ga
-- to'liq ko'chirishda ishlatiladigan reja; har jadval qaysi faylga mos kelishi izohda.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- deyarli bir xil savollar (similarity ≥ 0.9)

-- ranking_db.json → users
CREATE TABLE users (
    id              BIGSERIAL PRIMARY KEY,
    telegram_id     BIGINT UNIQUE NOT NULL,
    name            TEXT,
    phone           TEXT,                       -- faqat request_contact orqali (contact.user_id = from.id)
    university_id   TEXT NULL,
    university_raw  TEXT,                       -- "Ro'yxatda yo'q" — admin tasdiqlaguncha pending
    uploads_used    INT DEFAULT 0,
    premium_until   TIMESTAMPTZ NULL,           -- premium: premium_until > now() (alohida is_premium yo'q)
    state           TEXT,                       -- REG_NAME | REG_PHONE | REG_UNIVERSITY | MAIN_MENU
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- lib/universities.js + bot_config.json → customUniversities
CREATE TABLE universities (id TEXT PRIMARY KEY, name TEXT NOT NULL, region TEXT, aliases TEXT);

-- bank/questions.json → questions (hash = sha256(normallashgan savol + saralangan variantlar))
CREATE TABLE questions (
    id              BIGSERIAL PRIMARY KEY,
    hash            TEXT UNIQUE NOT NULL,
    text            TEXT NOT NULL,
    options         JSONB NOT NULL,
    correct_option  TEXT NULL,                  -- to'g'ri variantning normallashgan matni (tartibdan mustaqil)
    answer_source   TEXT,                       -- 'file' | 'ai' | 'verified'
    ai_confidence   TEXT,
    report_count    INT DEFAULT 0,
    hidden          BOOLEAN DEFAULT false        -- 3 xil foydalanuvchi shikoyati → yashiriladi
);
CREATE INDEX questions_text_trgm ON questions USING gin (text gin_trgm_ops);

-- library/tests.json → tests, test_questions
CREATE TABLE tests (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    uploaded_by BIGINT NULL,
    is_private  BOOLEAN DEFAULT false,
    builtin     BOOLEAN DEFAULT false,
    version     INT DEFAULT 1,
    created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE test_questions (test_id TEXT REFERENCES tests(id), question_id BIGINT REFERENCES questions(id), position INT, PRIMARY KEY (test_id, question_id));

-- library/files.json → files (aynan shu fayl oldin yuklangan bo'lsa tahlil o'tkazib yuboriladi)
CREATE TABLE files (file_hash TEXT PRIMARY KEY, test_id TEXT REFERENCES tests(id), created_at TIMESTAMPTZ DEFAULT now());

-- library/user_tests.json → user_tests
CREATE TABLE user_tests (
    id                 BIGSERIAL PRIMARY KEY,
    user_id            BIGINT REFERENCES users(id),
    test_id            TEXT REFERENCES tests(id),
    custom_name        TEXT,
    is_private         BOOLEAN DEFAULT false,
    free_question_ids  TEXT[],                  -- bepul tarifda ko'rinadigan 100 ta savol (hashlar)
    CONSTRAINT uniq_user_test UNIQUE (user_id, test_id)
);

-- study/<userId>.json → user_progress (Leitner)
CREATE TABLE user_progress (
    user_id         BIGINT REFERENCES users(id),
    question_id     BIGINT REFERENCES questions(id),
    box             INT,
    next_review_at  TIMESTAMPTZ,
    correct_count   INT DEFAULT 0,
    wrong_count     INT DEFAULT 0,
    PRIMARY KEY (user_id, question_id)
);

-- premium_payments.json → payments
CREATE TABLE payments (
    id                  TEXT PRIMARY KEY,
    user_id             BIGINT REFERENCES users(id),
    plan                TEXT,                   -- 'week' | 'month'
    base_amount         INT,
    unique_amount       INT,
    status              TEXT,                   -- 'pending' | 'paid' | 'expired' | 'manual_review' | 'rejected' | 'cancelled'
    created_at          TIMESTAMPTZ DEFAULT now(),
    expires_at          TIMESTAMPTZ,
    paid_at             TIMESTAMPTZ,
    tg_message_id       TEXT UNIQUE NULL,       -- bitta bank xabari ikki marta hisoblanmasin
    raw_message         TEXT,
    screenshot_file_id  TEXT,
    pending_test_id     TEXT NULL               -- to'lovdan keyin avtomatik kabinetga qo'shiladigan test
);
-- Bir vaqtda ikki foydalanuvchiga bir xil summa tushmasin
CREATE UNIQUE INDEX uniq_pending_amount ON payments (unique_amount) WHERE status = 'pending';

-- unmatched_payments.json
CREATE TABLE unmatched_payments (id TEXT PRIMARY KEY, amount INT, tg_message_id TEXT UNIQUE, raw_message TEXT, created_at TIMESTAMPTZ DEFAULT now(), resolved BOOLEAN DEFAULT false);

-- settings.json → premium: card_number, card_owner, price_week, price_month, free_questions,
--                          free_uploads, suffix_min, suffix_max, ttl_min, max_questions_per_file, daily_upload_cap
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);

-- points/ → points_log (reyting). Ball faqat serverda, javob tekshirilganda yoziladi:
-- to'g'ri javob +10, bitta savol uchun kuniga bir marta, kunlik maksimal 2000.
CREATE TABLE points_log (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT REFERENCES users(id),
    points       INT NOT NULL,
    reason       TEXT,
    question_id  BIGINT NULL,
    created_at   TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX points_log_created ON points_log (created_at);
CREATE INDEX points_log_user_created ON points_log (user_id, created_at);
-- users.hide_from_leaderboard BOOLEAN DEFAULT false  — reytingda "Anonim talaba"
