package com.woncoin.broker.global.idempotency;

import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.function.Supplier;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class BrokerIdempotencyService {

  private final JdbcClient jdbc;
  private final ObjectMapper mapper;

  @Transactional(propagation = Propagation.MANDATORY)
  public <T> T execute(
      String actor,
      String route,
      String key,
      Object request,
      HttpStatus status,
      Class<T> type,
      Supplier<T> callback) {
    if (key == null || key.isBlank() || key.length() > 255) {
      throw new BusinessException(INVALID_INPUT);
    }
    try {
      String hash =
          HexFormat.of()
              .formatHex(
                  MessageDigest.getInstance("SHA-256").digest(mapper.writeValueAsBytes(request)));
      int inserted =
          jdbc.sql(
                  """
                  INSERT INTO broker.idempotency_records (actor_id, route, key, request_hash)
                  VALUES (:actor, :route, :key, :hash)
                  ON CONFLICT (actor_id, route, key) DO NOTHING
                  """)
              .param("actor", actor)
              .param("route", route)
              .param("key", key)
              .param("hash", hash)
              .update();
      if (inserted == 0) {
        var previous =
            jdbc.sql(
                    """
                    SELECT request_hash, response_body FROM broker.idempotency_records
                    WHERE actor_id = :actor AND route = :route AND key = :key
                    """)
                .param("actor", actor)
                .param("route", route)
                .param("key", key)
                .query((row, index) -> new StoredResponse(row.getString(1), row.getString(2)))
                .single();
        if (!previous.hash().equals(hash)) {
          throw new BusinessException(IdempotencyError.KEY_CONFLICT);
        }
        if (previous.body() == null) {
          throw new BusinessException(INTERNAL_ERROR);
        }
        return mapper.readValue(previous.body(), type);
      }

      T result = callback.get();
      jdbc.sql(
              """
              UPDATE broker.idempotency_records SET response_code = :status,
                                                   response_body = CAST(:body AS JSONB)
              WHERE actor_id = :actor AND route = :route AND key = :key
              """)
          .param("status", status.value())
          .param("body", mapper.writeValueAsString(result))
          .param("actor", actor)
          .param("route", route)
          .param("key", key)
          .update();
      return result;
    } catch (NoSuchAlgorithmException | JacksonException exception) {
      throw new BusinessException(INTERNAL_ERROR, exception);
    }
  }

  private record StoredResponse(String hash, String body) {}

  @Getter
  @RequiredArgsConstructor
  private enum IdempotencyError implements ErrorCode {
    KEY_CONFLICT(HttpStatus.CONFLICT, "COMMON-006", "같은 멱등 키가 다른 요청에 사용됐습니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
