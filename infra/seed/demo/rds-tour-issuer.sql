BEGIN;

DO $$
DECLARE
    bundle TEXT := current_setting('tour.bundle', true);
    namespace TEXT;
    item RECORD;
    company UUID;
    project UUID;
BEGIN
    IF current_setting('tour.target_database', true) IS DISTINCT FROM current_database() THEN
        RAISE EXCEPTION 'tour.target_database must match the connected demo database';
    END IF;
    namespace := CASE bundle WHEN 'rehearsal' THEN '11' WHEN 'judging' THEN '12' END;
    IF namespace IS NULL THEN
        RAISE EXCEPTION 'tour.bundle must be rehearsal or judging';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('1st-won:tour:issuer:' || bundle, 0));

    FOR item IN SELECT * FROM (VALUES
        ('101', '㈜왓온', 'WattON Biz 1.0', '소상공인용 전력관리기기 생산·공급', '초도 생산', 400000000),
        ('202', '㈜해온열에너지', '폐열 회수 모듈 2호', '산업단지 폐열 회수 모듈 양산·설치', '모듈 제작', 600000000),
        ('404', '㈜푸른결', 'AI 스마트팜 컨테이너 1호', '컨테이너형 스마트팜 제작·보급', '컨테이너 제작', 400000000)
    ) AS products(code, company_name, title, summary, purpose, budget) LOOP
        company := format('ad%s0003-0000-4000-8000-000000000%s', namespace, item.code)::UUID;
        project := format('ad%s0004-0000-4000-8000-000000000%s', namespace, item.code)::UUID;

        INSERT INTO issuer.companies (id, business_number, name, status)
        VALUES (company, format('DEMO-%s-WO%s', upper(bundle), item.code), item.company_name, 'APPROVED')
        ON CONFLICT (id) DO NOTHING;
        IF NOT EXISTS (
            SELECT 1 FROM issuer.companies
            WHERE id = company AND business_number = format('DEMO-%s-WO%s', upper(bundle), item.code)
        ) THEN
            RAISE EXCEPTION 'Company ID % belongs to another dataset', company;
        END IF;

        INSERT INTO issuer.projects (id, company_id, name, summary, funding_purpose, business_cost, status)
        VALUES (project, company, item.title, item.summary, item.purpose, item.budget, 'APPROVED')
        ON CONFLICT (id) DO NOTHING;
        IF NOT EXISTS (SELECT 1 FROM issuer.projects WHERE id = project AND company_id = company) THEN
            RAISE EXCEPTION 'Project ID % belongs to another dataset', project;
        END IF;
    END LOOP;
END
$$;

COMMIT;
