package com.woncoin.mts.auth.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.mts.auth.repository.PasskeyRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.web.webauthn.api.Bytes;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PasskeyChallengeService {

  private final PasskeyRepository repository;

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public Bytes consume(UUID requestId, Long userId) {
    // 검증이 거절되어도 같은 인증 요청을 다시 사용할 수 없어야 한다.
    return repository
        .consume(requestId, userId)
        .map(Bytes::new)
        .orElseThrow(() -> new BusinessException(PasskeyErrorCode.REJECTED));
  }
}
