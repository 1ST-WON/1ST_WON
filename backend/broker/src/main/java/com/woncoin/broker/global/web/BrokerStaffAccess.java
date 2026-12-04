package com.woncoin.broker.global.web;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class BrokerStaffAccess {

  private final JdbcClient jdbc;

  public void lockActiveStaff(String actor) {
    var staff =
        jdbc.sql(
                """
                SELECT id FROM broker.users
                WHERE id = :id AND role = 'STAFF' AND status = 'ACTIVE' FOR SHARE
                """)
            .param("id", Long.parseLong(actor))
            .query(Long.class)
            .optional();
    if (staff.isEmpty()) {
      throw new BusinessException(CommonErrorCode.ACCESS_DENIED);
    }
  }

  public void requireActiveStaff(String actor) {
    boolean active =
        jdbc.sql(
                """
                SELECT EXISTS (
                  SELECT 1 FROM broker.users WHERE id = :id AND role = 'STAFF' AND status = 'ACTIVE'
                )
                """)
            .param("id", Long.parseLong(actor))
            .query(Boolean.class)
            .single();
    if (!active) {
      throw new BusinessException(CommonErrorCode.ACCESS_DENIED);
    }
  }
}
