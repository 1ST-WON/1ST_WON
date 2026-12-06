-- allow_rotated_issuer_sessions

-- refresh 토큰을 쓸 때마다 새 행을 만들고 쓴 행은 ROTATED로 남긴다.
-- 이미 쓴 토큰이 다시 오면 ROTATED 행으로 알아보고 그 사용자의 세션을 모두 폐기하기 위해서다.
-- 허용 값만 넓히므로 옛 버전 앱과 호환된다.
ALTER TABLE issuer.sessions
    DROP CONSTRAINT sessions_status_check;

ALTER TABLE issuer.sessions
    ADD CONSTRAINT sessions_status_check
        CHECK (status IN ('ACTIVE', 'ROTATED', 'REVOKED', 'EXPIRED'));
