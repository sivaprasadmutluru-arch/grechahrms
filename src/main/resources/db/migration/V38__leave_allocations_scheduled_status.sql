DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = CURRENT_SCHEMA()
          AND table_name = 'leave_allocations'
    ) THEN
        ALTER TABLE leave_allocations DROP CONSTRAINT IF EXISTS leave_allocations_status_check;
        ALTER TABLE leave_allocations
            ADD CONSTRAINT leave_allocations_status_check
            CHECK (status IN ('ACTIVE', 'SCHEDULED', 'EXPIRED'));
    END IF;
END $$;
