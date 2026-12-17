CREATE TABLE IF NOT EXISTS mood_check_ins (
    id              BIGSERIAL PRIMARY KEY,
    company_id      BIGINT NOT NULL,
    department_id   BIGINT,
    department_name VARCHAR(120),
    check_in_date   DATE NOT NULL,
    week_start      DATE NOT NULL,
    mood_score      SMALLINT NOT NULL CHECK (mood_score BETWEEN 1 AND 4),
    comment         VARCHAR(280),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mood_check_ins_company_week
    ON mood_check_ins (company_id, week_start);

CREATE INDEX IF NOT EXISTS idx_mood_check_ins_dept_week
    ON mood_check_ins (company_id, department_id, week_start);

CREATE TABLE IF NOT EXISTS mood_daily_receipts (
    id              BIGSERIAL PRIMARY KEY,
    company_id      BIGINT NOT NULL,
    employee_id     BIGINT NOT NULL,
    check_in_date   DATE NOT NULL,
    action          VARCHAR(16) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_mood_daily_receipt UNIQUE (company_id, employee_id, check_in_date)
);
