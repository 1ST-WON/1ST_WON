package com.woncoin.broker.blockchain.repository;

import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;

import com.woncoin.broker.blockchain.dto.ChainRegistration.Contract;
import com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Details;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Evidence;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Request;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Work;
import com.woncoin.common.exception.BusinessException;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.web3j.crypto.Keys;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Repository
@RequiredArgsConstructor
public class ChainRegistrationRepository {

  private static final String ABI_VERSION = "4.1.3";

  private final JdbcClient jdbc;
  private final ObjectMapper mapper;

  public Optional<TradingContracts> findTradingContracts(UUID securityId, long chainId) {
    return jdbc.sql(
            """
            SELECT token.id, token.status, token.contract_address, settlement.contract_address
            FROM broker.contract_registrations token
            LEFT JOIN broker.contract_registrations settlement
              ON settlement.security_id=token.security_id AND settlement.chain_id=token.chain_id
              AND settlement.contract_type='TRADE_SETTLEMENT' AND settlement.status='VERIFIED'
              AND settlement.verified_block_hash=token.verified_block_hash
            WHERE token.security_id=:securityId AND token.chain_id=:chainId
              AND token.contract_type='TOKEN' AND token.status IN ('PENDING','VERIFIED')
            ORDER BY (token.status='VERIFIED') DESC, token.id LIMIT 1
            """)
        .param("securityId", securityId)
        .param("chainId", chainId)
        .query((row, index) ->
            new TradingContracts(
                row.getObject(1, UUID.class), row.getString(2), row.getString(3), row.getString(4)))
        .optional();
  }

  public record TradingContracts(
      UUID registrationId, String status, String token, String settlement) {}

  public Optional<String> lockSecurity(UUID id) {
    return jdbc.sql("SELECT lifecycle_status FROM broker.securities WHERE id = :id FOR UPDATE")
        .param("id", id)
        .query(String.class)
        .optional();
  }

  public void lockToken(long chainId, String address) {
    jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))")
        .param("lockKey", "chain-registration:" + chainId + ":" + address)
        .query((row, index) -> true)
        .single();
  }

  public boolean hasRegistration(UUID securityId, long chainId, String address) {
    return jdbc.sql(
            """
            SELECT EXISTS (
              SELECT 1 FROM broker.contract_registrations
              WHERE chain_id = :chainId AND contract_type = 'TOKEN'
                AND status IN ('PENDING', 'VERIFIED')
                AND (security_id = :securityId OR contract_address = :address)
            )
            """)
        .param("securityId", securityId)
        .param("chainId", chainId)
        .param("address", address)
        .query(Boolean.class)
        .single();
  }

  public Work create(
      UUID securityId, long chainId, Request request, String workKey, String payloadHash) {
    UUID registrationId =
        jdbc.sql(
                """
                INSERT INTO broker.contract_registrations
                  (security_id, chain_id, contract_type, contract_address, abi_version, factory_salt, deployment_tx_hash)
                VALUES (:securityId, :chainId, 'TOKEN', :token, :abiVersion, :salt, :creation)
                RETURNING id
                """)
            .param("securityId", securityId)
            .param("chainId", chainId)
            .param("token", request.tokenAddress())
            .param("abiVersion", ABI_VERSION)
            .param("salt", request.factorySalt())
            .param("creation", request.creationTxHash())
            .query(UUID.class)
            .single();
    UUID operationId =
        jdbc.sql(
                """
                INSERT INTO broker.chain_operations
                  (security_id, operation_type, business_id, work_key, payload_hash, chain_id)
                VALUES (:securityId, 'REGISTRATION', :registrationId, :workKey, :payloadHash, :chainId)
                RETURNING id
                """)
            .param("securityId", securityId)
            .param("registrationId", registrationId)
            .param("workKey", workKey)
            .param("payloadHash", payloadHash)
            .param("chainId", chainId)
            .query(UUID.class)
            .single();

    jdbc.sql(
            """
            INSERT INTO broker.chain_operation_steps (operation_id, step_type, sequence)
            VALUES (:id, 'VALIDATE', 0)
            """)
        .param("id", operationId)
        .update();
    jdbc.sql(
            """
            INSERT INTO broker.chain_registration_requests
              (operation_id, registration_id, factory_salt, token_address, contract_addresses,
               creation_tx_hash, setup_tx_hashes)
            VALUES (:operationId, :registrationId, :salt, :token, CAST(:addresses AS JSONB),
                    :creation, CAST(:setup AS JSONB))
            """)
        .param("operationId", operationId)
        .param("registrationId", registrationId)
        .param("salt", request.factorySalt())
        .param("token", request.tokenAddress())
        .param("addresses", json(request.contractAddresses()))
        .param("creation", request.creationTxHash())
        .param("setup", json(request.setupTxHashes()))
        .update();
    return new Work(operationId, securityId, registrationId, chainId, null, request);
  }

  public Optional<Work> claimNext() {
    return jdbc.sql(
            """
            SELECT o.id AS operation_id, o.security_id, o.chain_id, o.failure_code, r.registration_id, r.factory_salt,
                   r.token_address, r.contract_addresses, r.creation_tx_hash, r.setup_tx_hashes
            FROM broker.chain_operations o JOIN broker.chain_registration_requests r ON r.operation_id = o.id
            WHERE o.operation_type = 'REGISTRATION'
              AND o.status IN ('PENDING', 'WAITING_FINALITY', 'ON_HOLD')
            ORDER BY o.updated_at, o.id
            LIMIT 1 FOR UPDATE OF o SKIP LOCKED
            """)
        .query((row, index) ->
            new Work(
                row.getObject("operation_id", UUID.class),
                row.getObject("security_id", UUID.class),
                row.getObject("registration_id", UUID.class),
                row.getLong("chain_id"),
                row.getString("failure_code"),
                new Request(
                    row.getString("factory_salt"),
                    row.getString("token_address"),
                    read(
                        row.getString("contract_addresses"),
                        new TypeReference<Map<String, String>>() {}),
                    row.getString("creation_tx_hash"),
                    read(row.getString("setup_tx_hashes"), new TypeReference<List<String>>() {}))))
        .optional();
  }

  public Optional<Details> find(UUID securityId) {
    var latest =
        jdbc.sql(
                """
                SELECT q.registration_id, o.id, o.status AS operation_status, o.failure_code,
                       c.status, c.chain_id, c.verified_block_hash
                FROM broker.chain_registration_requests q
                JOIN broker.chain_operations o ON o.id = q.operation_id
                JOIN broker.contract_registrations c ON c.id = q.registration_id
                WHERE o.security_id = :securityId
                ORDER BY o.created_at DESC, o.id DESC LIMIT 1
                """)
            .param("securityId", securityId)
            .query((row, index) ->
                new Result(
                    row.getObject("id", UUID.class),
                    row.getObject("registration_id", UUID.class),
                    row.getLong("chain_id"),
                    row.getString("operation_status"),
                    row.getString("status"),
                    row.getString("failure_code"),
                    row.getString("verified_block_hash")))
            .optional();
    return latest.map(result ->
        new Details(
            result.operationId(),
            result.operationStatus(),
            result.status(),
            result.failureCode(),
            contracts(securityId, result)));
  }

  private List<Contract> contracts(UUID securityId, Result result) {
    return List.copyOf(
        jdbc.sql(
                """
                SELECT id, contract_type, contract_address, status, deployment_tx_hash, verified_block_hash
                FROM broker.contract_registrations
                WHERE id = :registrationId
                   OR (security_id = :securityId AND chain_id = :chainId AND status = 'VERIFIED'
                       AND verified_block_hash = CAST(:blockHash AS TEXT))
                ORDER BY (id <> :registrationId), contract_type
                """)
            .param("registrationId", result.registrationId())
            .param("securityId", securityId)
            .param("chainId", result.chainId())
            .param("blockHash", result.blockHash())
            .query((row, index) ->
                new Contract(
                    row.getObject("id", UUID.class),
                    row.getString("contract_type"),
                    Keys.toChecksumAddress(row.getString("contract_address")),
                    row.getString("status"),
                    row.getString("deployment_tx_hash"),
                    row.getString("verified_block_hash")))
            .list());
  }

  public void updateWork(Work work, String status, String stepStatus, String failureCode) {
    jdbc.sql(
            """
            UPDATE broker.chain_operations SET status = :status, failure_code = :failureCode,
              updated_at = clock_timestamp(),
              completed_at = CASE WHEN :status IN ('COMPLETED', 'FAILED') THEN clock_timestamp() END
            WHERE id = :id
            """)
        .param("id", work.operationId())
        .param("status", status)
        .param("failureCode", failureCode)
        .update();
    UUID stepId =
        jdbc.sql(
                """
                UPDATE broker.chain_operation_steps SET status = :status, failure_code = :failureCode
                WHERE operation_id = :id AND sequence = 0
                RETURNING id
                """)
            .param("id", work.operationId())
            .param("status", stepStatus)
            .param("failureCode", failureCode)
            .query(UUID.class)
            .single();
    if (!Objects.equals(work.failureCode(), failureCode)) {
      jdbc.sql(
              """
              INSERT INTO broker.chain_operation_step_events (step_id, event_type, failure_code)
              VALUES (:id, :eventType, :failureCode)
              """)
          .param("id", stepId)
          .param("eventType", failureCode == null ? "RECOVERED" : "FAILED")
          .param("failureCode", failureCode)
          .update();
    }
    if ("FAILED".equals(status)) {
      jdbc.sql("UPDATE broker.contract_registrations SET status = 'FAILED' WHERE id = :id")
          .param("id", work.registrationId())
          .update();
    }
  }

  public void recordVerified(Work work, Evidence evidence) {
    var ids = new EnumMap<ContractType, UUID>(ContractType.class);
    for (var contract : evidence.contracts()) {
      UUID id =
          jdbc.sql(
                  contract.type() == ContractType.TOKEN
                      ? """
                      UPDATE broker.contract_registrations
                      SET status = 'VERIFIED', verified_at = clock_timestamp(), verified_block_hash = :blockHash,
                          code_hash = :codeHash, implementation_version = :version
                      WHERE id = :registrationId
                      RETURNING id
                      """
                      : """
                      INSERT INTO broker.contract_registrations
                        (security_id, chain_id, contract_type, contract_address, abi_version,
                         implementation_version, code_hash, deployment_tx_hash, verified_block_hash, verified_at, status)
                      VALUES (:securityId, :chainId, :type, :address, :abiVersion, :version, :codeHash,
                              :deployment, :blockHash, clock_timestamp(), 'VERIFIED')
                      RETURNING id
                      """)
              .param("registrationId", work.registrationId())
              .param("securityId", work.securityId())
              .param("chainId", work.chainId())
              .param("type", contract.type().name())
              .param("address", contract.address())
              .param("abiVersion", ABI_VERSION)
              .param("version", evidence.implementationVersion())
              .param("codeHash", contract.codeHash())
              .param("deployment", contract.deploymentTxHash())
              .param("blockHash", evidence.blockHash())
              .query(UUID.class)
              .single();
      ids.put(contract.type(), id);
    }
    for (var role : evidence.roles()) {
      jdbc.sql(
              """
              INSERT INTO broker.contract_role_bindings (contract_id, role_type, address, verified_block_hash)
              VALUES (:id, :type, :address, :blockHash)
              """)
          .param("id", ids.get(role.contractType()))
          .param("type", role.type())
          .param("address", role.address())
          .param("blockHash", evidence.blockHash())
          .update();
    }
    updateWork(work, "COMPLETED", "COMPLETED", null);
  }

  private String json(Object value) {
    try {
      return mapper.writeValueAsString(value);
    } catch (JacksonException exception) {
      throw new BusinessException(INTERNAL_ERROR, exception);
    }
  }

  private <T> T read(String value, TypeReference<T> type) {
    try {
      return mapper.readValue(value, type);
    } catch (JacksonException exception) {
      throw new BusinessException(INTERNAL_ERROR, exception);
    }
  }

  private record Result(
      UUID operationId,
      UUID registrationId,
      long chainId,
      String operationStatus,
      String status,
      String failureCode,
      String blockHash) {}
}
