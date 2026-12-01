-- create_issuer_companies_and_projects

CREATE TABLE issuer.companies (
    id UUID DEFAULT gen_random_uuid(),
    business_number TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    UNIQUE (business_number),
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

CREATE TABLE issuer.company_members (
    company_id UUID REFERENCES issuer.companies (id),
    user_id BIGINT REFERENCES issuer.users (id),
    role TEXT NOT NULL,
    PRIMARY KEY (company_id, user_id)
);

CREATE TABLE issuer.company_documents (
    id UUID DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES issuer.companies (id),
    document_type TEXT NOT NULL,
    version INT NOT NULL DEFAULT 0,
    object_ref TEXT NOT NULL,
    checksum TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    uploaded_by BIGINT NOT NULL REFERENCES issuer.users (id),
    PRIMARY KEY (id),
    CHECK (version >= 0),
    CHECK (checksum ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE issuer.projects (
    id UUID DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES issuer.companies (id),
    name TEXT NOT NULL,
    summary TEXT NOT NULL,
    funding_purpose TEXT NOT NULL,
    business_cost NUMERIC(19,0) NOT NULL,
    status TEXT NOT NULL DEFAULT 'DRAFT',
    PRIMARY KEY (id),
    CHECK (business_cost BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SUPPLEMENT_REQUIRED', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'COMPLETED'))
);

CREATE TABLE issuer.project_documents (
    id UUID DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES issuer.projects (id),
    document_type TEXT NOT NULL,
    version INT NOT NULL DEFAULT 0,
    object_ref TEXT NOT NULL,
    checksum TEXT NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    uploaded_by BIGINT NOT NULL REFERENCES issuer.users (id),
    PRIMARY KEY (id),
    CHECK (version >= 0),
    CHECK (checksum ~ '^(0x)?[0-9a-f]{64}$')
);

CREATE TABLE issuer.performance_reports (
    id UUID DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES issuer.projects (id),
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    summary TEXT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id),
    CHECK (period_end >= period_start)
);

CREATE TABLE issuer.report_documents (
    report_id UUID REFERENCES issuer.performance_reports (id),
    document_id UUID REFERENCES issuer.project_documents (id),
    PRIMARY KEY (report_id, document_id)
);

CREATE INDEX ix_company_documents_company_id
    ON issuer.company_documents (company_id);

CREATE INDEX ix_company_documents_uploaded_by
    ON issuer.company_documents (uploaded_by);

CREATE INDEX ix_projects_company_id
    ON issuer.projects (company_id);

CREATE INDEX ix_project_documents_project_id
    ON issuer.project_documents (project_id);

CREATE INDEX ix_project_documents_uploaded_by
    ON issuer.project_documents (uploaded_by);

CREATE INDEX ix_performance_reports_project_id
    ON issuer.performance_reports (project_id);

GRANT SELECT, INSERT, UPDATE ON
    issuer.companies,
    issuer.company_members,
    issuer.projects,
    issuer.performance_reports
TO "${issuer_db_user}";

GRANT SELECT, INSERT ON
    issuer.company_documents,
    issuer.project_documents,
    issuer.report_documents
TO "${issuer_db_user}";
