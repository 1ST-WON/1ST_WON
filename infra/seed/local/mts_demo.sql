\set ON_ERROR_STOP on
BEGIN;

INSERT INTO mts.users (login_id, role, status, password_hash)
VALUES ('demo92_investor', 'INVESTOR', 'ACTIVE', :'demo_password_hash')
ON CONFLICT (login_id) DO NOTHING;

SELECT id AS demo_mts_user_id FROM mts.users WHERE login_id = 'demo92_investor' \gset
INSERT INTO mts.investors (user_id, customer_code, name, status)
SELECT :demo_mts_user_id, 'C' || lpad(nextval('mts.investors_customer_code_seq')::text, 9, '0'),
       '데모 투자자 A', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM mts.investors WHERE user_id = :demo_mts_user_id)
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
