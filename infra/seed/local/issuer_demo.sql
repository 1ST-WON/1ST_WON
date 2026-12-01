\set ON_ERROR_STOP on
BEGIN;

INSERT INTO issuer.users (login_id, role, status, password_hash)
VALUES ('demo92_issuer', 'USER', 'ACTIVE', :'demo_password_hash')
ON CONFLICT (login_id) DO NOTHING;

INSERT INTO issuer.companies (id, business_number, name)
VALUES ('92000000-0000-4000-8000-000000000001', 'LOCAL-DEMO-92', 'WattON 데모')
ON CONFLICT (id) DO NOTHING;

INSERT INTO issuer.company_members (company_id, user_id, role)
SELECT '92000000-0000-4000-8000-000000000001', id, 'OWNER'
FROM issuer.users WHERE login_id = 'demo92_issuer'
ON CONFLICT (company_id, user_id) DO NOTHING;

INSERT INTO issuer.projects (id, company_id, name, summary, funding_purpose, business_cost)
VALUES (
    '92000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000001',
    'WattON Biz 1.0', '로컬 시연용 전력관리기기', '초도 생산', 400000000
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
