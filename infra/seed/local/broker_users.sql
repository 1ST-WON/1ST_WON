-- 로컬 전용 개발 계정. 운영 DB에 넣지 않는다 (README.md).
-- 다시 실행하면 비밀번호와 상태를 시드 값으로 되돌려서, 로컬에서 바꾼 계정도 이 명령 하나로 복구된다.
INSERT INTO broker.users (login_id, role, status, password_hash)
VALUES ('staff01', 'STAFF', 'ACTIVE', '$2a$10$dpM1.OfumCy4Eqyb1JMPUO5MeoZCb6xe2rjpQebGBVP6jUWjtw8.y')
ON CONFLICT (login_id) DO UPDATE
SET password_hash = EXCLUDED.password_hash,
    status = EXCLUDED.status;
