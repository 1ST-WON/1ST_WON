ALTER TABLE broker.issuance_applications
    DROP CONSTRAINT issuance_applications_status_check,
    ADD CONSTRAINT issuance_applications_status_check
        CHECK (status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED'));

ALTER TABLE broker.investment_contracts
    DROP CONSTRAINT investment_contracts_status_check,
    ADD CONSTRAINT investment_contracts_status_check
        CHECK (status IN ('PROPOSED', 'ACCEPTED', 'SUPERSEDED', 'REJECTED')),
    ADD COLUMN rejected_by BIGINT,
    ADD COLUMN rejected_at TIMESTAMPTZ,
    ADD COLUMN rejection_reason VARCHAR(500),
    ADD CONSTRAINT investment_contracts_rejection_check
        CHECK (status <> 'REJECTED' OR
            (rejected_by IS NOT NULL AND rejected_by > 0 AND rejected_at IS NOT NULL));
