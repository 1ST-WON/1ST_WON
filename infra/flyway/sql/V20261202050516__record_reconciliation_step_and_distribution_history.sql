-- record_reconciliation_step_and_distribution_history

ALTER TABLE broker.rights_ledger_entries
    DROP CONSTRAINT rights_ledger_entries_check,
    DROP CONSTRAINT rights_ledger_entries_entry_type_check,
    DROP CONSTRAINT rights_ledger_entries_operation_id_account_id_entry_type_key,
    ADD CONSTRAINT ck_rights_entry_quantity CHECK (
        (entry_type IN ('BUY','ISSUE') AND signed_quantity > 0) OR
        (entry_type IN ('SELL','BURN') AND signed_quantity < 0) OR
        (entry_type = 'CORRECTION' AND signed_quantity <> 0)
    );

CREATE UNIQUE INDEX uk_rights_business_entry ON broker.rights_ledger_entries (operation_id, account_id, entry_type)
    WHERE entry_type <> 'CORRECTION';

ALTER TABLE broker.reconciliation_actions
    ADD COLUMN original_entry_id UUID REFERENCES broker.rights_ledger_entries (id),
    ADD COLUMN approved_delta NUMERIC(78,0),
    ADD COLUMN approval_id UUID UNIQUE REFERENCES broker.reconciliation_actions (id),
    ADD COLUMN result_entry_id UUID UNIQUE REFERENCES broker.rights_ledger_entries (id),
    ADD CHECK (
        CASE action
            WHEN 'CORRECTION_APPROVED' THEN original_entry_id IS NOT NULL
                AND approved_delta IS NOT NULL AND approved_delta <> 0
                AND approval_id IS NULL AND result_entry_id IS NULL AND btrim(reason) <> ''
            WHEN 'CORRECTION_APPLIED' THEN approval_id IS NOT NULL AND result_entry_id IS NOT NULL
                AND original_entry_id IS NULL AND approved_delta IS NULL AND btrim(reason) <> ''
            ELSE original_entry_id IS NULL AND approved_delta IS NULL
                AND approval_id IS NULL AND result_entry_id IS NULL
        END
    );

CREATE FUNCTION broker.validate_entry_correction() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.action = 'CORRECTION_APPROVED' AND NOT EXISTS (
        SELECT 1 FROM broker.reconciliation_cases c
        JOIN broker.rights_ledger_entries e ON e.operation_id = c.operation_id
        WHERE c.id = NEW.case_id AND e.id = NEW.original_entry_id
    ) THEN
        RAISE EXCEPTION 'Original entry must belong to the case operation' USING ERRCODE = '23514';
    ELSIF NEW.action = 'CORRECTION_APPLIED' AND NOT EXISTS (
        SELECT 1 FROM broker.reconciliation_actions a
        JOIN broker.rights_ledger_entries original ON original.id = a.original_entry_id
        JOIN broker.rights_ledger_entries result ON result.id = NEW.result_entry_id
        WHERE a.id = NEW.approval_id AND a.case_id = NEW.case_id
          AND a.action = 'CORRECTION_APPROVED' AND result.id <> original.id
          AND result.account_id = original.account_id AND result.security_id = original.security_id
          AND result.entry_type = 'CORRECTION' AND result.operation_id = original.operation_id
          AND result.signed_quantity = a.approved_delta AND result.ledger_version > original.ledger_version
    ) THEN
        RAISE EXCEPTION 'Result entry must match the approved correction' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER validate_entry_correction BEFORE INSERT ON broker.reconciliation_actions
FOR EACH ROW EXECUTE FUNCTION broker.validate_entry_correction();

CREATE FUNCTION broker.require_applied_correction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM broker.reconciliation_actions WHERE result_entry_id = NEW.id
    ) THEN
        RAISE EXCEPTION 'Correction entry requires an applied approval' USING ERRCODE = '23514';
    END IF;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER require_applied_correction AFTER INSERT ON broker.rights_ledger_entries
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.entry_type = 'CORRECTION')
EXECUTE FUNCTION broker.require_applied_correction();

CREATE TABLE broker.chain_operation_step_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    step_id UUID NOT NULL REFERENCES broker.chain_operation_steps (id),
    event_type TEXT NOT NULL CHECK (event_type IN ('FAILED','RECOVERED','HANDED_OFF')),
    failure_code TEXT,
    actor_id BIGINT REFERENCES broker.users (id),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CHECK ((event_type = 'FAILED') = (failure_code IS NOT NULL)),
    CHECK (btrim(failure_code) <> ''),
    CHECK (event_type <> 'HANDED_OFF' OR actor_id IS NOT NULL)
);

CREATE INDEX ix_step_events_history ON broker.chain_operation_step_events (step_id, occurred_at);

CREATE TABLE broker.distribution_round_holds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    round_id UUID NOT NULL REFERENCES broker.distribution_rounds (id),
    reason_code TEXT NOT NULL CHECK (btrim(reason_code) <> ''),
    held_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    resolved_at TIMESTAMPTZ,
    resolved_by BIGINT REFERENCES broker.users (id),
    resolution TEXT CHECK (resolution IN ('RESUMED','CLOSED')),
    resolution_reason TEXT CHECK (btrim(resolution_reason) <> ''),
    CHECK (num_nonnulls(resolved_at, resolved_by, resolution, resolution_reason) IN (0,4)),
    CHECK (resolved_at >= held_at)
);

CREATE UNIQUE INDEX uk_round_active_hold ON broker.distribution_round_holds (round_id)
    WHERE resolved_at IS NULL;

CREATE FUNCTION broker.guard_hold_resolution() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.resolved_at IS NOT NULL OR NEW.resolved_at IS NULL THEN
        RAISE EXCEPTION 'Only an open hold can be resolved once' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER guard_hold_resolution BEFORE UPDATE ON broker.distribution_round_holds
FOR EACH ROW EXECUTE FUNCTION broker.guard_hold_resolution();

GRANT SELECT, INSERT ON broker.chain_operation_step_events TO "${broker_db_user}";
GRANT SELECT, INSERT (id, round_id, reason_code, held_at),
    UPDATE (resolved_at, resolved_by, resolution, resolution_reason)
    ON broker.distribution_round_holds TO "${broker_db_user}";
