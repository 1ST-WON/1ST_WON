BEGIN;

DO $$
DECLARE
    bundle TEXT := current_setting('tour.bundle', true);
    namespace TEXT;
    account UUID := NULLIF(current_setting('tour.investor_account_id', true), '')::UUID;
    reserve_account UUID := NULLIF(current_setting('tour.reserve_account_id', true), '')::UUID;
    staff_login TEXT := current_setting('tour.staff_login_id', true);
    staff BIGINT;
    seed_at TIMESTAMPTZ := transaction_timestamp();
    closes TIMESTAMPTZ := COALESCE(NULLIF(current_setting('tour.closes_at', true), '')::TIMESTAMPTZ,
                                 seed_at + interval '7 days');
    prefix TEXT;
    item RECORD;
    offering UUID;
    security UUID;
    project UUID;
    company UUID;
    review UUID;
    application UUID;
    filing UUID;
    filing_key TEXT;
    disclosure_key TEXT;
    snapshot UUID;
    report UUID;
    round UUID;
BEGIN
    IF current_setting('tour.target_database', true) IS DISTINCT FROM current_database() THEN
        RAISE EXCEPTION 'tour.target_database must match the connected demo database';
    END IF;
    namespace := CASE bundle WHEN 'rehearsal' THEN '11' WHEN 'judging' THEN '12' END;
    IF namespace IS NULL THEN
        RAISE EXCEPTION 'tour.bundle must be rehearsal or judging';
    END IF;
    IF account IS NULL OR reserve_account IS NULL OR account = reserve_account THEN
        RAISE EXCEPTION 'Supply distinct tour.investor_account_id and tour.reserve_account_id';
    END IF;

    prefix := '1st-won:tour:' || bundle;
    PERFORM pg_advisory_xact_lock(hashtextextended(prefix, 0));
    PERFORM id FROM broker.securities_accounts WHERE id IN (account, reserve_account) ORDER BY id FOR UPDATE;

    IF EXISTS (
        SELECT 1 FROM broker.offerings
        WHERE id = format('ad%s0001-0000-4000-8000-000000000101', namespace)::UUID
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM broker.offerings
            WHERE id = format('ad%s0001-0000-4000-8000-000000000101', namespace)::UUID
              AND application_id = md5(prefix || ':101:application')::UUID
        ) OR NOT EXISTS (
            SELECT 1 FROM broker.distribution_lines
            WHERE round_id = format('ad%s0007-0000-4000-8000-000000000404', namespace)::UUID
            GROUP BY round_id
            HAVING count(*) = 2 AND bool_and(account_id IN (account, reserve_account))
              AND count(*) FILTER (WHERE account_id = account AND eligible_quantity = 500) = 1
        ) THEN
            RAISE EXCEPTION 'Bundle % is already occupied or belongs to different accounts', bundle;
        END IF;
        RETURN;
    END IF;

    IF closes <= seed_at THEN
        RAISE EXCEPTION 'tour.closes_at must be in the future';
    END IF;
    SELECT id INTO staff FROM broker.users WHERE login_id = staff_login AND role = 'STAFF' AND status = 'ACTIVE';
    IF staff IS NULL THEN
        RAISE EXCEPTION 'tour.staff_login_id must identify an active Broker staff account';
    END IF;
    IF (SELECT count(*) FROM broker.securities_accounts a
        JOIN broker.investors i ON i.id = a.investor_id
        WHERE a.id IN (account, reserve_account) AND a.status = 'ACTIVE' AND i.status = 'ACTIVE'
          AND i.mts_user_id IS NOT NULL AND a.subscription_enabled AND a.trading_enabled) <> 2 THEN
        RAISE EXCEPTION 'Both demo accounts must be active and enabled for subscription and trading';
    END IF;
    IF EXISTS (SELECT 1 FROM broker.positions WHERE account_id = account)
        OR EXISTS (SELECT 1 FROM broker.subscriptions WHERE account_id = account)
        OR EXISTS (SELECT 1 FROM broker.trade_orders WHERE account_id = account)
        OR EXISTS (SELECT 1 FROM broker.cash_ledger_entries WHERE account_id = account)
        OR EXISTS (SELECT 1 FROM broker.cash_balances WHERE account_id = account
                   AND (confirmed_amount <> 0 OR reserved_amount <> 0)) THEN
        RAISE EXCEPTION 'Use a fresh, unfunded investor account for each bundle';
    END IF;

    INSERT INTO broker.cash_balances (account_id, confirmed_amount, version) VALUES (account, 40000000, 1)
    ON CONFLICT (account_id) DO UPDATE SET confirmed_amount = EXCLUDED.confirmed_amount,
        version = cash_balances.version + 1
    WHERE cash_balances.confirmed_amount = 0 AND cash_balances.reserved_amount = 0;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Investor cash balance changed during demo setup';
    END IF;
    INSERT INTO broker.cash_ledger_entries (account_id, source_type, source_id, entry_type, signed_amount)
    VALUES (account, 'DEMO_TOUR', md5(prefix || ':cash')::UUID, 'DEMO_DEPOSIT', 40000000);

    FOR item IN SELECT * FROM (VALUES
        ('101', 'WattON Biz 1.0', 10000, 500, 40, 0, '판매 미달·양산 지연·환금성 제한'),
        ('202', '폐열 회수 모듈 2호', 15000, 750, 30, 750, '시운전 지연·원자재 가격 변동'),
        ('404', 'AI 스마트팜 컨테이너 1호', 10000, 500, 40, 500, '수율 편차·운영비 증가')
    ) AS products(code, title, units, sub_limit, share, judge_units, risk) LOOP
        offering := format('ad%s0001-0000-4000-8000-000000000%s', namespace, item.code)::UUID;
        security := format('ad%s0002-0000-4000-8000-000000000%s', namespace, item.code)::UUID;
        company := format('ad%s0003-0000-4000-8000-000000000%s', namespace, item.code)::UUID;
        project := format('ad%s0004-0000-4000-8000-000000000%s', namespace, item.code)::UUID;
        review := md5(prefix || ':' || item.code || ':review')::UUID;
        application := md5(prefix || ':' || item.code || ':application')::UUID;
        filing := md5(prefix || ':' || item.code || ':filing')::UUID;
        filing_key := format('demo/tour/%s/WO%s/filing.pdf', bundle, item.code);
        disclosure_key := format('demo/tour/%s/WO%s/disclosure.pdf', bundle, item.code);

        INSERT INTO broker.project_reviews (id, external_project_id, company_id, status, received_at)
        VALUES (review, project, company, 'APPROVED', seed_at - interval '60 days');
        INSERT INTO broker.issuance_applications (id, review_id, desired_quantity, desired_unit_price, status)
        VALUES (application, review, item.units, 10000, 'APPROVED');
        INSERT INTO broker.investment_contracts (id, application_id, version, terms_ref, terms, accepted_at, status, accepted_by)
        VALUES (md5(prefix || ':' || item.code || ':contract')::UUID, application, 1,
                format('DEMO-%s-WO%s', upper(bundle), item.code),
                format('분배 대상 사업 이익의 %s%%를 투자자에게 배분합니다.', item.share),
                seed_at - interval '60 days', 'ACCEPTED', staff);
        INSERT INTO broker.offerings (
            id, application_id, title, risk_summary, target_quantity, unit_price,
            subscription_limit, margin_rate_bps, opens_at, closes_at, status, version,
            disclosure_version, disclosure_ref, disclosure_registered_at, published_at
        ) VALUES (
            offering, application, item.title, item.risk, item.units, 10000, item.sub_limit, 10000,
            CASE WHEN item.code = '101' THEN seed_at - interval '1 hour' ELSE seed_at - interval '50 days' END,
            CASE WHEN item.code = '101' THEN closes ELSE seed_at - interval '40 days' END,
            CASE WHEN item.code = '101' THEN 'FILING_APPROVED' ELSE 'COMPLETED' END,
            1, 1, disclosure_key, seed_at - interval '60 days',
            CASE WHEN item.code <> '101' THEN seed_at - interval '50 days' END
        );
        INSERT INTO broker.offering_filings (id, offering_id, external_reference, decision, effective_at, submitted_at, document_ref)
        VALUES (filing, offering, format('DEMO-%s-WO%s', upper(bundle), item.code), 'APPROVED',
                seed_at - interval '60 days', seed_at - interval '60 days', filing_key);
        INSERT INTO broker.offering_filing_attachments (filing_id, document_type, document_ref)
        VALUES (filing, 'FILING', filing_key), (filing, 'DISCLOSURE', disclosure_key);

        IF item.code IN ('202', '404') THEN
            INSERT INTO broker.securities (id, offering_id, security_code, name, fee_rate_bps, lifecycle_status, trading_status, trading_opened_at)
            VALUES (security, offering, format('DEMO-%s-WO%s', upper(bundle), item.code), item.title, 20, 'ISSUED',
                    CASE WHEN item.code = '202' THEN 'OPEN' ELSE 'CLOSED' END, seed_at - interval '39 days');
            INSERT INTO broker.positions (account_id, security_id, confirmed_quantity)
            VALUES (account, security, item.judge_units), (reserve_account, security, item.units - item.judge_units);
        END IF;

        IF item.code = '404' THEN
            report := format('ad%s0005-0000-4000-8000-000000000404', namespace)::UUID;
            snapshot := format('ad%s0006-0000-4000-8000-000000000404', namespace)::UUID;
            round := format('ad%s0007-0000-4000-8000-000000000404', namespace)::UUID;

            INSERT INTO broker.performance_reports (
                id, external_project_id, security_id, period_start, period_end, review_status, summary, submitted_at
            ) VALUES (report, project, security, current_date - 365, current_date - 1, 'APPROVED',
                      '사업 종료 시연용 실적 보고서', seed_at - interval '1 day');
            INSERT INTO broker.ledger_snapshots (id, security_id, block_hash, block_number, ledger_version, total_supply, created_at)
            VALUES (snapshot, security, '0x' || repeat(md5(prefix || ':snapshot'), 2), 0, 0, item.units, seed_at);
            INSERT INTO broker.snapshot_balances (snapshot_id, account_id, chain_quantity, ledger_quantity, pending_db_delta)
            SELECT snapshot, account_id, confirmed_quantity, confirmed_quantity, 0
            FROM broker.positions WHERE security_id = security;
            INSERT INTO broker.distribution_rounds (
                id, security_id, report_id, snapshot_id, record_at, timezone, distributable_amount,
                investor_share_bps, status, version, confirmed_at
            ) VALUES (round, security, report, snapshot, seed_at, 'Asia/Seoul', 100000000,
                      item.share * 100, 'CONFIRMED', 1, seed_at);
            INSERT INTO broker.distribution_lines (round_id, account_id, eligible_quantity, payable_amount)
            SELECT round, account_id, ledger_quantity,
                   trunc(100000000::numeric * item.share * ledger_quantity / (100 * item.units))
            FROM broker.snapshot_balances WHERE snapshot_id = snapshot;
            INSERT INTO broker.payout_requests (id, round_id, requested_by, status, requested_at)
            VALUES (md5(prefix || ':payout')::UUID, round, company, 'REQUESTED', seed_at);
        END IF;
    END LOOP;
END
$$;

SELECT current_setting('tour.bundle') AS bundle,
       '/broker/offerings?id=' || o.id || '&guide=wo101' AS guide_path,
       o.status AS offering_status, o.closes_at,
       '/broker/distribution-payouts?id=' || d.id || '&guide=wo404' AS payout_path,
       d.status AS payout_round_status
FROM broker.offerings o
JOIN broker.distribution_rounds d ON d.id = format('ad%s0007-0000-4000-8000-000000000404',
    CASE current_setting('tour.bundle') WHEN 'rehearsal' THEN '11' ELSE '12' END)::UUID
WHERE o.id = format('ad%s0001-0000-4000-8000-000000000101',
    CASE current_setting('tour.bundle') WHEN 'rehearsal' THEN '11' ELSE '12' END)::UUID;

COMMIT;
