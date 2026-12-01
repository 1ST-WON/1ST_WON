-- create_service_integration_tables

CREATE TABLE issuer.idempotency_records (
    id UUID DEFAULT gen_random_uuid(),
    actor_id TEXT NOT NULL,
    route TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    resource_id TEXT,
    response_code INT,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (actor_id, route, key),
    CHECK (response_code BETWEEN 100 AND 599),
    CHECK (request_hash ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE broker.idempotency_records (
    id UUID DEFAULT gen_random_uuid(),
    actor_id TEXT NOT NULL,
    route TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    resource_id TEXT,
    response_code INT,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (actor_id, route, key),
    CHECK (response_code BETWEEN 100 AND 599),
    CHECK (request_hash ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE mts.idempotency_records (
    id UUID DEFAULT gen_random_uuid(),
    actor_id TEXT NOT NULL,
    route TEXT NOT NULL,
    key TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    resource_id TEXT,
    response_code INT,
    response_body JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    UNIQUE (actor_id, route, key),
    CHECK (response_code BETWEEN 100 AND 599),
    CHECK (request_hash ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE issuer.integration_outboxes (
    id UUID DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK ((status = 'DELIVERED') = (delivered_at IS NOT NULL)),
    CHECK (status IN ('PENDING', 'DELIVERED'))
);

CREATE TABLE broker.integration_outboxes (
    id UUID DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK ((status = 'DELIVERED') = (delivered_at IS NOT NULL)),
    CHECK (status IN ('PENDING', 'DELIVERED'))
);

CREATE TABLE mts.integration_outboxes (
    id UUID DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    payload JSONB NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK ((status = 'DELIVERED') = (delivered_at IS NOT NULL)),
    CHECK (status IN ('PENDING', 'DELIVERED'))
);

CREATE TABLE issuer.integration_inboxes (
    source_service TEXT,
    event_id UUID,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (source_service, event_id)
);

CREATE TABLE broker.integration_inboxes (
    source_service TEXT,
    event_id UUID,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (source_service, event_id)
);

GRANT SELECT, INSERT, UPDATE ON
    issuer.idempotency_records,
    issuer.integration_outboxes
TO "${issuer_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    broker.idempotency_records,
    broker.integration_outboxes
TO "${broker_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    mts.idempotency_records,
    mts.integration_outboxes
TO "${mts_db_user}";

GRANT SELECT, INSERT ON
    issuer.integration_inboxes
TO "${issuer_db_user}";

GRANT SELECT, INSERT ON
    broker.integration_inboxes
TO "${broker_db_user}";
