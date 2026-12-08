package com.woncoin.mts.auth.repository;

import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class PasskeyRepository {

  private final JdbcClient jdbc;

  public void store(UUID id, Long userId, byte[] challenge, Duration lifetime) {
    jdbc.sql("DELETE FROM mts.passkey_challenges WHERE expires_at <= statement_timestamp()")
        .update();
    jdbc.sql(
            """
            INSERT INTO mts.passkey_challenges (id, user_id, challenge, expires_at)
            VALUES (:id, :user, :challenge, statement_timestamp() + :seconds * INTERVAL '1 second')
            """)
        .param("id", id)
        .param("user", userId, java.sql.Types.BIGINT)
        .param("challenge", challenge)
        .param("seconds", lifetime.toSeconds())
        .update();
  }

  public Optional<byte[]> consume(UUID id, Long userId) {
    return jdbc.sql(
            """
            DELETE FROM mts.passkey_challenges
            WHERE id = :id AND user_id IS NOT DISTINCT FROM :user
                AND expires_at > statement_timestamp()
            RETURNING challenge
            """)
        .param("id", id)
        .param("user", userId, java.sql.Types.BIGINT)
        .query((row, index) -> row.getBytes("challenge"))
        .optional();
  }

  public void lockRegistration(String id) {
    jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:credential, 0))")
        .param("credential", "mts:passkey:" + id)
        .query((row, index) -> index)
        .single();
  }

  public void lockCredential(String id) {
    jdbc.sql("SELECT credential_id FROM mts.user_credentials WHERE credential_id = :id FOR UPDATE")
        .param("id", id)
        .query(String.class)
        .optional();
  }
}
