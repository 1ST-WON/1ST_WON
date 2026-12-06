package com.woncoin.broker.closeout.service;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.*;
import com.woncoin.broker.blockchain.repository.ChainControlRepository;
import com.woncoin.broker.blockchain.service.BlockchainDispatchService;
import com.woncoin.broker.blockchain.service.IssuanceChain;
import com.woncoin.broker.closeout.dto.CloseoutDtos.*;
import com.woncoin.broker.closeout.repository.CloseoutRepository;
import com.woncoin.broker.closeout.repository.CloseoutRepository.*;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.issuance.repository.IssuanceRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigInteger;
import java.util.*;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CloseoutService {
  private final CloseoutRepository repository;
  private final ChainControlRepository controls;
  private final IssuanceRepository contracts;
  private final BlockchainDispatchService dispatch;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;
  private final IssuanceChain chain;
  private final Environment environment;

  @Transactional
  public Status start(String actor, String key, UUID security, Start request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/securities/" + security + "/closeouts",
        key,
        request,
        HttpStatus.ACCEPTED,
        Status.class,
        () -> {
          var subject =
              repository.lock(security).orElseThrow(() -> new BusinessException(Failure.MISSING));
          if (subject.version() != request.expectedVersion()
              || !"ISSUED".equals(subject.status())
              || repository.bySecurity(security).isPresent()
              || controls.hasPendingResumption(security))
            throw new BusinessException(Failure.CONFLICT);
          contract(security, "Token");
          contract(security, "FinalRedemption");
          UUID id = repository.start(security);
          prepare(id);
          return status(id);
        });
  }

  @Transactional(readOnly = true)
  public Status status(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return status(id);
  }

  @Transactional(readOnly = true)
  Status status(UUID id) {
    var item = find(id);
    List<String> blockers = new ArrayList<>();
    if (!List.of("COMPLETED", "FAILED").contains(item.status()))
      blockers.addAll(repository.blockers(item.security()));
    if ("MISMATCH".equals(item.ledger())) blockers.add("LEDGER_MISMATCH");
    if (repository.failed(id)) blockers.add("CHAIN_OPERATION_FAILED");
    return new Status(
        id, item.status(), List.copyOf(blockers), item.hash(), repository.operations(id));
  }

  @Transactional(readOnly = true)
  public Manifest manifest(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return manifest(id);
  }

  @Transactional(readOnly = true)
  Manifest manifest(UUID id) {
    var item = find(id);
    if (item.hash() == null) throw new BusinessException(Failure.MANIFEST);
    String token = contract(item.security(), "Token");
    var lines = repository.manifest(id);
    if (!item.hash().equals(digest(token, item.total(), lines)))
      throw new BusinessException(Failure.MANIFEST);
    return new Manifest(
        IssuanceChain.redemptionKey(id),
        token,
        item.total().toString(),
        lines.stream().map(Holding::wallet).toList(),
        lines.stream().map(line -> line.units().toString()).toList(),
        item.hash());
  }

  @Transactional
  public void prepare(UUID id) {
    var item = locked(id);
    if (!List.of("PREPARING", "BLOCKED").contains(item.status())) return;
    if (!repository.blockers(item.security()).isEmpty()) {
      repository.state(id, "BLOCKED");
      return;
    }
    enqueue(
        item, "CLOSEOUT_PAUSE", IssuanceChain.pauseKey(id), Phase.PAUSE, IssuanceChain.pauseData());
    repository.state(id, "PAUSING");
  }

  @Transactional
  public Approval approve(String actor, String key, UUID id, Approve request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/closeouts/" + id + "/owner-approvals",
        key,
        request,
        HttpStatus.ACCEPTED,
        Approval.class,
        () -> approveLocked(id, request.txHash().toLowerCase(Locale.ROOT)));
  }

  private Approval approveLocked(UUID id, String hash) {
    var item = locked(id);
    if (!"WAITING_APPROVAL".equals(item.status())) throw new BusinessException(Failure.CONFLICT);
    var blockers = repository.blockers(item.security());
    if (!blockers.isEmpty())
      throw new BusinessException(
          blockers.contains("INCOMPLETE_PAYOUTS") ? Failure.PAYOUT : Failure.UNSETTLED);
    var manifest = manifest(id);
    var lines = repository.manifest(id);
    if (!repository.holdings(item.security()).equals(lines))
      throw new BusinessException(Failure.MANIFEST);
    String owner = environment.getProperty("BLOCKCHAIN_OWNER_ADDRESS", "").toLowerCase(Locale.ROOT);
    if (!owner.matches("0x[0-9a-f]{40}") || owner.matches("0x0{40}"))
      throw new BusinessException(Failure.MANIFEST);
    String block =
        chain.verifyRedemptionApproval(
            hash,
            owner,
            contract(item.security(), "FinalRedemption"),
            manifest.tokenAddress(),
            item.hash(),
            item.total());
    if (block == null) throw new BusinessException(Failure.MANIFEST);
    String latest = chain.latestFinalizedHash();
    if (!chain.paused(manifest.tokenAddress(), latest)
        || !item.total().equals(chain.supply(manifest.tokenAddress(), latest)))
      throw new BusinessException(Failure.MANIFEST);
    for (var line : lines) {
      if (!line.units().equals(chain.balance(manifest.tokenAddress(), line.wallet(), latest)))
        throw new BusinessException(Failure.MANIFEST);
      if (chain.frozen(manifest.tokenAddress(), line.wallet(), latest))
        throw new BusinessException(Failure.FROZEN);
    }
    String data =
        IssuanceChain.redeemData(
            manifest.workKey(), manifest.addresses(), lines.stream().map(Holding::units).toList());
    UUID operation = enqueue(item, "REDEMPTION", manifest.workKey(), Phase.REDEEM, data);
    repository.approve(item, operation, owner, hash, block);
    return new Approval(id, "REDEEMING", hash);
  }

  private UUID enqueue(Closeout item, String type, String key, Phase phase, String data) {
    return dispatch.submit(
        new DispatchRequest(
            item.security(),
            type,
            item.id(),
            key,
            List.of(
                new Call(
                    phase,
                    Role.OPERATOR,
                    null,
                    contract(item.security(), "FinalRedemption"),
                    data))));
  }

  static String digest(String token, BigInteger total, List<Holding> lines) {
    return IssuanceChain.manifestHash(
        token,
        total,
        lines.stream().map(Holding::wallet).toList(),
        lines.stream().map(Holding::units).toList());
  }

  Closeout locked(UUID id) {
    var item = find(id);
    repository.lock(item.security()).orElseThrow(() -> new BusinessException(Failure.MISSING));
    return find(id);
  }

  private Closeout find(UUID id) {
    return repository.find(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  String contract(UUID security, String type) {
    return contracts
        .contract(security, type)
        .orElseThrow(() -> new BusinessException(Failure.MANIFEST));
  }

  @Getter
  @RequiredArgsConstructor
  enum Failure implements ErrorCode {
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "종목 또는 종료 작업을 찾을 수 없습니다."),
    CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "종목 또는 종료 작업 상태가 일치하지 않습니다."),
    UNSETTLED(HttpStatus.CONFLICT, "REDEEM-001", "미결 주문, 예약, 체결 또는 대사 작업이 있습니다."),
    PAYOUT(HttpStatus.CONFLICT, "REDEEM-002", "완료되지 않은 지급이 있습니다."),
    MANIFEST(HttpStatus.UNPROCESSABLE_CONTENT, "REDEEM-003", "소각 명세 또는 Owner 승인이 일치하지 않습니다."),
    FROZEN(HttpStatus.UNPROCESSABLE_CONTENT, "REDEEM-003", "동결이 남아 있어 전량 소각할 수 없습니다.");
    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
