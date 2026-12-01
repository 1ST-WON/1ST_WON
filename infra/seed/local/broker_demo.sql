INSERT INTO broker.institutions (id, institution_code)
VALUES ('92000000-0000-4000-8000-000000000004', 'LOCAL-DEMO-92')
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.investors (id, mts_user_id)
VALUES ('92000000-0000-4000-8000-000000000005', '92000000-0000-4000-8000-000000000003')
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.securities_accounts (id, investor_id, institution_id)
VALUES (
    '92000000-0000-4000-8000-000000000006', '92000000-0000-4000-8000-000000000005',
    '92000000-0000-4000-8000-000000000004'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.project_reviews (id, external_project_id)
VALUES ('92000000-0000-4000-8000-000000000007', '92000000-0000-4000-8000-000000000002')
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.issuance_applications (id, review_id, desired_quantity, desired_unit_price)
VALUES ('92000000-0000-4000-8000-000000000008', '92000000-0000-4000-8000-000000000007', 10000, 10000)
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.offerings (
    id, application_id, target_quantity, unit_price, subscription_limit, margin_rate_bps, title, disclosure_version
)
VALUES (
    '92000000-0000-4000-8000-000000000009', '92000000-0000-4000-8000-000000000008',
    10000, 10000, 3000, 10000, 'WattON Biz 1.0', 0
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO broker.securities (id, offering_id, security_code, name, fee_rate_bps)
VALUES (
    '92000000-0000-4000-8000-000000000010', '92000000-0000-4000-8000-000000000009',
    'LOCAL-DEMO-92', 'WattON Biz 1.0', 20
)
ON CONFLICT (id) DO NOTHING;
