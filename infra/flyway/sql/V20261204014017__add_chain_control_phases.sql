-- add_chain_control_phases

ALTER TABLE broker.chain_operations DROP CONSTRAINT chain_operations_phase_check;
ALTER TABLE broker.chain_operations ADD CHECK (phase IN (
    'VALIDATE', 'OWNER_APPROVAL', 'REGISTER', 'APPROVE_ALLOWANCE', 'UNPAUSE', 'ISSUE',
    'TRANSFER', 'PAUSE', 'REDEEM', 'VERIFY_EVENT', 'APPLY_LEDGER', 'RECONCILE',
    'RESTRICT', 'SUSPEND_TRADING', 'RESUME_TRADING'
));

ALTER TABLE broker.chain_operation_steps DROP CONSTRAINT chain_operation_steps_step_type_check;
ALTER TABLE broker.chain_operation_steps ADD CHECK (step_type IN (
    'VALIDATE', 'OWNER_APPROVAL', 'REGISTER', 'APPROVE_ALLOWANCE', 'UNPAUSE', 'ISSUE',
    'TRANSFER', 'PAUSE', 'REDEEM', 'VERIFY_EVENT', 'APPLY_LEDGER', 'RECONCILE',
    'RESTRICT', 'SUSPEND_TRADING', 'RESUME_TRADING'
));
