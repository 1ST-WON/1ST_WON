ALTER TABLE mts.users
    ADD COLUMN name TEXT,
    ADD COLUMN created_at TIMESTAMPTZ;

ALTER TABLE mts.users
    ALTER COLUMN created_at SET DEFAULT now(),
    ALTER COLUMN role SET DEFAULT 'INVESTOR',
    ALTER COLUMN status SET DEFAULT 'ACTIVE',
    DROP CONSTRAINT ck_users_status;

ALTER TABLE mts.users
    ADD CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED'));

ALTER TABLE broker.chain_operation_steps
    ADD COLUMN failure_code TEXT;
