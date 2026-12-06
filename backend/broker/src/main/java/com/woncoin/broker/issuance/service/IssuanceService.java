package com.woncoin.broker.issuance.service;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Role;
import com.woncoin.broker.blockchain.service.BlockchainDispatchService;
import com.woncoin.broker.blockchain.service.IssuanceChain;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.issuance.dto.IssuanceDtos.*;
import com.woncoin.broker.issuance.repository.IssuanceRepository;
import com.woncoin.broker.issuance.repository.IssuanceRepository.*;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigInteger;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class IssuanceService {
  private final IssuanceRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;
  private final BlockchainDispatchService dispatch;
  private final IssuanceChain chain;
  private final Environment env;

  @Transactional
  public Status create(String actor, String key, UUID security, Create request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/securities/" + security + "/issuances",
        key,
        request,
        HttpStatus.ACCEPTED,
        Status.class,
        () -> createManifest(security, request));
  }

  private Status createManifest(UUID security, Create request) {
    String state =
        repository.lockSecurity(security).orElseThrow(() -> new BusinessException(Failure.MISSING));
    if (List.of("ISSUING", "ISSUED", "CLOSING", "REDEEMING", "EXTINGUISHED").contains(state))
      throw new BusinessException(Failure.DUPLICATE);
    if (!List.of("PREPARING", "READY_FOR_ISSUANCE").contains(state))
      throw new BusinessException(Failure.CONDITIONS);
    if (repository.exists(security)) throw new BusinessException(Failure.DUPLICATE);
    var conditions =
        repository
            .conditions(security, request.registrationId(), request.allocationRunId())
            .orElseThrow(() -> new BusinessException(Failure.CONDITIONS));
    BigInteger total = conditions.target();
    if (total.signum() <= 0
        || !total.equals(conditions.paid())
        || !total.equals(conditions.allocated())) throw new BusinessException(Failure.CONDITIONS);
    if (!total.equals(conditions.approved())) throw new BusinessException(Failure.TOTAL);
    var lines = repository.allocations(request.allocationRunId());
    if (!total.equals(lines.stream().map(Line::quantity).reduce(BigInteger.ZERO, BigInteger::add))
        || lines.stream().map(Line::wallet).distinct().count() != lines.size()
        || lines.stream().map(Line::account).distinct().count() != lines.size())
      throw new BusinessException(Failure.CONDITIONS);
    String token = contract(security, "Token");
    contract(security, "InitialIssuance");
    String hash = hash(token, total, lines);
    UUID id =
        repository.create(
            security, request.registrationId(), request.allocationRunId(), hash, total, lines);
    return status(id);
  }

  @Transactional(readOnly = true)
  public Status status(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return status(id);
  }

  @Transactional(readOnly = true)
  Status status(UUID id) {
    var issue = find(id);
    var operations = repository.operations(id);
    String phase =
        operations.isEmpty() || "COMPLETED".equals(issue.status())
            ? issue.phase()
            : repository.phase(operations.getFirst());
    return new Status(
        id, issue.total().toString(), issue.hash(), phase, operations, issue.ledger());
  }

  @Transactional(readOnly = true)
  public Manifest manifest(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return manifest(id);
  }

  @Transactional(readOnly = true)
  Manifest manifest(UUID id) {
    var issue = find(id);
    String token = contract(issue.security(), "Token");
    var lines = repository.lines(id);
    if (!issue.hash().equals(hash(token, issue.total(), lines)))
      throw new BusinessException(Failure.HASH);
    return new Manifest(
        IssuanceChain.workKey(id),
        token,
        issue.total().toString(),
        lines.stream().map(Line::wallet).toList(),
        lines.stream().map(line -> line.quantity().toString()).toList(),
        issue.hash());
  }

  @Transactional
  public Approval approve(String actor, String key, UUID id, Approve request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/issuances/" + id + "/owner-approvals",
        key,
        request,
        HttpStatus.ACCEPTED,
        Approval.class,
        () -> verifyAndQueue(id, request.txHash().toLowerCase(Locale.ROOT)));
  }

  private Approval verifyAndQueue(UUID id, String txHash) {
    repository.lockSecurity(find(id).security());
    var issue = find(id);
    if (!"WAITING_APPROVAL".equals(issue.status())) throw new BusinessException(Failure.DUPLICATE);
    var manifest = manifest(id);
    String target = contract(issue.security(), "InitialIssuance");
    String owner = env.getProperty("BLOCKCHAIN_OWNER_ADDRESS", "").toLowerCase(Locale.ROOT);
    if (!owner.matches("0x[0-9a-f]{40}") || owner.matches("0x0{40}"))
      throw new BusinessException(Failure.APPROVAL);
    String block =
        chain.verifyApproval(
            txHash, owner, target, manifest.tokenAddress(), issue.hash(), issue.total());
    if (block == null) throw new BusinessException(Failure.APPROVAL);
    String issueData =
        IssuanceChain.issueData(
            manifest.workKey(),
            manifest.addresses(),
            manifest.amounts().stream().map(BigInteger::new).toList());
    UUID operation =
        dispatch.submit(
            new DispatchRequest(
                issue.security(),
                "ISSUANCE",
                id,
                manifest.workKey(),
                List.of(
                    new Call(
                        Phase.UNPAUSE, Role.OPERATOR, null, target, IssuanceChain.unpauseData()),
                    new Call(Phase.ISSUE, Role.OPERATOR, null, target, issueData))));
    repository.approved(issue, operation, owner, txHash, block);
    return new Approval(id, "PROCESSING", txHash);
  }

  private static String hash(String token, BigInteger total, List<Line> lines) {
    return IssuanceChain.manifestHash(
        token,
        total,
        lines.stream().map(Line::wallet).toList(),
        lines.stream().map(Line::quantity).toList());
  }

  private Issuance find(UUID id) {
    return repository.find(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  private String contract(UUID security, String type) {
    return repository
        .contract(security, type)
        .orElseThrow(() -> new BusinessException(Failure.CONDITIONS));
  }

  @Getter
  @RequiredArgsConstructor
  enum Failure implements ErrorCode {
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "발행 작업 또는 종목을 찾을 수 없습니다."),
    CONDITIONS(HttpStatus.UNPROCESSABLE_CONTENT, "ISSUE-001", "발행 조건이 충족되지 않았습니다."),
    TOTAL(HttpStatus.UNPROCESSABLE_CONTENT, "ISSUE-002", "전자등록 승인 수량이 일치하지 않습니다."),
    HASH(HttpStatus.UNPROCESSABLE_CONTENT, "ISSUE-003", "발행 명세가 일치하지 않습니다."),
    DUPLICATE(HttpStatus.CONFLICT, "ISSUE-004", "종목에 최초 발행 작업이 이미 있습니다."),
    APPROVAL(HttpStatus.UNPROCESSABLE_CONTENT, "ISSUE-005", "Owner 승인 거래를 검증할 수 없습니다.");
    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
