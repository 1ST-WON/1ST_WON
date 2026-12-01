-- create_broker_reviews_and_offerings

CREATE TABLE broker.company_decisions (
    id UUID DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL,
    decision TEXT NOT NULL,
    reason TEXT,
    decided_at TIMESTAMPTZ NOT NULL,
    staff_id BIGINT NOT NULL REFERENCES broker.users (id),
    evidence_ref TEXT,
    PRIMARY KEY (id),
    CHECK (decision IN ('APPROVED', 'REJECTED'))
);

CREATE TABLE broker.project_reviews (
    id UUID DEFAULT gen_random_uuid(),
    external_project_id UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'RECEIVED',
    PRIMARY KEY (id),
    CHECK (status IN ('RECEIVED', 'UNDER_REVIEW', 'SUPPLEMENT_REQUIRED', 'APPROVED', 'REJECTED'))
);

CREATE TABLE broker.review_actions (
    id UUID DEFAULT gen_random_uuid(),
    review_id UUID NOT NULL REFERENCES broker.project_reviews (id),
    staff_id BIGINT NOT NULL REFERENCES broker.users (id),
    action_type TEXT NOT NULL,
    reason TEXT,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CHECK (action_type IN ('SUBMIT', 'APPROVE', 'REJECT', 'REQUEST_SUPPLEMENT'))
);

CREATE TABLE broker.review_document_refs (
    review_id UUID REFERENCES broker.project_reviews (id),
    external_document_id UUID,
    version INT NOT NULL DEFAULT 0,
    object_ref TEXT NOT NULL,
    checksum TEXT NOT NULL,
    PRIMARY KEY (review_id, external_document_id),
    CHECK (version >= 0),
    CHECK (checksum ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE broker.valuations (
    id UUID DEFAULT gen_random_uuid(),
    review_id UUID NOT NULL REFERENCES broker.project_reviews (id),
    estimated_value NUMERIC(19,0) NOT NULL,
    outcome TEXT NOT NULL,
    summary TEXT NOT NULL,
    evaluated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id),
    CHECK (estimated_value BETWEEN 0 AND 9999999999999999999),
    CHECK (outcome IN ('APPROVED', 'REJECTED'))
);

CREATE TABLE broker.issuance_applications (
    id UUID DEFAULT gen_random_uuid(),
    review_id UUID NOT NULL REFERENCES broker.project_reviews (id),
    desired_quantity NUMERIC(78,0) NOT NULL,
    desired_unit_price NUMERIC(19,0) NOT NULL,
    status TEXT NOT NULL DEFAULT 'SUBMITTED',
    PRIMARY KEY (id),
    CHECK (desired_quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (desired_unit_price BETWEEN 1 AND 9999999999999999999),
    CHECK (status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'))
);

CREATE TABLE broker.investment_contracts (
    id UUID DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES broker.issuance_applications (id),
    version INT NOT NULL DEFAULT 0,
    terms_ref TEXT NOT NULL,
    accepted_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'PROPOSED',
    accepted_by BIGINT,
    PRIMARY KEY (id),
    UNIQUE (application_id, version),
    CHECK (status <> 'ACCEPTED' OR (accepted_at IS NOT NULL AND accepted_by IS NOT NULL)),
    CHECK (version >= 0),
    CHECK (status IN ('PROPOSED', 'ACCEPTED', 'SUPERSEDED'))
);

CREATE TABLE broker.offerings (
    id UUID DEFAULT gen_random_uuid(),
    application_id UUID NOT NULL REFERENCES broker.issuance_applications (id),
    target_quantity NUMERIC(78,0) NOT NULL,
    unit_price NUMERIC(19,0) NOT NULL,
    subscription_limit NUMERIC(78,0) NOT NULL,
    margin_rate_bps INT NOT NULL,
    opens_at TIMESTAMPTZ,
    closes_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    version BIGINT NOT NULL DEFAULT 0,
    published_at TIMESTAMPTZ,
    title TEXT NOT NULL,
    risk_summary TEXT,
    disclosure_version INT NOT NULL,
    disclosure_ref TEXT,
    PRIMARY KEY (id),
    CHECK (closes_at > opens_at),
    CHECK (target_quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (unit_price BETWEEN 1 AND 9999999999999999999),
    CHECK (subscription_limit BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (margin_rate_bps BETWEEN 0 AND 10000),
    CHECK (status IN ('DRAFT', 'FILING_PENDING', 'FILING_APPROVED', 'PUBLISHED', 'OPEN', 'CLOSED', 'ALLOCATED', 'PAYMENT_CONFIRMED', 'COMPLETED', 'CANCELLED')),
    CHECK (version >= 0),
    CHECK (disclosure_version >= 0)
);

CREATE TABLE broker.offering_filings (
    id UUID DEFAULT gen_random_uuid(),
    offering_id UUID NOT NULL REFERENCES broker.offerings (id),
    external_reference TEXT,
    decision TEXT,
    effective_at TIMESTAMPTZ,
    PRIMARY KEY (id),
    CHECK (decision IN ('APPROVED', 'REJECTED'))
);

CREATE TABLE broker.securities (
    id UUID DEFAULT gen_random_uuid(),
    offering_id UUID NOT NULL REFERENCES broker.offerings (id),
    lifecycle_status TEXT NOT NULL DEFAULT 'PREPARING',
    version BIGINT NOT NULL DEFAULT 0,
    security_code TEXT NOT NULL,
    name TEXT NOT NULL,
    trading_status TEXT NOT NULL DEFAULT 'NOT_OPEN',
    trading_opened_at TIMESTAMPTZ,
    fee_rate_bps INT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE (offering_id),
    UNIQUE (security_code),
    CHECK (trading_status <> 'OPEN' OR lifecycle_status = 'ISSUED'),
    CHECK (lifecycle_status IN ('PREPARING', 'READY_FOR_ISSUANCE', 'ISSUING', 'ISSUED', 'CLOSING', 'REDEEMING', 'EXTINGUISHED', 'CANCELLED')),
    CHECK (version >= 0),
    CHECK (trading_status IN ('NOT_OPEN', 'OPEN', 'SUSPENDED', 'CLOSED')),
    CHECK (fee_rate_bps BETWEEN 0 AND 10000)
);

CREATE INDEX ix_company_decisions_staff_id
    ON broker.company_decisions (staff_id);

CREATE INDEX ix_review_actions_review_id
    ON broker.review_actions (review_id);

CREATE INDEX ix_review_actions_staff_id
    ON broker.review_actions (staff_id);

CREATE INDEX ix_valuations_review_id
    ON broker.valuations (review_id);

CREATE INDEX ix_issuance_applications_review_id
    ON broker.issuance_applications (review_id);

CREATE INDEX ix_offerings_application_id
    ON broker.offerings (application_id);

CREATE INDEX ix_offering_filings_offering_id
    ON broker.offering_filings (offering_id);

GRANT SELECT, INSERT ON
    broker.company_decisions,
    broker.review_actions,
    broker.review_document_refs
TO "${broker_db_user}";

GRANT SELECT, INSERT, UPDATE ON
    broker.project_reviews,
    broker.valuations,
    broker.issuance_applications,
    broker.investment_contracts,
    broker.offerings,
    broker.offering_filings,
    broker.securities
TO "${broker_db_user}";
