-- Additive only: primary positions, employee counts and reporting managers stay unchanged.
DO $multiple_positions$
DECLARE tenant text;
BEGIN
    FOR tenant IN SELECT 'public' UNION SELECT schema_name FROM public.companies WHERE schema_name IS NOT NULL LOOP
        IF to_regclass(format('%I.employees', tenant)) IS NOT NULL
                AND to_regclass(format('%I.job_positions', tenant)) IS NOT NULL THEN
            EXECUTE format('CREATE TABLE IF NOT EXISTS %I.employee_additional_positions (
                employee_id bigint NOT NULL REFERENCES %I.employees(id) ON DELETE CASCADE,
                job_position_id bigint NOT NULL REFERENCES %I.job_positions(id),
                PRIMARY KEY (employee_id, job_position_id))', tenant, tenant, tenant);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_employee_additional_positions_position
                ON %I.employee_additional_positions(job_position_id)', tenant);
        END IF;
    END LOOP;
END $multiple_positions$;
