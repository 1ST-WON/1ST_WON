-- add_broker_investment_contract_documents
CREATE TABLE broker.investment_contract_documents (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL REFERENCES broker.issuance_applications (id),
    object_ref TEXT NOT NULL UNIQUE,
    UNIQUE (application_id, id)
);

ALTER TABLE broker.investment_contracts
    ADD COLUMN contract_document_id UUID,
    ADD CONSTRAINT fk_investment_contract_application_document
        FOREIGN KEY (application_id, contract_document_id)
        REFERENCES broker.investment_contract_documents (application_id, id);

GRANT SELECT, INSERT ON broker.investment_contract_documents TO "${broker_db_user}";
