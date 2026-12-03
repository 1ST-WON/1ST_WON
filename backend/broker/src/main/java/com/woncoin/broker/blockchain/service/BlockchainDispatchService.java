package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Role;
import com.woncoin.broker.blockchain.repository.DispatchRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class BlockchainDispatchService {
  private final DispatchRepository repository;
  private final ObjectMapper mapper;

  @Transactional
  public UUID submit(DispatchRequest request) {
    if (request == null
        || request.securityId() == null
        || request.businessId() == null
        || request.operationType() == null
        || request.operationType().isBlank()
        || request.workKey() == null
        || !request.workKey().matches("0x[0-9a-f]{64}")
        || request.workKey().matches("0x0{64}")
        || request.calls() == null
        || request.calls().isEmpty()) {
      throw new BusinessException(DispatchError.INVALID);
    }
    List<Call> calls = request.calls();
    for (Call call : calls) {
      if (call == null
          || call.phase() == null
          || call.role() == null
          || call.target() == null
          || !call.target().matches("0x[0-9a-f]{40}")
          || call.target().matches("0x0{40}")
          || call.data() == null
          || !call.data().matches("0x[0-9a-f]{8}([0-9a-f]{2})*")) {
        throw new BusinessException(DispatchError.INVALID);
      }
      boolean investor = call.phase() == Phase.APPROVE_ALLOWANCE;
      if (investor != (call.role() == Role.INVESTOR)
          || investor != (call.walletBindingId() != null)
          || (investor && !call.data().startsWith("0x095ea7b3"))) {
        throw new BusinessException(DispatchError.INVALID);
      }
    }
    String payload = mapper.writeValueAsString(request);
    UUID id = repository.insertOperation(request, payload);
    if (id == null) {
      return repository
          .findMatching(request, payload)
          .orElseThrow(() -> new BusinessException(DispatchError.CONFLICT));
    }
    for (int i = 0; i < calls.size(); i++) {
      repository.addStep(id, i + 1, calls.get(i).phase().name());
    }
    repository.enqueue(id, payload);
    return id;
  }

  @Getter
  @RequiredArgsConstructor
  private enum DispatchError implements ErrorCode {
    INVALID(HttpStatus.BAD_REQUEST, "COMMON-001", "전송 요청이 올바르지 않습니다."),
    CONFLICT(HttpStatus.CONFLICT, "COMMON-006", "기존 작업의 내용과 일치하지 않습니다.");
    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
