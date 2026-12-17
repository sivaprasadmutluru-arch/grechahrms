DO $$
BEGIN
    CREATE TABLE IF NOT EXISTS mood_settings (
        company_id BIGINT PRIMARY KEY,
        mood_meter_enabled BOOLEAN NOT NULL DEFAULT TRUE,
        mood_frequency VARCHAR(24) NOT NULL DEFAULT 'DAILY',
        enps_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        enps_frequency VARCHAR(24) NOT NULL DEFAULT 'QUARTERLY',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = CURRENT_SCHEMA() AND table_name = 'mood_check_ins'
    ) THEN
        ALTER TABLE mood_check_ins ADD COLUMN IF NOT EXISTS anon_code VARCHAR(64);
        ALTER TABLE mood_check_ins ADD COLUMN IF NOT EXISTS period_key VARCHAR(24);
        ALTER TABLE mood_check_ins ADD COLUMN IF NOT EXISTS theme VARCHAR(32);
        CREATE INDEX IF NOT EXISTS idx_mood_check_ins_company_period
            ON mood_check_ins (company_id, period_key);
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = CURRENT_SCHEMA() AND table_name = 'mood_daily_receipts'
    ) THEN
        ALTER TABLE mood_daily_receipts ADD COLUMN IF NOT EXISTS period_key VARCHAR(24);
    END IF;

    CREATE TABLE IF NOT EXISTS enps_responses (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL,
        department_id BIGINT,
        department_name VARCHAR(120),
        period_key VARCHAR(24) NOT NULL,
        score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 10),
        anon_code VARCHAR(64) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS enps_period_receipts (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL,
        employee_id BIGINT NOT NULL,
        period_key VARCHAR(24) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_enps_period_receipt UNIQUE (company_id, employee_id, period_key)
    );
END $$;
