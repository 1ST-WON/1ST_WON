BEGIN;
DO $$
BEGIN
    IF current_database() <> 'won_judge_demo' THEN
        RAISE EXCEPTION 'This catalog seed requires won_judge_demo';
    END IF;
END
$$;

INSERT INTO issuer.companies (id,business_number,name,status)
VALUES
    ('ad030000-0000-4000-8000-000000000101','DEMO-WO101','㈜왓온','APPROVED'),
    ('ad030000-0000-4000-8000-000000000202','DEMO-WO202','㈜해온열에너지','APPROVED'),
    ('ad030000-0000-4000-8000-000000000404','DEMO-WO404','㈜푸른결','APPROVED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO issuer.projects (id,company_id,name,summary,funding_purpose,business_cost)
SELECT ('ad040000-0000-4000-8000-000000000' || code)::UUID,
    ('ad030000-0000-4000-8000-000000000' || code)::UUID, name, summary, purpose, budget
FROM (VALUES
    ('101','WattON Biz 1.0','소상공인용 전력관리기기 생산·공급','초도 생산',400000000),
    ('202','폐열 회수 모듈 2호','산업단지 폐열 회수 모듈 양산·설치','모듈 제작',600000000),
    ('404','AI 스마트팜 컨테이너 1호','컨테이너형 스마트팜 제작·보급','컨테이너 제작',400000000)
) AS product(code,name,summary,purpose,budget)
ON CONFLICT (id) DO NOTHING;
COMMIT;
