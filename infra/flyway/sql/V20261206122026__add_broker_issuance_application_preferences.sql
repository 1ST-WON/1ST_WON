-- add_broker_issuance_application_preferences
ALTER TABLE broker.issuance_applications
    ADD COLUMN desired_opens_at TIMESTAMPTZ,
    ADD COLUMN desired_closes_at TIMESTAMPTZ,
    ADD COLUMN desired_min_success_rate_bps INTEGER,
    ADD COLUMN application_reason TEXT,
    ADD CONSTRAINT ck_broker_issuance_app_preferences
        CHECK (num_nonnulls(desired_opens_at, desired_closes_at,
                            desired_min_success_rate_bps, application_reason) IN (0, 4)
               AND (desired_min_success_rate_bps IS NULL
                    OR desired_min_success_rate_bps BETWEEN 1 AND 10000));
