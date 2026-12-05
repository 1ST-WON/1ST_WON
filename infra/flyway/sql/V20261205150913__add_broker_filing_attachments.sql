CREATE TABLE broker.offering_filing_attachments (
    filing_id UUID NOT NULL REFERENCES broker.offering_filings(id),
    document_type TEXT NOT NULL CHECK (document_type IN ('FILING', 'DISCLOSURE', 'IP_VALUATION')),
    document_ref TEXT NOT NULL UNIQUE,
    PRIMARY KEY (filing_id, document_type)
);

GRANT SELECT, INSERT ON broker.offering_filing_attachments TO "${broker_db_user}";
