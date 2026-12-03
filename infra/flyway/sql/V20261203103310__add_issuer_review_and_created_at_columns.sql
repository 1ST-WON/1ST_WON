-- add_issuer_review_and_created_at_columns

-- ADR-92: 기존 행의 실제 시각은 알 수 없어 마이그레이션 시각으로 채운다. 기존 행끼리는 값이 같으므로 정렬에는 id를 함께 쓴다.
ALTER TABLE issuer.companies
    ADD COLUMN review_reason TEXT,
    ADD COLUMN status_changed_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE issuer.projects
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();
