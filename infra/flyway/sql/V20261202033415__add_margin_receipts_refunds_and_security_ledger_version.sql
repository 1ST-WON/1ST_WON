-- add_margin_receipts_refunds_and_security_ledger_version

CREATE TABLE broker.margin_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id UUID NOT NULL REFERENCES broker.subscriptions (id),
    receipt_reference TEXT NOT NULL UNIQUE CHECK (btrim(receipt_reference) <> ''),
    received_amount NUMERIC(19,0) NOT NULL CHECK (received_amount > 0),
    refunded_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    received_at TIMESTAMPTZ NOT NULL,
    CHECK (refunded_amount BETWEEN 0 AND received_amount)
);

CREATE INDEX ix_margin_receipts_subscription_id ON broker.margin_receipts (subscription_id);

CREATE TABLE broker.margin_refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    receipt_id UUID NOT NULL REFERENCES broker.margin_receipts (id),
    refund_reference TEXT NOT NULL UNIQUE CHECK (btrim(refund_reference) <> ''),
    amount NUMERIC(19,0) NOT NULL CHECK (amount > 0),
    refunded_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX ix_margin_refunds_receipt_id ON broker.margin_refunds (receipt_id);

-- 같은 수납 건에 대한 동시 부분 환불도 원 수납액 안에서만 확정한다.
CREATE FUNCTION broker.apply_margin_refund() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    UPDATE broker.margin_receipts
       SET refunded_amount = refunded_amount + NEW.amount
     WHERE id = NEW.receipt_id
       AND received_amount - refunded_amount >= NEW.amount;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Refund exceeds available margin receipt amount'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION broker.apply_margin_refund() FROM PUBLIC;
CREATE TRIGGER apply_margin_refund_after_insert
AFTER INSERT ON broker.margin_refunds
FOR EACH ROW EXECUTE FUNCTION broker.apply_margin_refund();

GRANT SELECT, INSERT (id, subscription_id, receipt_reference, received_amount, received_at)
    ON broker.margin_receipts TO "${broker_db_user}";
GRANT SELECT, INSERT ON broker.margin_refunds TO "${broker_db_user}";

ALTER TABLE broker.securities
    ADD COLUMN ledger_version BIGINT NOT NULL DEFAULT 0 CHECK (ledger_version >= 0);

LOCK TABLE broker.positions, broker.rights_ledger_entries, broker.ledger_snapshots
    IN SHARE ROW EXCLUSIVE MODE;

-- 기존 업무 버전이 있는 종목은 그 최댓값부터 이어간다.
WITH stored_versions AS (
    SELECT security_id, ledger_version FROM broker.positions
    UNION ALL
    SELECT security_id, ledger_version FROM broker.rights_ledger_entries
    UNION ALL
    SELECT security_id, ledger_version FROM broker.ledger_snapshots
), latest AS (
    SELECT security_id, max(ledger_version) AS ledger_version
    FROM stored_versions
    GROUP BY security_id
)
UPDATE broker.securities AS security
SET ledger_version = latest.ledger_version
FROM latest
WHERE security.id = latest.security_id AND latest.ledger_version > 0;

ALTER TABLE broker.rights_ledger_entries ALTER COLUMN ledger_version DROP DEFAULT;
ALTER TABLE broker.ledger_snapshots ALTER COLUMN ledger_version DROP DEFAULT;
