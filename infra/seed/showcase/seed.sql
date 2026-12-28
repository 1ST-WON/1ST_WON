\set ON_ERROR_STOP on
\if :{?rds_seed}
\else
\set rds_seed false
\endif
\if :{?seed_check}
\else
\set seed_check false
\endif
BEGIN;

CREATE TEMP TABLE seed_target AS SELECT :'rds_seed'::BOOLEAN AS rds;
DO $$
BEGIN
    IF current_database() <> (SELECT CASE WHEN rds THEN 'woncoin' ELSE 'won_showcase_local' END FROM seed_target) THEN
        RAISE EXCEPTION 'Unexpected showcase target database';
    END IF;
END
$$;
SELECT pg_advisory_xact_lock(hashtextextended('1st-won:showcase:v1', 0));

CREATE TEMP TABLE catalog (
    code TEXT PRIMARY KEY, company TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL,
    summary TEXT NOT NULL, purpose TEXT NOT NULL, revenue TEXT NOT NULL, risk TEXT NOT NULL,
    budget NUMERIC NOT NULL, quantity NUMERIC NOT NULL, subscription_limit NUMERIC NOT NULL,
    share INTEGER NOT NULL, image TEXT NOT NULL
);
\copy catalog FROM 'showcase.tsv' WITH (FORMAT csv, DELIMITER E'\t', HEADER true)
\ir project_profiles.sql
CREATE TEMP TABLE evidence (
    bundle TEXT NOT NULL CHECK (bundle IN ('rehearsal', 'judging')),
    code TEXT NOT NULL REFERENCES catalog,
    checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
    PRIMARY KEY (bundle, code)
);
\copy evidence FROM 'evidence.tsv' WITH (FORMAT csv, DELIMITER E'\t', HEADER true)

CREATE TEMP TABLE demo_input (
    password_hash TEXT NOT NULL CHECK (password_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$')
);
INSERT INTO demo_input VALUES (:'password_hash');

CREATE TEMP TABLE bundles AS
SELECT *, md5('showcase:v1:' || bundle || ':account')::UUID AS account_id,
    md5('showcase:v1:' || bundle || ':investor')::UUID AS investor_id,
    md5('showcase:v1:' || bundle || ':reserve_account')::UUID AS reserve_account_id,
    md5('showcase:v1:' || bundle || ':reserve_investor')::UUID AS reserve_investor_id
FROM (VALUES
    ('rehearsal', '21', 'test01', 'user01', 'issuer_test01'),
    ('judging', '22', 'staff01', 'woori01', 'issuer_staff01')
) AS names(bundle, namespace, staff_login, investor_login, issuer_login);

CREATE FUNCTION pg_temp.showcase_id(namespace TEXT, entity TEXT, stage INTEGER, code TEXT)
RETURNS UUID LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT format('ad%s%s-0000-4000-8000-00000000%s%s', namespace, entity, stage, code)::UUID
$$;

CREATE TEMP TABLE cases AS
SELECT b.*, c.*, stage,
    pg_temp.showcase_id(namespace, '0003', stage, code) AS company_id,
    pg_temp.showcase_id(namespace, '0004', stage, code) AS project_id,
    pg_temp.showcase_id(namespace, '0001', stage, code) AS offering_id,
    pg_temp.showcase_id(namespace, '0002', stage, code) AS security_id,
    pg_temp.showcase_id(namespace, '0007', stage, code) AS round_id,
    md5(seed_key || ':review')::UUID AS review_id,
    md5(seed_key || ':application')::UUID AS application_id,
    md5(seed_key || ':filing')::UUID AS filing_id,
    md5(seed_key || ':document')::UUID AS document_id,
    md5(seed_key || ':report')::UUID AS report_id,
    md5(seed_key || ':snapshot')::UUID AS snapshot_id,
    format('SHOW-%s-%s-%s', namespace, stage, code) AS reference,
    format('demo/showcase/%s/WO%s/stage-%s/', bundle, code, stage) AS object_dir,
    trunc(quantity / 20) AS holding
FROM bundles b CROSS JOIN catalog c CROSS JOIN generate_series(1, 4) AS stage
CROSS JOIN LATERAL (SELECT format('showcase:v1:%s:%s:%s', bundle, stage, code) AS seed_key) keys;

DO $$
BEGIN
    IF (SELECT count(*) FROM catalog) <> 8 OR (SELECT count(*) FROM evidence) <> 16
       OR (SELECT count(*) FROM project_profiles) <> 32 OR (SELECT count(*) FROM company_names) <> 32 THEN
        RAISE EXCEPTION 'Expected complete showcase catalog, companies, and evidence';
    END IF;
    IF EXISTS (SELECT 1 FROM issuer.projects p JOIN cases c ON c.project_id = p.id)
        OR EXISTS (SELECT 1 FROM broker.users u JOIN bundles b ON u.login_id = b.staff_login)
        OR EXISTS (SELECT 1 FROM mts.users u JOIN bundles b ON u.login_id = b.investor_login)
        OR EXISTS (SELECT 1 FROM issuer.users u JOIN bundles b ON u.login_id = b.issuer_login) THEN
        RAISE EXCEPTION 'Existing showcase data or login detected. No existing records will be replaced';
    END IF;
END
$$;

INSERT INTO issuer.users (login_id, role, status, password_hash)
SELECT issuer_login, 'USER', 'ACTIVE', password_hash FROM bundles CROSS JOIN demo_input;
INSERT INTO broker.users (login_id, role, status, password_hash)
SELECT staff_login, 'STAFF', 'ACTIVE', password_hash FROM bundles CROSS JOIN demo_input;
INSERT INTO mts.users (login_id, role, status, password_hash)
SELECT investor_login, 'INVESTOR', 'ACTIVE', password_hash FROM bundles CROSS JOIN demo_input;
INSERT INTO mts.investors (user_id, customer_code, name, status)
SELECT u.id, 'C' || lpad(nextval('mts.investors_customer_code_seq')::TEXT, 9, '0'),
    CASE b.bundle WHEN 'rehearsal' THEN '검수 투자자' ELSE '심사 투자자' END, 'ACTIVE'
FROM bundles b JOIN mts.users u ON u.login_id = b.investor_login;

INSERT INTO broker.institutions (institution_code) VALUES ('SHOWCASE-V1');
INSERT INTO broker.investors (id, status, mts_user_id)
SELECT b.investor_id, 'ACTIVE', u.id FROM bundles b JOIN mts.users u ON u.login_id = b.investor_login
UNION ALL SELECT reserve_investor_id, 'ACTIVE', NULL FROM bundles;
INSERT INTO broker.securities_accounts (id, investor_id, institution_id, status, subscription_enabled, trading_enabled)
SELECT a.account_id, a.investor_id, i.id, 'ACTIVE', a.is_personal, a.is_personal
FROM broker.institutions i CROSS JOIN bundles b
CROSS JOIN LATERAL (VALUES (b.account_id, b.investor_id, true), (b.reserve_account_id, b.reserve_investor_id, false))
    AS a(account_id, investor_id, is_personal)
WHERE i.institution_code = 'SHOWCASE-V1';
INSERT INTO broker.cash_balances (account_id, confirmed_amount, version)
SELECT account_id, 40000000, 1 FROM bundles
UNION ALL SELECT reserve_account_id, 0, 0 FROM bundles;
INSERT INTO broker.cash_ledger_entries (account_id, source_type, source_id, entry_type, signed_amount)
SELECT account_id, 'DEMO_TOUR', md5('showcase:v1:' || bundle || ':funding')::UUID, 'DEMO_DEPOSIT', 40000000
FROM bundles;

INSERT INTO issuer.companies (id, business_number, name, status)
SELECT c.company_id, c.reference,
    CASE c.bundle WHEN 'rehearsal' THEN n.rehearsal ELSE n.judging END, 'APPROVED'
FROM cases c JOIN company_names n USING (stage, code);
INSERT INTO issuer.company_members (company_id, user_id, role)
SELECT c.company_id, u.id, 'OWNER' FROM cases c JOIN issuer.users u ON u.login_id = c.issuer_login;
INSERT INTO issuer.projects (
    id, company_id, name, summary, funding_purpose, business_cost, status, current_review_id, current_review_sequence
)
SELECT c.project_id, c.company_id,
    CASE WHEN c.bundle = 'rehearsal' THEN '[검수] ' || p.title
        WHEN t.rds THEN p.title ELSE '[심사] ' || p.title END,
    p.summary, p.purpose, c.budget,
    CASE c.stage WHEN 1 THEN 'SUBMITTED' WHEN 4 THEN 'COMPLETED' ELSE 'APPROVED' END,
    c.review_id, 1
FROM cases c JOIN project_profiles p USING (stage, code) CROSS JOIN seed_target t;
INSERT INTO issuer.project_documents (id, project_id, document_type, version, object_ref, checksum, uploaded_by)
SELECT c.document_id, c.project_id, 'BUSINESS_PLAN', 1, c.object_dir || 'business-plan-v4.pdf', e.checksum, u.id
FROM cases c JOIN evidence e USING (bundle, code) JOIN issuer.users u ON u.login_id = c.issuer_login WHERE c.stage = 1;

INSERT INTO broker.project_reviews (id, external_project_id, company_id, status, received_at)
SELECT review_id, project_id, company_id, CASE WHEN stage = 1 THEN 'RECEIVED' ELSE 'APPROVED' END, now()
FROM cases;
INSERT INTO broker.review_document_refs (review_id, external_document_id, version, object_ref, checksum, document_type)
SELECT c.review_id, c.document_id, 1, c.object_dir || 'business-plan-v4.pdf', e.checksum, 'BUSINESS_PLAN'
FROM cases c JOIN evidence e USING (bundle, code) WHERE c.stage = 1;

INSERT INTO broker.issuance_applications (id, review_id, desired_quantity, desired_unit_price, status)
SELECT application_id, review_id, quantity, 10000, 'APPROVED' FROM cases WHERE stage >= 2;
INSERT INTO broker.investment_contracts (id, application_id, version, terms_ref, terms, accepted_at, status, accepted_by)
SELECT md5(c.application_id::TEXT || ':contract')::UUID, c.application_id, 1, c.reference,
    format('%s 분배 대상 사업 이익의 %s%%를 기준일 보유 좌수에 비례해 투자자에게 배분합니다.', c.revenue, c.share),
    now() - interval '60 days', 'ACCEPTED', u.id
FROM cases c JOIN broker.users u ON u.login_id = c.staff_login WHERE c.stage >= 2;
INSERT INTO broker.offerings (
    id, application_id, title, risk_summary, target_quantity, unit_price, subscription_limit, margin_rate_bps,
    opens_at, closes_at, status, version, disclosure_version, disclosure_ref, disclosure_registered_at, published_at
)
SELECT offering_id, application_id, title, risk, quantity, 10000, subscription_limit, 10000,
    now() - CASE WHEN stage = 2 THEN interval '1 hour' ELSE interval '50 days' END,
    now() + CASE WHEN stage = 2 THEN interval '7 days' ELSE interval '-40 days' END,
    CASE WHEN stage = 2 THEN 'FILING_APPROVED' ELSE 'COMPLETED' END, 1, 1,
    object_dir || 'disclosure-v3.pdf', now() - interval '60 days',
    CASE WHEN stage > 2 THEN now() - interval '50 days' END
FROM cases WHERE stage >= 2;
INSERT INTO broker.offering_filings (id, offering_id, external_reference, decision, effective_at, submitted_at, document_ref)
SELECT filing_id, offering_id, reference, 'APPROVED', now() - interval '60 days', now() - interval '60 days',
    object_dir || 'filing-v3.pdf'
FROM cases WHERE stage >= 2;
INSERT INTO broker.offering_filing_attachments (filing_id, document_type, document_ref)
SELECT filing_id, doc.kind, object_dir || doc.filename
FROM cases CROSS JOIN (VALUES ('FILING', 'filing-v3.pdf'), ('DISCLOSURE', 'disclosure-v3.pdf')) AS doc(kind, filename)
WHERE stage >= 2;

INSERT INTO broker.securities (id, offering_id, security_code, name, fee_rate_bps, lifecycle_status, trading_status, trading_opened_at)
SELECT security_id, offering_id, reference, title, 20, 'ISSUED',
    CASE WHEN stage = 3 THEN 'OPEN' ELSE 'CLOSED' END, now() - interval '39 days'
FROM cases WHERE stage >= 3;
INSERT INTO broker.positions (account_id, security_id, confirmed_quantity)
SELECT account_id, security_id, holding FROM cases WHERE stage >= 3
UNION ALL SELECT reserve_account_id, security_id, quantity - holding FROM cases WHERE stage >= 3;

INSERT INTO broker.performance_reports (id, external_project_id, security_id, period_start, period_end, review_status, summary, submitted_at)
SELECT report_id, project_id, security_id, current_date - 365, current_date - 1, 'APPROVED',
    title || ' 사업 기간 종료 및 정산 완료. 시연용 계약에 따른 배분 대상 사업 이익은 1억 원입니다.',
    now() - interval '1 day'
FROM cases WHERE stage = 4;
INSERT INTO broker.ledger_snapshots (id, security_id, block_hash, block_number, ledger_version, total_supply, created_at)
SELECT snapshot_id, security_id, '0x' || repeat(md5(snapshot_id::TEXT), 2), 0, 0, quantity, now()
FROM cases WHERE stage = 4;
INSERT INTO broker.snapshot_balances (snapshot_id, account_id, chain_quantity, ledger_quantity, pending_db_delta)
SELECT c.snapshot_id, p.account_id, p.confirmed_quantity, p.confirmed_quantity, 0
FROM cases c JOIN broker.positions p ON p.security_id = c.security_id WHERE c.stage = 4;
INSERT INTO broker.distribution_rounds (
    id, security_id, report_id, snapshot_id, record_at, timezone, distributable_amount, investor_share_bps, status, version, confirmed_at
)
SELECT round_id, security_id, report_id, snapshot_id, now(), 'Asia/Seoul', 100000000, share * 100, 'CONFIRMED', 1, now()
FROM cases WHERE stage = 4;
INSERT INTO broker.distribution_lines (round_id, account_id, eligible_quantity, payable_amount)
SELECT c.round_id, s.account_id, s.ledger_quantity,
    trunc(100000000::NUMERIC * c.share * s.ledger_quantity / (100 * c.quantity))
FROM cases c JOIN broker.snapshot_balances s ON s.snapshot_id = c.snapshot_id WHERE c.stage = 4;
INSERT INTO broker.payout_requests (id, round_id, requested_by, status, requested_at)
SELECT md5(round_id::TEXT || ':payout')::UUID, round_id, company_id, 'REQUESTED', now() FROM cases WHERE stage = 4;

SELECT bundle, stage, count(*) AS cases FROM cases GROUP BY bundle, stage ORDER BY bundle, stage;
\if :seed_check
ROLLBACK;
\else
COMMIT;
\endif
