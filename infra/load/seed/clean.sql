-- 보조 정리. 기본 정리는 부하 전용 볼륨 삭제(pnpm db:load:down)다.
-- 앱 계정에는 DELETE 권한이 없어 스키마 소유자인 마이그레이션 계정으로 실행한다. 이 계정은 임시 테이블을 만들 수 없다.
-- 부하 데이터를 참조하는 다른 업무 행(배정·납입 등)이 있으면 FK 오류로 전체가 롤백된다. 그 경우 지우지 말고 스냅샷 복원을 쓴다.
\set ON_ERROR_STOP on
BEGIN;

DELETE FROM broker.subscriptions s
USING broker.securities_accounts a, broker.institutions i
WHERE s.account_id = a.id AND i.id = a.institution_id AND i.institution_code = 'LOAD223';
DELETE FROM broker.subscriptions
WHERE offering_id IN (SELECT id FROM broker.offerings WHERE title LIKE '[LOAD223]%');

DELETE FROM broker.disclosure_acks d
USING broker.securities_accounts a, broker.institutions i
WHERE d.account_id = a.id AND i.id = a.institution_id AND i.institution_code = 'LOAD223';
DELETE FROM broker.disclosure_acks
WHERE offering_id IN (SELECT id FROM broker.offerings WHERE title LIKE '[LOAD223]%');

DELETE FROM broker.idempotency_records r
USING mts.users u
WHERE u.login_id LIKE 'load223\_%' AND r.actor_id = 'mts:' || u.id;

DELETE FROM broker.cash_balances c
USING broker.securities_accounts a, broker.institutions i
WHERE c.account_id = a.id AND i.id = a.institution_id AND i.institution_code = 'LOAD223';
DELETE FROM broker.account_pins p
USING broker.securities_accounts a, broker.institutions i
WHERE p.account_id = a.id AND i.id = a.institution_id AND i.institution_code = 'LOAD223';
DELETE FROM broker.securities_accounts a
USING broker.institutions i
WHERE i.id = a.institution_id AND i.institution_code = 'LOAD223';
DELETE FROM broker.investors b
USING mts.users u
WHERE u.login_id LIKE 'load223\_%' AND b.mts_user_id = u.id;
DELETE FROM broker.institutions WHERE institution_code = 'LOAD223';

DELETE FROM broker.offerings
WHERE id = '22300000-0000-4000-8000-000000000004' AND title LIKE '[LOAD223]%';
DELETE FROM broker.issuance_applications WHERE id = '22300000-0000-4000-8000-000000000003';
DELETE FROM broker.project_reviews WHERE id = '22300000-0000-4000-8000-000000000001';

DELETE FROM mts.sessions s
USING mts.users u
WHERE u.login_id LIKE 'load223\_%' AND s.user_id = u.id;
DELETE FROM mts.investors v
USING mts.users u
WHERE u.login_id LIKE 'load223\_%' AND v.user_id = u.id;
DELETE FROM mts.users WHERE login_id LIKE 'load223\_%';

COMMIT;

SELECT
  (SELECT count(*) FROM mts.users WHERE login_id LIKE 'load223\_%') AS remaining_users,
  (SELECT count(*) FROM broker.securities_accounts a JOIN broker.institutions i
     ON i.id = a.institution_id WHERE i.institution_code = 'LOAD223') AS remaining_accounts,
  (SELECT count(*) FROM broker.offerings WHERE title LIKE '[LOAD223]%') AS remaining_offerings;
