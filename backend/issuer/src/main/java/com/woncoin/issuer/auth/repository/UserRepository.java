package com.woncoin.issuer.auth.repository;

import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.entity.UserStatus;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

  Optional<User> findByLoginId(String loginId);

  boolean existsByLoginId(String loginId);

  // 상태 확인과 잠금 사이에 비활성화나 같은 사용자의 다른 등록이 끼어들지 않도록 잠그면서 읽는다.
  // 엔티티로 받으면 영속성 컨텍스트에 먼저 올라온 값이 돌아올 수 있어 잠근 시점의 값만 projection으로 읽는다.
  @Query(
      value = "SELECT id, status FROM issuer.users WHERE id = :id FOR UPDATE",
      nativeQuery = true)
  Optional<LockedUser> findByIdForUpdate(@Param("id") Long id);

  interface LockedUser {

    Long getId();

    String getStatus();

    default boolean isActive() {
      return UserStatus.ACTIVE.name().equals(getStatus());
    }
  }
}
