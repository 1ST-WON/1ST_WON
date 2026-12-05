-- add_broker_project_review_pending_status
-- 직원이 낸 결정은 Issuer에 반영된 뒤에야 심사 상태가 바뀐다. 반영 전까지 결정을 여기에 둔다.
ALTER TABLE broker.project_reviews
    ADD COLUMN pending_status TEXT
    CHECK (pending_status IN ('SUPPLEMENT_REQUIRED', 'APPROVED', 'REJECTED'));
