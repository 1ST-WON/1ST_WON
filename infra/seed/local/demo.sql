-- 서비스별 계정으로 실행해 로컬 시연에서도 실제 접근 권한을 검증한다.
SELECT password_hash AS demo_password_hash FROM broker.users
WHERE login_id = 'staff01' AND password_hash IS NOT NULL \gset

\getenv broker_role PGUSER
\getenv broker_password PGPASSWORD
\getenv issuer_role ISSUER_DB_USER
\getenv issuer_password ISSUER_DB_PASSWORD
\setenv PGPASSWORD :issuer_password
\connect - :issuer_role
\ir issuer_demo.sql
SELECT u.login_id, c.name AS company, p.name AS project
FROM issuer.company_members m
JOIN issuer.users u ON u.id = m.user_id
JOIN issuer.companies c ON c.id = m.company_id
JOIN issuer.projects p ON p.company_id = c.id
WHERE u.login_id = 'demo92_issuer' AND p.id = '92000000-0000-4000-8000-000000000002';

\getenv mts_role MTS_DB_USER
\getenv mts_password MTS_DB_PASSWORD
\setenv PGPASSWORD :mts_password
\connect - :mts_role
\ir mts_demo.sql
SELECT id, login_id, role, status FROM mts.users
WHERE login_id = 'demo92_investor';

\setenv PGPASSWORD :broker_password
\connect - :broker_role
BEGIN;
\ir broker_demo.sql
UPDATE broker.investors SET mts_user_id = :demo_mts_user_id
WHERE id = '92000000-0000-4000-8000-000000000005' AND mts_user_id IS NULL;
-- 이미 연결된 데모 계좌는 동일한 회원일 때만 재사용한다.
SELECT id AS linked_investor FROM broker.investors
WHERE id = '92000000-0000-4000-8000-000000000005' AND mts_user_id = :demo_mts_user_id \gset
COMMIT;
SELECT s.security_code, s.lifecycle_status, o.status AS offering_status,
       o.target_quantity, o.unit_price
FROM broker.securities s JOIN broker.offerings o ON o.id = s.offering_id
WHERE s.security_code = 'LOCAL-DEMO-92';
SELECT i.institution_code, a.status AS account_status, v.mts_user_id
FROM broker.securities_accounts a
JOIN broker.institutions i ON i.id = a.institution_id
JOIN broker.investors v ON v.id = a.investor_id
WHERE a.id = '92000000-0000-4000-8000-000000000006';
