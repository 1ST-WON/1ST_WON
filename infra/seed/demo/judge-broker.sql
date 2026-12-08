BEGIN;
DO $$
DECLARE
    item RECORD;
    prefix TEXT := '1st-won-judge-demo';
    o_id UUID;
    s_id UUID;
    p_id UUID;
    r_id UUID;
    a_id UUID;
    f_id UUID;
    run_id UUID;
    report_id UUID;
    seed_snapshot_id UUID;
    filing TEXT;
    disclosure TEXT;
    since TIMESTAMPTZ;
    until TIMESTAMPTZ;
BEGIN
    IF current_database() <> 'won_judge_demo' THEN
        RAISE EXCEPTION 'This catalog seed requires won_judge_demo';
    END IF;

    FOR item IN SELECT * FROM (VALUES
        ('101','WattON Biz 1.0',10000,500,40,'FILING_APPROVED','판매 미달·양산 지연·환금성 제한'),
        ('202','폐열 회수 모듈 2호',15000,750,30,'COMPLETED','시운전 성능 미달·제작비 증가·대금 회수 지연'),
        ('404','AI 스마트팜 컨테이너 1호',10000,500,40,'COMPLETED','재배 수율 편차·설치 지연·전력 요금 상승')
    ) AS product(code,title,units,limit_units,share,phase,risk) LOOP
        o_id := ('ad010000-0000-4000-8000-000000000' || item.code)::UUID;
        s_id := ('ad020000-0000-4000-8000-000000000' || item.code)::UUID;
        p_id := ('ad040000-0000-4000-8000-000000000' || item.code)::UUID;
        r_id := md5(prefix || item.code || 'review')::UUID;
        a_id := md5(prefix || item.code || 'application')::UUID;
        f_id := md5(prefix || item.code || 'filing')::UUID;
        filing := 'demo/judge/WO' || item.code || '/filing.pdf';
        disclosure := 'demo/judge/WO' || item.code || '/disclosure.pdf';
        since := now() - CASE WHEN item.code = '101' THEN interval '1 hour' ELSE interval '50 days' END;
        until := now() + CASE WHEN item.code = '101' THEN interval '4 days' ELSE interval '-40 days' END;

        INSERT INTO broker.project_reviews(id,external_project_id,company_id,status,received_at)
        VALUES(r_id,p_id,('ad030000-0000-4000-8000-000000000' || item.code)::UUID,'APPROVED',since)
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.issuance_applications(id,review_id,desired_quantity,desired_unit_price,status)
        VALUES(a_id,r_id,item.units,10000,'APPROVED') ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.investment_contracts(id,application_id,version,terms_ref,terms,accepted_at,status,accepted_by)
        VALUES(md5(prefix || item.code || 'contract')::UUID,a_id,1,'DEMO-WO' || item.code,
            format('분배 대상 사업 이익의 %s%%를 투자자에게 배분합니다.',item.share),since,'ACCEPTED',1)
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.offerings(id,application_id,title,risk_summary,target_quantity,unit_price,
            subscription_limit,margin_rate_bps,opens_at,closes_at,status,version,disclosure_version,
            disclosure_ref,disclosure_registered_at,published_at)
        VALUES(o_id,a_id,item.title,item.risk,item.units,10000,item.limit_units,10000,since,until,
            item.phase,1,1,disclosure,since, CASE WHEN item.code = '101' THEN NULL ELSE since END)
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.offering_filings(id,offering_id,external_reference,decision,effective_at,submitted_at,document_ref)
        VALUES(f_id,o_id,'DEMO-WO' || item.code,'APPROVED',since,since,filing) ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.offering_filing_attachments(filing_id,document_type,document_ref)
        VALUES(f_id,'FILING',filing),(f_id,'DISCLOSURE',disclosure)
        ON CONFLICT (filing_id,document_type) DO NOTHING;

        IF item.code <> '101' THEN
            INSERT INTO broker.securities(id,offering_id,security_code,name,fee_rate_bps,lifecycle_status,
                trading_status,trading_opened_at)
            VALUES(s_id,o_id,'DEMO-WO' || item.code,item.title,20,'ISSUED',
                CASE WHEN item.code = '202' THEN 'OPEN' ELSE 'CLOSED' END,until + interval '1 day')
            ON CONFLICT (id) DO NOTHING;

            run_id := md5(prefix || item.code || 'allocation')::UUID;
            INSERT INTO broker.allocation_runs(id,offering_id,valid_total,allocated_total,status)
            VALUES(run_id,o_id,item.units,item.units,'CONFIRMED') ON CONFLICT (id) DO NOTHING;

            INSERT INTO broker.payment_reconciliation_runs(id,allocation_run_id,valid_paid_quantity,refunded_amount,status,completed_at)
            VALUES(md5(prefix || item.code || 'payment')::UUID,run_id,item.units,0,'CONFIRMED',until)
            ON CONFLICT (id) DO NOTHING;
        END IF;
    END LOOP;

    report_id := 'ad050000-0000-4000-8000-000000000404';
    INSERT INTO broker.performance_reports(id,external_project_id,security_id,period_start,period_end,review_status,summary,submitted_at)
    VALUES(report_id,'ad040000-0000-4000-8000-000000000404','ad020000-0000-4000-8000-000000000404',
        current_date-365,current_date-2,'APPROVED','시연용 사업 종료 보고. 분배 대상 사업 이익 1억 원.',now()-interval '1 day')
    ON CONFLICT (id) DO NOTHING;

    IF (SELECT count(*) FROM broker.securities_accounts account JOIN broker.investors investor
        ON investor.id=account.investor_id WHERE investor.mts_user_id BETWEEN 1 AND 20 AND account.status='ACTIVE'
        AND investor.status='ACTIVE') <> 20 THEN
        RAISE EXCEPTION 'Prepare 20 active demo accounts before adding the catalog';
    END IF;

    INSERT INTO broker.cash_balances(account_id,confirmed_amount)
    SELECT account.id,40000000 FROM broker.securities_accounts account JOIN broker.investors investor
        ON investor.id=account.investor_id WHERE investor.mts_user_id BETWEEN 1 AND 20
    ON CONFLICT (account_id) DO UPDATE SET confirmed_amount=EXCLUDED.confirmed_amount, version=broker.cash_balances.version+1
        WHERE broker.cash_balances.confirmed_amount=0 AND broker.cash_balances.reserved_amount=0
            AND NOT EXISTS(SELECT 1 FROM broker.cash_ledger_entries entry WHERE entry.account_id=EXCLUDED.account_id);

    INSERT INTO broker.cash_ledger_entries(id,account_id,source_type,source_id,entry_type,signed_amount)
    SELECT md5(prefix || account.id || 'cash')::UUID,account.id,'LOCAL_DEMO',
        md5(prefix || 'cash')::UUID,'DEPOSIT',40000000
    FROM broker.securities_accounts account JOIN broker.investors investor ON investor.id=account.investor_id
    WHERE investor.mts_user_id BETWEEN 1 AND 20
    ON CONFLICT (id) DO NOTHING;

    FOR item IN SELECT * FROM (VALUES ('202',750),('404',500)) product(code,units) LOOP
        o_id := ('ad010000-0000-4000-8000-000000000' || item.code)::UUID;
        s_id := ('ad020000-0000-4000-8000-000000000' || item.code)::UUID;
        run_id := md5(prefix || item.code || 'allocation')::UUID;
        since := (SELECT o.opens_at FROM broker.offerings o WHERE o.id=o_id);

        INSERT INTO broker.positions(account_id,security_id,confirmed_quantity)
        SELECT account.id,s_id,item.units FROM broker.securities_accounts account JOIN broker.investors investor
            ON investor.id=account.investor_id WHERE investor.mts_user_id BETWEEN 1 AND 20
        ON CONFLICT (account_id,security_id) DO NOTHING;

        INSERT INTO broker.disclosure_acks(id,account_id,offering_id,disclosure_version,acknowledged_at)
        SELECT md5(prefix || item.code || account.id || 'ack')::UUID,account.id,o_id,1,since
        FROM broker.securities_accounts account JOIN broker.investors investor
            ON investor.id=account.investor_id WHERE investor.mts_user_id BETWEEN 1 AND 20
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.subscriptions(id,account_id,offering_id,acknowledgment_id,quantity,required_margin,received_at,status)
        SELECT md5(prefix || item.code || ack.account_id || 'sub')::UUID,ack.account_id,
            o_id,ack.id,item.units,item.units*10000,since,'COMPLETED'
        FROM broker.disclosure_acks ack WHERE ack.offering_id=o_id
            AND ack.id=md5(prefix || item.code || ack.account_id || 'ack')::UUID
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.allocation_lines(id,allocation_run_id,subscription_id,allocated_quantity)
        SELECT md5(prefix || subscription.id || 'line')::UUID,run_id,subscription.id,item.units
        FROM broker.subscriptions subscription WHERE subscription.offering_id=o_id
            AND subscription.id=md5(prefix || item.code || subscription.account_id || 'sub')::UUID
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO broker.subscription_payments(id,allocation_run_id,allocation_line_id,valid_paid_quantity,paid_amount,refunded_amount,status)
        SELECT md5(prefix || line.id || 'paid')::UUID,run_id,line.id,item.units,item.units*10000,0,'PAID'
        FROM broker.allocation_lines line WHERE line.allocation_run_id=run_id
        ON CONFLICT (id) DO NOTHING;
    END LOOP;

    seed_snapshot_id := 'ad060000-0000-4000-8000-000000000404';
    INSERT INTO broker.ledger_snapshots(id,security_id,block_hash,block_number,ledger_version,total_supply,created_at)
    VALUES(seed_snapshot_id,'ad020000-0000-4000-8000-000000000404','0x'||repeat('d',64),0,0,10000,now()-interval '1 day')
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO broker.snapshot_balances(snapshot_id,account_id,chain_quantity,ledger_quantity,pending_db_delta)
    SELECT seed_snapshot_id,p.account_id,p.confirmed_quantity,p.confirmed_quantity,0 FROM broker.positions p
    WHERE p.security_id='ad020000-0000-4000-8000-000000000404'
    ON CONFLICT (snapshot_id,account_id) DO NOTHING;
END
$$;

SELECT id,title,status,published_at FROM broker.offerings ORDER BY id;
COMMIT;
