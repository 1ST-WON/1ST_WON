-- add_broker_project_review_supplements

ALTER TABLE broker.project_reviews
    ADD COLUMN status_sequence BIGINT NOT NULL DEFAULT 0 CHECK (status_sequence >= 0);

ALTER TABLE broker.review_actions
    ADD COLUMN missing_document_types JSONB;
