-- Supply missing standard titles for existing companies without assigning them to people.
-- Existing titles (even inactive ones), departments and reporting lines are preserved.
DO $common_positions$
DECLARE company record; title record; department_id bigint; position_exists boolean;
BEGIN
    FOR company IN SELECT id, COALESCE(schema_name, 'public') AS tenant
        FROM public.companies WHERE is_active = true AND schema_name IS NOT NULL LOOP
        IF to_regclass(format('%I.departments', company.tenant)) IS NULL
            OR to_regclass(format('%I.job_positions', company.tenant)) IS NULL THEN CONTINUE; END IF;
        FOR title IN SELECT * FROM (VALUES
            ('Executive Management','Director'), ('Executive Management','CEO'),
            ('Executive Management','CTO'), ('Executive Management','COO'), ('Executive Management','CFO'),
            ('Executive Management','Managing Director'), ('Executive Management','Sr. Partner'),
            ('Executive Management','Partner'), ('Executive Management','General Manager'),
            ('Human Resources','HR Manager'), ('Human Resources','HR Executive'), ('Human Resources','Client HR Manager'),
            ('Technology','Developer'), ('Technology','Team Lead')
        ) AS titles(department_name, position_name) LOOP
            EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I.job_positions WHERE company_id = $1 AND lower(trim(name)) = lower($2))', company.tenant)
                INTO position_exists USING company.id, title.position_name;
            IF position_exists THEN CONTINUE; END IF;
            department_id := NULL;
            EXECUTE format('SELECT id FROM %I.departments WHERE company_id = $1 AND lower(trim(name)) = lower($2) AND is_active = true ORDER BY id LIMIT 1', company.tenant)
                INTO department_id USING company.id, title.department_name;
            IF department_id IS NULL THEN
                EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I.departments WHERE company_id = $1 AND lower(trim(name)) = lower($2))', company.tenant)
                    INTO position_exists USING company.id, title.department_name;
                IF position_exists THEN CONTINUE; END IF;
                EXECUTE format('INSERT INTO %I.departments (name, company_id, is_active, created_at, updated_at) VALUES ($1, $2, true, now(), now()) RETURNING id', company.tenant)
                    INTO department_id USING title.department_name, company.id;
            END IF;
            EXECUTE format('INSERT INTO %I.job_positions (name, company_id, department_id, is_active, created_at, updated_at) VALUES ($1, $2, $3, true, now(), now())', company.tenant)
                USING title.position_name, company.id, department_id;
        END LOOP;
    END LOOP;
END $common_positions$;
