BEGIN;

DO $$
DECLARE
    target_database TEXT := current_setting('watton.target_database', true);
    seed_round TEXT := current_setting('watton.round', true);
    filing_key TEXT := current_setting('watton.filing_key', true);
    disclosure_key TEXT := current_setting('watton.disclosure_key', true);
    issuer_company_id UUID := NULLIF(current_setting('watton.company_id', true), '')::UUID;
    scheduled_close TEXT := NULLIF(current_setting('watton.closes_at', true), '');
    seed_time TIMESTAMPTZ := transaction_timestamp();
    opens_at TIMESTAMPTZ := seed_time - interval '1 hour';
    closes_at TIMESTAMPTZ;
    prefix TEXT;
    seed_offering_id UUID;
    application_id UUID;
    review_id UUID;
    filing_id UUID;
    existing broker.offerings%ROWTYPE;
BEGIN
    IF target_database IS DISTINCT FROM current_database() THEN
        RAISE EXCEPTION 'watton.target_database must match the connected database';
    END IF;

    IF seed_round IS NULL OR seed_round !~ '^[a-z0-9][a-z0-9-]{0,39}$' THEN
        RAISE EXCEPTION 'watton.round must be 1–40 lowercase letters, digits or hyphens';
    END IF;

    IF filing_key IS NULL OR disclosure_key IS NULL
        OR filing_key !~ '^[a-zA-Z0-9][a-zA-Z0-9/_.-]*[.]pdf$'
        OR disclosure_key !~ '^[a-zA-Z0-9][a-zA-Z0-9/_.-]*[.]pdf$'
        OR filing_key = disclosure_key THEN
        RAISE EXCEPTION 'Provide two distinct PDF object keys in the Broker storage bucket';
    END IF;

    prefix := '1st-won:watt-on-publication:' || seed_round;
    PERFORM pg_advisory_xact_lock(hashtextextended(prefix, 0));

    seed_offering_id := md5(prefix || ':offering')::UUID;
    application_id := md5(prefix || ':application')::UUID;
    review_id := md5(prefix || ':review')::UUID;
    filing_id := md5(prefix || ':filing')::UUID;

    SELECT o.* INTO existing FROM broker.offerings o WHERE o.id = seed_offering_id;
    IF FOUND THEN
        IF existing.application_id <> application_id OR NOT EXISTS (
            SELECT 1 FROM broker.offering_filings f
            WHERE f.id = filing_id AND f.offering_id = seed_offering_id
        ) THEN
            RAISE EXCEPTION 'Offering % belongs to another dataset', seed_offering_id;
        END IF;

        RETURN;
    END IF;

    IF scheduled_close IS NOT NULL
        AND scheduled_close !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
        RAISE EXCEPTION 'watton.closes_at must be an ISO-8601 timestamp with a timezone';
    END IF;

    closes_at := COALESCE(scheduled_close::TIMESTAMPTZ, seed_time + interval '2 days');
    IF closes_at <= seed_time THEN
        RAISE EXCEPTION 'watton.closes_at must be after the seed time';
    END IF;

    INSERT INTO broker.project_reviews (id, external_project_id, company_id, status, received_at)
    VALUES (review_id, md5(prefix || ':project')::UUID, issuer_company_id, 'APPROVED', seed_time);

    INSERT INTO broker.issuance_applications (
        id, review_id, desired_quantity, desired_unit_price, status
    )
    VALUES (application_id, review_id, 10000, 10000, 'APPROVED');

    INSERT INTO broker.investment_contracts (
        id, application_id, version, terms_ref, terms, accepted_at, status, accepted_by
    )
    VALUES (
        md5(prefix || ':contract')::UUID, application_id, 1, 'DEMO-WATTON-' || seed_round,
        '18개월 사업 기간 동안 발생한 분배 대상 이익의 40%를 공모 투자자에게 배분합니다.',
        seed_time, 'ACCEPTED', 1
    );

    INSERT INTO broker.offerings (
        id, application_id, title, risk_summary, target_quantity, unit_price, subscription_limit,
        margin_rate_bps, opens_at, closes_at, status, version, disclosure_version,
        disclosure_ref, disclosure_registered_at
    )
    VALUES (
        seed_offering_id, application_id, 'WattON Biz 1.0',
        '판매 미달, 양산 지연, 원자재 가격 상승, 대금 회수 지연, 환금성 제한으로 투자원금의 일부 또는 전부를 잃을 수 있습니다.',
        10000, 10000, 3000, 10000, opens_at, closes_at, 'FILING_APPROVED', 1, 1,
        disclosure_key, seed_time
    );

    INSERT INTO broker.offering_filings (
        id, offering_id, external_reference, decision, effective_at, submitted_at, document_ref
    )
    VALUES (
        filing_id, seed_offering_id, 'DEMO-WATTON-' || seed_round, 'APPROVED',
        seed_time, seed_time, filing_key
    );

    INSERT INTO broker.offering_filing_attachments (filing_id, document_type, document_ref)
    VALUES (filing_id, 'FILING', filing_key), (filing_id, 'DISCLOSURE', disclosure_key);
END
$$;

SELECT
    id AS offering_id,
    title,
    status,
    version,
    opens_at,
    closes_at,
    published_at
FROM broker.offerings
WHERE id = md5('1st-won:watt-on-publication:' || current_setting('watton.round') || ':offering')::UUID;

COMMIT;
