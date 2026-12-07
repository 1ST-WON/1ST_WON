-- add_company_contact_and_registration_requested_at

-- 기존 행에는 값이 없어 NULL을 허용한다. 새 등록 요청에서는 앱이 세 칸을 필수로 받는다.
ALTER TABLE issuer.companies
    ADD COLUMN representative_name TEXT,
    ADD COLUMN manager_name TEXT,
    ADD COLUMN manager_phone TEXT,
    ADD COLUMN registration_requested_at TIMESTAMPTZ;

-- 승인 대기 중인 기업은 status_changed_at이 곧 마지막 승인 요청 시각이다. 결정이 난 행은 요청 시각을 알 수 없어 NULL로 둔다.
UPDATE issuer.companies
SET registration_requested_at = status_changed_at
WHERE status = 'PENDING';
