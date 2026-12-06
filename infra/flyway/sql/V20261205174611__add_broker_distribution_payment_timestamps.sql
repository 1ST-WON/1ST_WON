ALTER TABLE broker.distribution_rounds
    ADD COLUMN confirmed_at TIMESTAMPTZ,
    ADD COLUMN completed_at TIMESTAMPTZ;

ALTER TABLE broker.payout_requests ADD COLUMN requested_at TIMESTAMPTZ;

