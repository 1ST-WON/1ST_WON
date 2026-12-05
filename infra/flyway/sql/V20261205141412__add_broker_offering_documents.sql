ALTER TABLE broker.offering_filings
    ADD COLUMN submitted_at TIMESTAMPTZ,
    ADD COLUMN document_ref TEXT UNIQUE;

ALTER TABLE broker.offerings
    ADD COLUMN disclosure_registered_at TIMESTAMPTZ;
