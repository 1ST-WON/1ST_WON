ALTER TABLE broker.performance_reports
    ADD COLUMN company_id UUID,
    ADD COLUMN security_id UUID REFERENCES broker.securities(id),
    ADD COLUMN decided_at TIMESTAMPTZ,
    ADD COLUMN decided_by BIGINT REFERENCES broker.users(id);

ALTER TABLE broker.report_document_refs ADD COLUMN document_type TEXT;

CREATE INDEX ix_performance_reports_submitted
    ON broker.performance_reports (submitted_at DESC, id);
