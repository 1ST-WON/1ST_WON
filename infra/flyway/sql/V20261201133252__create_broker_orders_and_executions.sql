-- create_broker_orders_and_executions

CREATE TABLE broker.trade_orders (
    id UUID DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES broker.securities_accounts (id),
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    side TEXT NOT NULL,
    quantity NUMERIC(78,0) NOT NULL,
    limit_price NUMERIC(19,0) NOT NULL,
    filled_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    version BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'RECEIVED',
    canceled_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (id),
    CHECK (filled_quantity + canceled_quantity <= quantity),
    UNIQUE (id, security_id),
    CHECK (side IN ('BUY', 'SELL')),
    CHECK (quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (limit_price BETWEEN 1 AND 9999999999999999999),
    CHECK (filled_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (version >= 0),
    CHECK (status IN ('RECEIVED', 'ROUTING', 'OPEN', 'PARTIALLY_FILLED', 'FILLED', 'CANCEL_PENDING', 'CANCELLED', 'REJECTED')),
    CHECK (canceled_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE TABLE broker.executions (
    id UUID DEFAULT gen_random_uuid(),
    trade_id TEXT NOT NULL,
    buy_order_id UUID NOT NULL,
    sell_order_id UUID NOT NULL,
    security_id UUID NOT NULL REFERENCES broker.securities (id),
    quantity NUMERIC(78,0) NOT NULL,
    price NUMERIC(19,0) NOT NULL,
    executed_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING',
    completed_at TIMESTAMPTZ,
    failure_code TEXT,
    PRIMARY KEY (id),
    UNIQUE (trade_id),
    FOREIGN KEY (buy_order_id, security_id) REFERENCES broker.trade_orders (id, security_id),
    FOREIGN KEY (sell_order_id, security_id) REFERENCES broker.trade_orders (id, security_id),
    CHECK (buy_order_id <> sell_order_id),
    CHECK ((status = 'COMPLETED') = (completed_at IS NOT NULL)),
    CHECK (quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (price BETWEEN 1 AND 9999999999999999999),
    CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'ON_HOLD'))
);

CREATE TABLE broker.order_reservations (
    id UUID DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES broker.trade_orders (id),
    asset_type TEXT NOT NULL,
    reserved_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    reserved_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'RESERVED',
    PRIMARY KEY (id),
    CHECK ((asset_type = 'CASH' AND reserved_quantity = 0) OR (asset_type = 'SECURITY' AND reserved_amount = 0)),
    CHECK (reserved_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (reserved_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('RESERVED', 'PARTIALLY_CONSUMED', 'CONSUMED', 'RELEASED'))
);

CREATE TABLE broker.execution_reservations (
    id UUID DEFAULT gen_random_uuid(),
    execution_id UUID NOT NULL REFERENCES broker.executions (id),
    reservation_id UUID NOT NULL REFERENCES broker.order_reservations (id),
    reserved_quantity NUMERIC(78,0) NOT NULL DEFAULT 0,
    reserved_amount NUMERIC(19,0) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'RESERVED',
    PRIMARY KEY (id),
    CHECK (reserved_quantity = 0 OR reserved_amount = 0),
    CHECK (reserved_quantity BETWEEN 0 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935),
    CHECK (reserved_amount BETWEEN 0 AND 9999999999999999999),
    CHECK (status IN ('RESERVED', 'CONSUMED', 'RELEASED'))
);

CREATE TABLE broker.exchange_order_attempts (
    id UUID DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES broker.trade_orders (id),
    exchange_order_reference TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    PRIMARY KEY (id),
    CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'UNKNOWN'))
);

CREATE TABLE broker.order_cancellations (
    id UUID DEFAULT gen_random_uuid(),
    order_id UUID NOT NULL REFERENCES broker.trade_orders (id),
    canceled_quantity NUMERIC(78,0) NOT NULL,
    canceled_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (id),
    CHECK (canceled_quantity BETWEEN 1 AND 115792089237316195423570985008687907853269984665640564039457584007913129639935)
);

CREATE INDEX ix_trade_orders_account_id
    ON broker.trade_orders (account_id, created_at DESC, id);

CREATE INDEX ix_trade_orders_security_id
    ON broker.trade_orders (security_id);

CREATE INDEX ix_executions_security_id
    ON broker.executions (security_id);

CREATE INDEX ix_executions_buy_order_id
    ON broker.executions (buy_order_id, executed_at DESC);

CREATE INDEX ix_executions_sell_order_id
    ON broker.executions (sell_order_id, executed_at DESC);

CREATE INDEX ix_order_reservations_order_id
    ON broker.order_reservations (order_id);

CREATE INDEX ix_execution_reservations_execution_id
    ON broker.execution_reservations (execution_id);

CREATE INDEX ix_execution_reservations_reservation_id
    ON broker.execution_reservations (reservation_id);

CREATE INDEX ix_exchange_order_attempts_order_id
    ON broker.exchange_order_attempts (order_id);

CREATE INDEX ix_order_cancellations_order_id
    ON broker.order_cancellations (order_id);

GRANT SELECT, INSERT, UPDATE ON
    broker.trade_orders,
    broker.executions,
    broker.order_reservations,
    broker.execution_reservations,
    broker.exchange_order_attempts
TO "${broker_db_user}";

GRANT SELECT, INSERT ON
    broker.order_cancellations
TO "${broker_db_user}";
