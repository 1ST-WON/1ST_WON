-- create_broker_users

CREATE TABLE broker.users (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    login_id      text NOT NULL,
    role          text NOT NULL,
    status        text NOT NULL,
    password_hash text,
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uk_users_login_id UNIQUE (login_id),
    CONSTRAINT ck_users_role CHECK (role IN ('STAFF')),
    CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

-- 스키마 소유자는 migration_user라서 앱 계정에 테이블 권한을 따로 준다. 역할 이름은 환경마다 달라 placeholder로 받는다.
GRANT SELECT, INSERT, UPDATE ON broker.users TO "${broker_db_user}";
