package com.woncoin.broker.securities.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.securities.dto.Securities.Create;
import com.woncoin.broker.securities.dto.Securities.Created;
import com.woncoin.broker.securities.dto.Securities.Detail;
import com.woncoin.broker.securities.dto.Securities.Filter;
import com.woncoin.broker.securities.dto.Securities.Page;
import com.woncoin.broker.securities.repository.SecurityRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.util.Set;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SecurityService {

  private static final int DEMO_FEE_RATE_BPS = 20;
  private static final Set<String> APPROVED_OFFERING_STATES =
      Set.of("FILING_APPROVED", "PUBLISHED", "OPEN", "CLOSED", "ALLOCATED", "PAYMENT_CONFIRMED");

  public static boolean acceptsOfferingStatus(String status) {
    return APPROVED_OFFERING_STATES.contains(status);
  }

  private final SecurityRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;

  @Transactional
  public Created create(String actor, String key, Create request) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/securities",
        key,
        request,
        HttpStatus.CREATED,
        Created.class,
        () -> createSecurity(request));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(String actor, Filter filter) {
    staff.requireActiveStaff(actor);
    return repository.findPage(filter);
  }

  @Transactional(readOnly = true)
  public Detail get(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return repository
        .findById(id)
        .orElseThrow(() -> new BusinessException(SecurityError.NOT_FOUND));
  }

  private Created createSecurity(Create request) {
    String status =
        repository
            .lockOfferingStatus(request.offeringId())
            .orElseThrow(() -> new BusinessException(SecurityError.OFFERING_NOT_FOUND));
    if (!acceptsOfferingStatus(status)) {
      throw new BusinessException(SecurityError.OFFERING_NOT_APPROVED);
    }
    return repository
        .create(request, DEMO_FEE_RATE_BPS)
        .orElseThrow(() -> new BusinessException(SecurityError.ALREADY_EXISTS));
  }

  @Getter
  @RequiredArgsConstructor
  private enum SecurityError implements ErrorCode {
    OFFERING_NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "공모를 찾을 수 없습니다."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "종목을 찾을 수 없습니다."),
    OFFERING_NOT_APPROVED(
        HttpStatus.UNPROCESSABLE_CONTENT, "COMMON-007", "종목을 생성할 수 있는 승인 공모가 아닙니다."),
    ALREADY_EXISTS(HttpStatus.CONFLICT, "COMMON-005", "공모에 종목이 있거나 종목 코드가 이미 사용 중입니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
