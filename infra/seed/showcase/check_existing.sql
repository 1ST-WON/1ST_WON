\set ON_ERROR_STOP on
\pset pager off

BEGIN READ ONLY;

SELECT current_database() AS database_name, now() AS checked_at;

WITH bundles(bundle, namespace) AS (
    VALUES ('rehearsal', '21'), ('judging', '22')
),
stages(stage, label, entity) AS (
    VALUES (1, '사업 심사', '0004'), (2, '청약', '0001'),
           (3, '매수·매도 예약', '0002'), (4, '분배', '0007')
),
codes(code) AS (
    VALUES ('101'), ('202'), ('303'), ('404'), ('505'), ('606'), ('707'), ('808')
),
expected AS (
    SELECT bundle, stage, label,
           format('ad%s%s-0000-4000-8000-00000000%s%s',
                  namespace, entity, stage, code)::uuid AS id
    FROM bundles CROSS JOIN stages CROSS JOIN codes
),
states AS (
    SELECT e.*,
           coalesce(r.status, o.status, s.trading_status, d.status) AS status,
           o.opens_at, o.closes_at, p.status AS payout_status,
           r.pending_status AS pending_review
    FROM expected e
    LEFT JOIN broker.project_reviews r ON e.stage = 1 AND r.external_project_id = e.id
    LEFT JOIN broker.offerings o ON e.stage = 2 AND o.id = e.id
    LEFT JOIN broker.securities s ON e.stage = 3 AND s.id = e.id
    LEFT JOIN broker.distribution_rounds d ON e.stage = 4 AND d.id = e.id
    LEFT JOIN LATERAL (
        SELECT status FROM broker.payout_requests WHERE round_id = d.id AND status = 'REQUESTED' LIMIT 1
    ) p ON true
)
SELECT bundle, stage, label, count(DISTINCT id) FILTER (WHERE status IS NOT NULL) AS existing,
       count(DISTINCT id) FILTER (WHERE
           (stage = 1 AND status IN ('RECEIVED', 'UNDER_REVIEW') AND pending_review IS NULL)
           OR (stage = 2 AND status IN ('FILING_APPROVED', 'PUBLISHED', 'OPEN')
               AND closes_at > now() AND (status = 'FILING_APPROVED' OR opens_at <= now()))
           OR (stage = 3 AND status = 'OPEN')
           OR (stage = 4 AND status = 'CONFIRMED' AND payout_status = 'REQUESTED')
       ) AS available,
       min(closes_at) FILTER (WHERE stage = 2) AS first_subscription_close
FROM states GROUP BY bundle, stage, label ORDER BY bundle, stage;

WITH demo_accounts(broker_login, mts_login, account_id, namespace) AS (
    VALUES
        ('test01', 'user01', '7a73012f-78af-5c14-7456-520749684ab5'::uuid, '21'),
        ('staff01', 'woori01', '8c2a3d5f-9074-b795-b1b2-769223bb75ef'::uuid, '22')
)
SELECT demo.broker_login, bu.status AS broker_status, demo.mts_login, mu.status AS mts_status,
       a.status AS account_status, a.subscription_enabled, a.trading_enabled,
       pin.account_id IS NOT NULL AS pin_registered,
       (
           SELECT count(*) FROM broker.positions pos
           JOIN broker.securities s ON s.id = pos.security_id AND s.trading_status = 'OPEN'
           WHERE pos.account_id = a.id AND pos.confirmed_quantity > pos.reserved_quantity
             AND s.id::text LIKE format('ad%s0002-0000-4000-8000-000000003%%', demo.namespace)
       ) AS sellable_showcase_positions,
       (
           SELECT count(DISTINCT sub.offering_id) FROM broker.subscriptions sub
           WHERE sub.account_id = a.id AND sub.status IN ('RECEIVED', 'VALID', 'ALLOCATED', 'COMPLETED')
             AND sub.offering_id::text LIKE format('ad%s0001-0000-4000-8000-000000002%%', demo.namespace)
       ) AS already_subscribed_showcase_offerings
FROM demo_accounts demo
LEFT JOIN broker.users bu ON bu.login_id = demo.broker_login
LEFT JOIN mts.users mu ON mu.login_id = demo.mts_login
LEFT JOIN broker.investors i ON i.mts_user_id = mu.id
LEFT JOIN broker.securities_accounts a ON a.id = demo.account_id AND a.investor_id = i.id
LEFT JOIN broker.account_pins pin ON pin.account_id = a.id
ORDER BY demo.namespace;

COMMIT;
