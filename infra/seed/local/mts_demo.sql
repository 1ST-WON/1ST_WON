\set ON_ERROR_STOP on
BEGIN;

INSERT INTO mts.users (id, login_id, name, password_hash)
VALUES ('92000000-0000-4000-8000-000000000003', 'demo92_investor', '데모 투자자 A', :'demo_password_hash')
ON CONFLICT (id) DO NOTHING;

COMMIT;
