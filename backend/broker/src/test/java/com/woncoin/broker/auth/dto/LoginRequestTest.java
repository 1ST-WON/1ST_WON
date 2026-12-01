package com.woncoin.broker.auth.dto;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class LoginRequestTest {

  @Test
  void toString에는_비밀번호_평문_대신_가림값이_나온다() {
    // given
    LoginRequest request = new LoginRequest("staff01", "password1");

    // when
    String text = request.toString();

    // then
    assertThat(text).doesNotContain("password1").contains("loginId=staff01", "password=****");
  }
}
