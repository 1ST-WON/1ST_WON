\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
    IF current_database() <> 'won_showcase_local' THEN
        RAISE EXCEPTION 'This update requires the dedicated local won_showcase_local database';
    END IF;
END
$$;
SELECT pg_advisory_xact_lock(hashtextextended('1st-won:showcase:v1', 0));
\ir project_profiles.sql
CREATE TEMP TABLE evidence (
    bundle TEXT NOT NULL CHECK (bundle IN ('rehearsal', 'judging')),
    code TEXT NOT NULL,
    checksum TEXT NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
    PRIMARY KEY (bundle, code)
);
\copy evidence FROM 'evidence.tsv' WITH (FORMAT csv, DELIMITER E'\t', HEADER true)

CREATE TEMP TABLE profile_updates AS
SELECT p.*, b.label,
    CASE b.bundle WHEN 'rehearsal' THEN n.rehearsal ELSE n.judging END AS company_name,
    format('SHOW-%s-%s-%s', b.namespace, p.stage, p.code) AS company_reference,
    format('ad%s0003-0000-4000-8000-00000000%s%s', b.namespace, p.stage, p.code)::UUID AS company_id,
    format('ad%s0001-0000-4000-8000-00000000%s%s', b.namespace, p.stage, p.code)::UUID AS offering_id,
    md5(format('showcase:v1:%s:%s:%s:filing', b.bundle, p.stage, p.code))::UUID AS filing_id,
    format('demo/showcase/%s/WO%s/stage-%s/', b.bundle, p.code, p.stage) AS object_dir,
    format('ad%s0004-0000-4000-8000-00000000%s%s', b.namespace, p.stage, p.code)::UUID AS project_id,
    md5(format('showcase:v1:%s:%s:%s:document', b.bundle, p.stage, p.code))::UUID AS document_id,
    md5(format('showcase:v1:%s:%s:%s:review', b.bundle, p.stage, p.code))::UUID AS review_id,
    format('demo/showcase/%s/WO%s/stage-1/business-plan-v4.pdf', b.bundle, p.code) AS object_ref,
    e.checksum
FROM project_profiles p JOIN company_names n USING (stage, code) CROSS JOIN (VALUES ('21', 'rehearsal', '검수'), ('22', 'judging', '심사'))
    AS b(namespace, bundle, label)
LEFT JOIN evidence e ON e.bundle = b.bundle AND e.code = p.code AND p.stage = 1;

DO $$
BEGIN
    IF (SELECT count(DISTINCT company_name) FROM profile_updates) <> 64
       OR (SELECT count(*) FROM profile_updates u JOIN issuer.companies c ON c.id = u.company_id
            AND c.business_number = u.company_reference) <> 64
       OR (SELECT count(*) FROM profile_updates u JOIN issuer.projects p ON p.id = u.project_id) <> 64
       OR (SELECT count(*) FROM profile_updates u
            JOIN issuer.project_documents d ON d.project_id = u.project_id AND d.id = u.document_id
            JOIN broker.review_document_refs r ON r.review_id = u.review_id AND r.external_document_id = d.id
            WHERE u.stage = 1 AND u.checksum IS NOT NULL) <> 16 THEN
        RAISE EXCEPTION 'Expected the existing 64 local projects and 16 review documents';
    END IF;
END
$$;

UPDATE issuer.companies c
SET name = u.company_name
FROM profile_updates u WHERE c.id = u.company_id AND c.business_number = u.company_reference;

UPDATE issuer.projects p
SET name = format('[%s] %s', u.label, u.title), summary = u.summary, funding_purpose = u.purpose
FROM profile_updates u WHERE p.id = u.project_id;

UPDATE issuer.project_documents d
SET object_ref = u.object_ref, checksum = u.checksum
FROM profile_updates u WHERE u.stage = 1 AND d.id = u.document_id;

UPDATE broker.review_document_refs r
SET object_ref = u.object_ref, checksum = u.checksum
FROM profile_updates u WHERE u.stage = 1 AND r.review_id = u.review_id AND r.external_document_id = u.document_id;

UPDATE broker.offerings o
SET disclosure_ref = u.object_dir || 'disclosure-v3.pdf'
FROM profile_updates u
WHERE u.stage >= 2 AND o.id = u.offering_id AND o.disclosure_ref = u.object_dir || 'disclosure.pdf';

UPDATE broker.offering_filings f
SET document_ref = u.object_dir || 'filing-v3.pdf'
FROM profile_updates u
WHERE u.stage >= 2 AND f.id = u.filing_id AND f.document_ref = u.object_dir || 'filing.pdf';

UPDATE broker.offering_filing_attachments a
SET document_ref = u.object_dir || CASE a.document_type WHEN 'FILING' THEN 'filing-v3.pdf' ELSE 'disclosure-v3.pdf' END
FROM profile_updates u
WHERE u.stage >= 2 AND a.filing_id = u.filing_id AND (
    (a.document_type = 'FILING' AND a.document_ref = u.object_dir || 'filing.pdf')
    OR (a.document_type = 'DISCLOSURE' AND a.document_ref = u.object_dir || 'disclosure.pdf')
);

SELECT count(*) AS projects, count(DISTINCT p.name) AS distinct_project_names,
    count(DISTINCT c.name) AS distinct_company_names
FROM profile_updates u JOIN issuer.projects p ON p.id = u.project_id JOIN issuer.companies c ON c.id = u.company_id;
COMMIT;
