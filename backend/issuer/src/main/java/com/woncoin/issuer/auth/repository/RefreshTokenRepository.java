package com.woncoin.issuer.auth.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class RefreshTokenRepository {
  private final JdbcClient jdbc;

  public void save(long userId, String hash, Instant issuedAt, Instant expiresAt) {
    jdbc.sql(
            """
            INSERT INTO issuer.sessions (user_id, token_hash, created_at, expires_at)
            VALUES (:userId, :hash, :issuedAt, :expiresAt)
            """)
        .param("userId", userId)
        .param("hash", hash)
        .param("issuedAt", Timestamp.from(issuedAt))
        .param("expiresAt", Timestamp.from(expiresAt))
        .update();
  }

  // 쓴 행은 ROTATED로 남기고 같은 만료 시각의 새 행을 만든다. 로그인 뒤 전체 수명은 늘어나지 않는다.
  // 같은 토큰으로 동시에 오면 행 잠금 뒤 한쪽만 ACTIVE를 보고, 다른 쪽은 재사용으로 처리된다.
  public Optional<Grant> rotate(String currentHash, String nextHash, Instant now) {
    return jdbc.sql(
            """
            WITH used AS (
              UPDATE issuer.sessions SET status = 'ROTATED'
              WHERE token_hash = :currentHash AND status = 'ACTIVE' AND expires_at > :now
              RETURNING user_id, expires_at
            )
            INSERT INTO issuer.sessions (user_id, token_hash, created_at, expires_at)
            SELECT user_id, :nextHash, :now, expires_at FROM used
            RETURNING user_id, expires_at
            """)
        .param("nextHash", nextHash)
        .param("currentHash", currentHash)
        .param("now", Timestamp.from(now))
        .query((rs, row) ->
            new Grant(rs.getLong("user_id"), rs.getTimestamp("expires_at").toInstant()))
        .optional();
  }

  public Optional<Long> findRotatedOwner(String hash) {
    return jdbc.sql(
            "SELECT user_id FROM issuer.sessions WHERE token_hash = :hash AND status = 'ROTATED'")
        .param("hash", hash)
        .query(Long.class)
        .optional();
  }

  public void revoke(long userId, String hash) {
    jdbc.sql(
            """
            UPDATE issuer.sessions SET status = 'REVOKED'
            WHERE user_id = :userId AND token_hash = :hash AND status = 'ACTIVE'
            """)
        .param("userId", userId)
        .param("hash", hash)
        .update();
  }

  public void revokeAll(long userId) {
    jdbc.sql(
            """
            UPDATE issuer.sessions SET status = 'REVOKED'
            WHERE user_id = :userId AND status = 'ACTIVE'
            """)
        .param("userId", userId)
        .update();
  }

  public record Grant(long userId, Instant expiresAt) {}
}
