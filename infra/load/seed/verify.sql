-- 부하 후 정합성 확인. 모든 항목이 0건 불일치여야 통과하고, 하나라도 있으면 0이 아닌 코드로 끝난다.
-- 앱 계정은 임시 객체를 만들 수 없어 결과를 psql 변수로 모아 판정한다.
\set ON_ERROR_STOP on

WITH load_accounts AS (
  SELECT a.id, i.mts_user_id
  FROM broker.securities_accounts a
  JOIN broker.institutions s ON s.id = a.institution_id AND s.institution_code = 'LOAD223'
  JOIN broker.investors i ON i.id = a.investor_id
),
load_subscriptions AS (
  SELECT s.*
  FROM broker.subscriptions s
  JOIN broker.offerings o ON o.id = s.offering_id AND o.title LIKE '[LOAD223]%'
),
margins AS (
  SELECT a.id, coalesce(sum(s.required_margin) FILTER (WHERE s.status = 'VALID'), 0) AS valid_margin
  FROM load_accounts a
  LEFT JOIN broker.subscriptions s ON s.account_id = a.id
  GROUP BY a.id
),
subscription_keys AS (
  SELECT r.response_code, (r.response_body ->> 'subscriptionId')::uuid AS subscription_id
  FROM broker.idempotency_records r
  JOIN load_accounts a ON r.actor_id = 'mts:' || a.mts_user_id
  JOIN broker.offerings o ON r.route = '/offerings/' || o.id || '/subscriptions'
  WHERE o.title LIKE '[LOAD223]%'
)
SELECT
  (SELECT count(*) FROM margins m LEFT JOIN broker.cash_balances c ON c.account_id = m.id
   WHERE c.account_id IS NULL OR c.reserved_amount <> m.valid_margin) AS reserved_mismatch,
  (SELECT count(*) FROM broker.cash_balances c JOIN load_accounts a ON a.id = c.account_id
   WHERE c.confirmed_amount < c.reserved_amount) AS over_reserved,
  (SELECT count(*) FROM load_subscriptions s
   WHERE NOT EXISTS (SELECT 1 FROM subscription_keys k WHERE k.subscription_id = s.id)) AS subscription_without_key,
  (SELECT count(*) FROM (SELECT subscription_id FROM subscription_keys
   WHERE subscription_id IS NOT NULL GROUP BY subscription_id HAVING count(*) > 1) d) AS key_shared_subscription,
  (SELECT count(*) FROM subscription_keys k
   WHERE k.response_code IS NULL OR k.subscription_id IS NULL
      OR NOT EXISTS (SELECT 1 FROM load_subscriptions s WHERE s.id = k.subscription_id)) AS key_without_subscription,
  (SELECT count(*) FROM load_subscriptions) AS subscriptions,
  (SELECT count(*) FROM load_subscriptions WHERE status = 'VALID') AS valid_subscriptions,
  (SELECT count(DISTINCT account_id) FROM load_subscriptions) AS subscribed_accounts,
  (SELECT count(*) FROM subscription_keys) AS subscription_keys,
  (SELECT coalesce(sum(c.reserved_amount), 0)::text FROM broker.cash_balances c
   JOIN load_accounts a ON a.id = c.account_id) AS reserved_total
\gset

SELECT * FROM (VALUES
  (1, '투자자별 reserved_amount = VALID 청약 증거금 합계', :reserved_mismatch),
  (2, 'confirmed_amount >= reserved_amount', :over_reserved),
  (3, '멱등 기록 없는 청약(키 없이 생긴 청약)', :subscription_without_key),
  (4, '한 청약을 가리키는 멱등 기록 2건 이상', :key_shared_subscription),
  (5, '청약 없이 남은 멱등 기록(응답 미저장 포함)', :key_without_subscription)
) AS v(no, check_name, mismatches) ORDER BY no;

SELECT :subscriptions AS subscriptions, :valid_subscriptions AS valid_subscriptions,
       :subscribed_accounts AS subscribed_accounts, :subscription_keys AS subscription_keys,
       :'reserved_total' AS reserved_total;

SELECT :reserved_mismatch + :over_reserved + :subscription_without_key
       + :key_shared_subscription + :key_without_subscription = 0 AS verify_ok \gset
\if :verify_ok
  \echo 'PASS: 정합성 불일치 0건'
\else
  DO $$ BEGIN RAISE EXCEPTION 'FAIL: 정합성 불일치가 있습니다. 위 표에서 0이 아닌 항목을 확인하세요.'; END $$;
\endif
