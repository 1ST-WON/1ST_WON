-- add_issuer_project_issuance_links

-- 발행 신청 ID는 Issuer가 만들어 Broker에 보내고, Broker가 같은 ID로 저장한다. 사업마다 한 번만 신청할 수 있어 값이 있으면 다시 받지 않는다.
-- 공모·종목 ID는 Broker 연결 통보(PROJECT_OFFERING_LINKED·PROJECT_SECURITY_ISSUED)로 채운다. 모두 NULL 허용이라 옛 버전 앱과 호환된다.
ALTER TABLE issuer.projects
    ADD COLUMN IF NOT EXISTS issuance_application_id UUID,
    ADD COLUMN IF NOT EXISTS offering_id UUID,
    ADD COLUMN IF NOT EXISTS security_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS ux_projects_issuance_application_id
    ON issuer.projects (issuance_application_id);

-- 같은 회차·같은 버전의 지급 요청은 한 번만 보낸다. 다른 멤버가 다른 멱등 키로 보내도 UNIQUE로 막는다.
-- 회차 ID는 Broker가 만든 값이라 FK 없이 논리 참조다. 지급 요청 ID는 Issuer가 만들어 Broker가 그대로 쓴다.
CREATE TABLE issuer.payout_requests (
    payout_request_id UUID,
    round_id UUID NOT NULL,
    expected_version BIGINT NOT NULL,
    project_id UUID NOT NULL REFERENCES issuer.projects (id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (payout_request_id),
    UNIQUE (round_id, expected_version),
    CHECK (expected_version >= 0)
);

CREATE INDEX ix_payout_requests_project_id
    ON issuer.payout_requests (project_id);

GRANT SELECT, INSERT ON issuer.payout_requests TO "${issuer_db_user}";
