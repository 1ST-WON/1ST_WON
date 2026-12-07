\if :{?allow_existing}
\else
  \set allow_existing 0
\endif

-- 운영 회원이 있는 DB에 정리 계획 없이 부하 회원을 섞지 않도록, 스냅샷을 뜬 경우에만 allow_existing=1로 통과시킨다.
SELECT count(*) = 0 OR :'allow_existing' = '1' AS seed_allowed
FROM mts.users WHERE login_id NOT LIKE 'load223\_%' \gset
\if :seed_allowed
\else
  DO $$ BEGIN RAISE EXCEPTION '부하 회원이 아닌 MTS 회원이 있습니다. README의 AWS 절차(스냅샷)를 따른 뒤 allow_existing=1로 실행하세요.'; END $$;
\endif

SELECT :users BETWEEN 1 AND 99999 AS users_in_range \gset
\if :users_in_range
\else
  DO $$ BEGIN RAISE EXCEPTION 'users는 1~99999 사이여야 합니다.'; END $$;
\endif

BEGIN;

INSERT INTO mts.users (login_id, role, status, password_hash)
SELECT 'load223_' || lpad(g::text, 5, '0'), 'INVESTOR', 'ACTIVE', :'demo_password_hash'
FROM generate_series(1, :users) AS g
ON CONFLICT (login_id) DO NOTHING;

INSERT INTO mts.investors (user_id, customer_code, name, status)
SELECT u.id, 'C' || lpad(nextval('mts.investors_customer_code_seq')::text, 9, '0'),
       '부하 투자자 ' || substr(u.login_id, 9), 'ACTIVE'
FROM mts.users u
WHERE u.login_id LIKE 'load223\_%'
  AND NOT EXISTS (SELECT 1 FROM mts.investors i WHERE i.user_id = u.id)
ORDER BY u.id;

COMMIT;

-- Broker 계정은 mts 스키마를 읽을 수 없어 회원 ID를 psql 변수로 넘긴다.
SELECT string_agg(id::text, ',' ORDER BY id) AS load_mts_user_ids, count(*) AS load_mts_users
FROM mts.users WHERE login_id LIKE 'load223\_%' \gset
