package com.woncoin.broker.auth.repository;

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
            INSERT INTO broker.sessions (user_id, token_hash, created_at, expires_at)
            VALUES (:userId, :hash, :issuedAt, :expiresAt)
            """)
        .param("userId", userId)
        .param("hash", hash)
        .param("issuedAt", Timestamp.from(issuedAt))
        .param("expiresAt", Timestamp.from(expiresAt))
        .update();
  }

  public Optional<Grant> rotate(String currentHash, String nextHash, Instant now) {
    return jdbc.sql(
            """
            UPDATE broker.sessions
            SET token_hash = :nextHash
            WHERE token_hash = :currentHash AND status = 'ACTIVE' AND expires_at > :now
            RETURNING user_id, expires_at
            """)
        .param("nextHash", nextHash)
        .param("currentHash", currentHash)
        .param("now", Timestamp.from(now))
        .query((rs, row) ->
            new Grant(rs.getLong("user_id"), rs.getTimestamp("expires_at").toInstant()))
        .optional();
  }

  public void revoke(long userId, String hash) {
    jdbc.sql(
            """
            UPDATE broker.sessions SET status = 'REVOKED'
            WHERE user_id = :userId AND token_hash = :hash AND status = 'ACTIVE'
            """)
        .param("userId", userId)
        .param("hash", hash)
        .update();
  }

  public record Grant(long userId, Instant expiresAt) {}
}
