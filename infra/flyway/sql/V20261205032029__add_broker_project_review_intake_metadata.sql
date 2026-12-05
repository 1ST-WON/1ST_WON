-- add_broker_project_review_intake_metadata
ALTER TABLE broker.project_reviews
    ADD COLUMN company_id UUID,
    ADD COLUMN received_at TIMESTAMPTZ;

ALTER TABLE broker.review_document_refs
    ADD COLUMN document_type TEXT
    CHECK (document_type IN ('BUSINESS_PLAN', 'COST_ESTIMATE', 'CONTRACT', 'OTHER'));
