DO $$
DECLARE
    security UUID := '92000000-0000-4000-8000-000000000010';
    account UUID := '92000000-0000-4000-8000-000000000006';
    hash TEXT := '0x' || repeat('8',64);
    worker BIGINT;
    op UUID;
    step UUID;
    snap UUID;
    incident UUID;
    original UUID;
    result UUID;
    approval UUID;
    report UUID;
    round_key UUID;
    hold_key UUID;
BEGIN
    INSERT INTO broker.users (login_id,role,status) VALUES ('history-test','STAFF','ACTIVE') RETURNING id INTO worker;
    INSERT INTO broker.chain_operations (security_id,operation_type,business_id,work_key,payload_hash,chain_id)
        VALUES (security,'EXECUTION',gen_random_uuid(),hash,hash,11155111) RETURNING id INTO op;
    INSERT INTO broker.chain_operation_steps (operation_id,step_type,sequence)
        VALUES (op,'TRANSFER',1) RETURNING id INTO step;
    INSERT INTO broker.chain_operation_step_events (step_id,event_type,failure_code)
        VALUES (step,'FAILED','NONCE_LOOKUP'), (step,'FAILED','DRAFT_FAILED'), (step,'RECOVERED',NULL);
    IF (SELECT count(*) FROM broker.chain_operation_step_events WHERE step_id=step) <> 3 THEN
        RAISE EXCEPTION 'Recovery lost earlier failures';
    END IF;
    BEGIN
        INSERT INTO broker.chain_operation_step_events (step_id,event_type) VALUES (step,'FAILED');
        RAISE EXCEPTION 'Missing failure code accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO broker.ledger_snapshots (security_id,block_hash,block_number,ledger_version,total_supply)
        VALUES (security,hash,1,2,0) RETURNING id INTO snap;
    INSERT INTO broker.reconciliation_cases (operation_id,snapshot_id,difference_code,mismatch_details)
        VALUES (op,snap,'QUANTITY','{}') RETURNING id INTO incident;
    INSERT INTO broker.rights_ledger_entries (account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
        VALUES (account,security,op,hash,0,4,1,'BUY') RETURNING id INTO original;
    INSERT INTO broker.rights_ledger_entries (account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
        VALUES (account,security,op,hash,1,-1,2,'CORRECTION') RETURNING id INTO result;
    INSERT INTO broker.reconciliation_actions (case_id,actor_id,action,reason,original_entry_id,approved_delta)
        VALUES (incident,worker,'CORRECTION_APPROVED','quantity reconciliation',original,-1) RETURNING id INTO approval;
    BEGIN
        INSERT INTO broker.reconciliation_actions (case_id,actor_id,action,reason,approval_id,result_entry_id)
            VALUES (incident,worker,'CORRECTION_APPLIED','wrong result',approval,original);
        RAISE EXCEPTION 'Original entry accepted as correction';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO broker.reconciliation_actions (case_id,actor_id,action,reason,approval_id,result_entry_id)
        VALUES (incident,worker,'CORRECTION_APPLIED','ledger posted',approval,result);
    SET CONSTRAINTS ALL IMMEDIATE;
    BEGIN
        INSERT INTO broker.reconciliation_actions (case_id,actor_id,action,reason,approval_id,result_entry_id)
            VALUES (incident,worker,'CORRECTION_APPLIED','duplicate',approval,result);
        RAISE EXCEPTION 'Approval reused';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    INSERT INTO broker.performance_reports (external_project_id,period_start,period_end,summary,submitted_at)
        VALUES (gen_random_uuid(),current_date,current_date,'history test',now()) RETURNING id INTO report;
    INSERT INTO broker.distribution_rounds (security_id,report_id,snapshot_id,record_at,timezone,distributable_amount,investor_share_bps)
        VALUES (security,report,snap,now(),'UTC',0,0) RETURNING id INTO round_key;
    INSERT INTO broker.distribution_round_holds (round_id,reason_code)
        VALUES (round_key,'ZERO_ELIGIBLE_QUANTITY') RETURNING id INTO hold_key;
    BEGIN
        INSERT INTO broker.distribution_round_holds (round_id,reason_code) VALUES (round_key,'second');
        RAISE EXCEPTION 'Multiple unresolved holds accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    UPDATE broker.distribution_round_holds SET resolved_at=clock_timestamp(),resolved_by=worker,
        resolution='RESUMED',resolution_reason='eligibility reviewed' WHERE id=hold_key;
    INSERT INTO broker.distribution_round_holds (round_id,reason_code) VALUES (round_key,'ZERO_ELIGIBLE_QUANTITY');
    BEGIN
        UPDATE broker.distribution_round_holds SET resolution_reason='overwrite' WHERE id=hold_key;
        RAISE EXCEPTION 'Closed history overwritten';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$$;
