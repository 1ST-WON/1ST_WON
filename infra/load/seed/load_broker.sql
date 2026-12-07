BEGIN;

-- 부하 계좌는 전용 기관 코드로 묶어 정합성 확인과 정리의 범위를 정한다.
INSERT INTO broker.institutions (institution_code)
VALUES ('LOAD223')
ON CONFLICT (institution_code) DO NOTHING;

INSERT INTO broker.investors (status, mts_user_id)
SELECT 'ACTIVE', unnest(string_to_array(:'load_mts_user_ids', ','))::bigint
ON CONFLICT (mts_user_id) DO NOTHING;

INSERT INTO broker.securities_accounts (
    investor_id, institution_id, status, subscription_enabled, trading_enabled
)
SELECT i.id, s.id, 'ACTIVE', TRUE, FALSE
FROM broker.investors i
CROSS JOIN broker.institutions s
WHERE s.institution_code = 'LOAD223'
  AND i.mts_user_id = ANY (string_to_array(:'load_mts_user_ids', ',')::bigint[])
ON CONFLICT (investor_id) DO NOTHING;

-- 다시 실행해도 예약 중인 증거금과 어긋나지 않도록 기존 예수금은 덮어쓰지 않는다.
INSERT INTO broker.cash_balances (account_id, confirmed_amount)
SELECT a.id, :'cash'::numeric
FROM broker.securities_accounts a
JOIN broker.institutions s ON s.id = a.institution_id AND s.institution_code = 'LOAD223'
ON CONFLICT (account_id) DO NOTHING;

INSERT INTO broker.project_reviews (id, external_project_id, status)
VALUES ('22300000-0000-4000-8000-000000000001', '22300000-0000-4000-8000-000000000002', 'APPROVED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.issuance_applications (
    id, review_id, desired_quantity, desired_unit_price, status
)
VALUES (
    '22300000-0000-4000-8000-000000000003', '22300000-0000-4000-8000-000000000001',
    10000, 10000, 'APPROVED'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.offerings (
    id, application_id, target_quantity, unit_price, subscription_limit, margin_rate_bps,
    opens_at, closes_at, status, published_at, title, disclosure_version
)
VALUES (
    '22300000-0000-4000-8000-000000000004', '22300000-0000-4000-8000-000000000003',
    10000, 10000, 3000, 10000,
    now() - interval '1 minute', now() + make_interval(hours => :hours),
    'PUBLISHED', now() - interval '1 minute', '[LOAD223] 청약 부하 테스트 공모', 1
)
ON CONFLICT (id) DO NOTHING;

COMMIT;
