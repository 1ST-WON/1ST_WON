-- record_snapshot_creation_and_validate_cursor_chain

ALTER TABLE broker.ledger_snapshots ADD COLUMN created_at TIMESTAMPTZ;

ALTER TABLE broker.ledger_snapshots
    ALTER COLUMN created_at SET DEFAULT clock_timestamp(),
    ADD CONSTRAINT ck_snapshot_creation_time CHECK (created_at IS NOT NULL) NOT VALID;

ALTER TABLE broker.chain_poll_cursors
    ADD CONSTRAINT ck_chain_poll_cursors_positive_chain_id CHECK (chain_id > 0);
