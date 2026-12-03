-- create_broker_chain_registration_requests

CREATE TABLE broker.chain_registration_requests (
    operation_id UUID PRIMARY KEY REFERENCES broker.chain_operations (id),
    registration_id UUID NOT NULL UNIQUE REFERENCES broker.contract_registrations (id),
    factory_salt TEXT NOT NULL CHECK (btrim(factory_salt) <> ''),
    token_address TEXT NOT NULL CHECK (token_address ~ '^0x[0-9a-f]{40}$'),
    contract_addresses JSONB NOT NULL CHECK (
        jsonb_typeof(contract_addresses) = 'object'
        AND contract_addresses <> '{}'::JSONB
        AND NOT jsonb_path_exists(
            contract_addresses,
            '$.* ? (@.type() != "string" || !(@ like_regex "^0x[0-9a-f]{40}$"))'
        )
    ),
    creation_tx_hash TEXT NOT NULL CHECK (creation_tx_hash ~ '^0x[0-9a-f]{64}$'),
    setup_tx_hashes JSONB NOT NULL CHECK (
        jsonb_typeof(setup_tx_hashes) = 'array'
        AND NOT jsonb_path_exists(
            setup_tx_hashes,
            '$[*] ? (@.type() != "string" || !(@ like_regex "^0x[0-9a-f]{64}$"))'
        )
    )
);

GRANT SELECT, INSERT ON broker.chain_registration_requests TO "${broker_db_user}";
