-- create_mts_users_investors

CREATE TABLE mts.users (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    login_id      text NOT NULL,
    role          text NOT NULL,
    status        text NOT NULL,
    password_hash text,
    CONSTRAINT pk_users PRIMARY KEY (id),
    CONSTRAINT uk_users_login_id UNIQUE (login_id),
    CONSTRAINT ck_users_role CHECK (role IN ('INVESTOR')),
    CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

CREATE TABLE mts.investors (
    id            bigint GENERATED ALWAYS AS IDENTITY,
    user_id       bigint NOT NULL,
    customer_code text NOT NULL,
    name          text NOT NULL,
    status        text NOT NULL,
    CONSTRAINT pk_investors PRIMARY KEY (id),
    CONSTRAINT fk_investors_user_id FOREIGN KEY (user_id) REFERENCES mts.users (id),
    CONSTRAINT uk_investors_user_id UNIQUE (user_id),
    CONSTRAINT uk_investors_customer_code UNIQUE (customer_code),
    CONSTRAINT ck_investors_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

-- 고객번호는 C + 9자리다. 자릿수를 넘는 번호가 나오지 않게 최댓값을 막고, 다시 처음으로 돌아가 겹치지 않게 CYCLE을 끈다.
-- 컬럼에 소유를 묶어 두어야 TRUNCATE ... RESTART IDENTITY와 테이블 삭제가 시퀀스까지 함께 처리한다.
CREATE SEQUENCE mts.investors_customer_code_seq
    AS bigint
    MINVALUE 1
    MAXVALUE 999999999
    NO CYCLE
    OWNED BY mts.investors.customer_code;

-- 스키마 소유자는 migration_user라서 앱 계정에 테이블 권한을 따로 준다. 역할 이름은 환경마다 달라 placeholder로 받는다.
GRANT SELECT, INSERT, UPDATE ON mts.users, mts.investors TO "${mts_db_user}";
GRANT USAGE ON SEQUENCE mts.investors_customer_code_seq TO "${mts_db_user}";
