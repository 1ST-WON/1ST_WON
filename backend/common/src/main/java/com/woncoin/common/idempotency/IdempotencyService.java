package com.woncoin.common.idempotency;

import static com.woncoin.common.exception.CommonErrorCode.IDEMPOTENCY_KEY_CONFLICT;
import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.common.exception.BusinessException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.MapperFeature;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.SerializationFeature;

// 서비스마다 스키마가 달라 @Service로 자동 등록하지 않고, 각 서비스가 자기 스키마로 @Bean을 만든다.
public class IdempotencyService {

  private static final Pattern SCHEMA = Pattern.compile("[a-z][a-z0-9_]{0,62}");
  private static final int MAX_KEY_LENGTH = 255;

  private final JdbcClient jdbc;
  private final ObjectMapper mapper;
  private final ObjectMapper hashMapper;
  private final String insertSql;
  private final String selectSql;
  private final String updateSql;

  // 스키마 이름만 SQL 문자열에 붙는다. 요청 값은 받지 않고, 식별자 형식이 아니면 앱 시작 단계에서 막는다.
  public IdempotencyService(String schema, JdbcClient jdbc, ObjectMapper mapper) {
    if (schema == null || !SCHEMA.matcher(schema).matches()) {
      throw new IllegalArgumentException("schema must be a lowercase SQL identifier");
    }
    this.jdbc = jdbc;
    this.mapper = mapper;
    // 같은 내용이면 속성·Map 키 순서와 관계없이 같은 해시가 나와야 해서 해시용 직렬화만 정렬한다.
    this.hashMapper =
        mapper
            .rebuild()
            .enable(MapperFeature.SORT_PROPERTIES_ALPHABETICALLY)
            .enable(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS)
            .build();
    String table = "\"" + schema + "\".idempotency_records";
    this.insertSql =
        "INSERT INTO "
            + table
            + " (actor_id, route, key, request_hash) VALUES (:actor, :route, :key, :hash)"
            + " ON CONFLICT (actor_id, route, key) DO NOTHING";
    this.selectSql =
        "SELECT request_hash, response_body FROM "
            + table
            + " WHERE actor_id = :actor AND route = :route AND key = :key";
    this.updateSql =
        "UPDATE "
            + table
            + " SET response_code = :status, response_body = CAST(:body AS JSONB)"
            + " WHERE actor_id = :actor AND route = :route AND key = :key";
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public <T> T execute(
      String actor,
      String route,
      String key,
      Object request,
      HttpStatus status,
      Class<T> type,
      Supplier<T> callback) {
    requireValidKey(key);
    try {
      String hash =
          HexFormat.of()
              .formatHex(
                  MessageDigest.getInstance("SHA-256")
                      .digest(hashMapper.writeValueAsBytes(request)));
      // 같은 키의 동시 요청은 UNIQUE 충돌에서 먼저 들어온 트랜잭션이 끝날 때까지 기다렸다가 그 결과를 읽는다.
      int inserted =
          jdbc.sql(insertSql)
              .param("actor", actor)
              .param("route", route)
              .param("key", key)
              .param("hash", hash)
              .update();
      if (inserted == 0) {
        StoredResponse previous =
            jdbc.sql(selectSql)
                .param("actor", actor)
                .param("route", route)
                .param("key", key)
                .query((row, index) -> new StoredResponse(row.getString(1), row.getString(2)))
                .single();
        if (!previous.hash().equals(hash)) {
          throw new BusinessException(IDEMPOTENCY_KEY_CONFLICT);
        }
        if (previous.body() == null) {
          throw new BusinessException(INTERNAL_ERROR);
        }
        return mapper.readValue(previous.body(), type);
      }

      T result = callback.get();
      jdbc.sql(updateSql)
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

  // 업로드처럼 트랜잭션 전에 되돌리기 어려운 일을 하는 요청은 키 형식을 먼저 확인할 수 있게 공개한다.
  public static void requireValidKey(String key) {
    if (key == null || key.isBlank() || key.length() > MAX_KEY_LENGTH) {
      throw new BusinessException(INVALID_INPUT);
    }
  }

  private record StoredResponse(String hash, String body) {}
}
