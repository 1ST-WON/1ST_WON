CREATE UNIQUE INDEX uk_cash_ledger_distribution_payment
    ON broker.cash_ledger_entries (source_id)
    WHERE source_type = 'DISTRIBUTION_PAYMENT';
