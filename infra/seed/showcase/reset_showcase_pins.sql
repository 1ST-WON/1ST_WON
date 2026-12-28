\set ON_ERROR_STOP on
\if :{?reset_demo_pins}
\else
\set reset_demo_pins false
\endif

BEGIN;

CREATE TEMP TABLE showcase_pin_targets ON COMMIT DROP AS
SELECT a.id AS account_id, u.login_id
FROM broker.securities_accounts a
JOIN broker.institutions institution ON institution.id = a.institution_id
JOIN broker.investors investor ON investor.id = a.investor_id
JOIN mts.users u ON u.id = investor.mts_user_id
WHERE institution.institution_code = 'SHOWCASE-V1'
  AND (u.login_id, a.id) IN (
    ('user01', '7a73012f-78af-5c14-7456-520749684ab5'::UUID),
    ('woori01', '8c2a3d5f-9074-b795-b1b2-769223bb75ef'::UUID)
  );

DO $$
BEGIN
    IF current_database() NOT IN ('woncoin', 'won_showcase_local')
       OR (SELECT count(*) FROM showcase_pin_targets) <> 2 THEN
        RAISE EXCEPTION 'Expected exactly two seeded showcase accounts in a showcase database';
    END IF;
END
$$;

SELECT target.login_id, pin.account_id IS NOT NULL AS pin_registered
FROM showcase_pin_targets target
LEFT JOIN broker.account_pins pin USING (account_id)
ORDER BY target.login_id;

\if :reset_demo_pins
SELECT account.id
FROM broker.securities_accounts account
JOIN showcase_pin_targets target ON target.account_id = account.id
ORDER BY account.id
FOR UPDATE OF account;

DELETE FROM broker.account_pins pin
USING showcase_pin_targets target
WHERE pin.account_id = target.account_id
RETURNING target.login_id;
COMMIT;
\else
ROLLBACK;
\endif
