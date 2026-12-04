package com.woncoin.broker.integration.service;

import com.woncoin.broker.company.repository.CompanyDecisionRepository;
import com.woncoin.broker.integration.dto.IssuerEvents.CompanyRegistration;
import com.woncoin.broker.integration.dto.IssuerEvents.Outcome;
import com.woncoin.broker.integration.dto.IssuerEvents.Request;
import com.woncoin.broker.integration.dto.IssuerEvents.Response;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.InboxRecorder;
import jakarta.validation.Validator;
import java.time.temporal.ChronoUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Service
@RequiredArgsConstructor
public class IssuerEventService {
  private final InboxRecorder inbox;
  private final CompanyDecisionRepository decisions;
  private final Validator validator;
  private final ObjectMapper mapper;

  @Transactional
  public Response receive(Request event) {
    var request = registration(event);
    if (!inbox.recordFirst("issuer", event.eventId())) {
      return new Response(event.eventId(), Outcome.DUPLICATE);
    }
    if (!decisions.recordRegistration(request.companyId(), request.requestedAt())) {
      log.warn(
          "이전 기업 등록 요청을 반영하지 않았다: eventId={}, eventType={}", event.eventId(), event.eventType());
      return new Response(event.eventId(), Outcome.IGNORED);
    }
    return new Response(event.eventId(), Outcome.APPLIED);
  }

  private CompanyRegistration registration(Request event) {
    if (!"COMPANY_REGISTRATION_REQUESTED".equals(event.eventType())
        || !event.payload().isObject()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    CompanyRegistration request;
    try {
      request = mapper.treeToValue(event.payload(), CompanyRegistration.class);
    } catch (JacksonException e) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT, e);
    }
    if (request == null
        || !validator.validate(request).isEmpty()
        || !request.companyId().toString().equals(event.aggregateId())
        || !request.requestedAt().equals(request.requestedAt().truncatedTo(ChronoUnit.MICROS))) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return request;
  }
}
