-- 부하 테스트(#223) 전용 시드. 운영 DB에 넣지 않는다(README.md).
-- demo.sql과 같이 서비스별 계정으로 실행해 실제 접근 권한 안에서만 데이터를 만든다.
\set ON_ERROR_STOP on
\if :{?users}
\else
  \set users 1000
\endif
\if :{?cash}
\else
  \set cash 30000000
\endif
\if :{?hours}
\else
  \set hours 6
\endif

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM broker.users WHERE login_id = 'staff01' AND password_hash IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'staff01 직원 시드가 없습니다. 로컬은 pnpm db:load:up 이 먼저 넣습니다.';
  END IF;
END $$;
SELECT password_hash AS demo_password_hash FROM broker.users WHERE login_id = 'staff01' \gset

\getenv broker_role PGUSER
\getenv broker_password PGPASSWORD
\getenv mts_role MTS_DB_USER
\getenv mts_password MTS_DB_PASSWORD
\setenv PGPASSWORD :mts_password
\connect - :mts_role
\ir load_mts.sql

\setenv PGPASSWORD :broker_password
\connect - :broker_role
\ir load_broker.sql

SELECT count(*) AS load_accounts,
       count(*) FILTER (WHERE a.status = 'ACTIVE' AND a.subscription_enabled) AS subscribable,
       min(c.confirmed_amount - c.reserved_amount)::text AS min_available_cash
FROM broker.securities_accounts a
JOIN broker.institutions s ON s.id = a.institution_id AND s.institution_code = 'LOAD223'
JOIN broker.cash_balances c ON c.account_id = a.id;
SELECT id, title, status, unit_price::text, subscription_limit::text, margin_rate_bps,
       disclosure_version, opens_at, closes_at
FROM broker.offerings WHERE title LIKE '[LOAD223]%';
