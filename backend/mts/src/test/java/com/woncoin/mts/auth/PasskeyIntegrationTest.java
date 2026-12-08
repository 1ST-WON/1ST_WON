package com.woncoin.mts.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.mts.auth.repository.PasskeyRepository;
import com.woncoin.mts.global.support.IntegrationTestSupport;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class PasskeyIntegrationTest extends IntegrationTestSupport {

  private static final String PATH = "/api/v1/mts/auth/passkeys";

  @Autowired private MockMvc mvc;
  @Autowired private PasskeyRepository repository;

  @Test
  void 로그인하지_않으면_등록_옵션을_받을_수_없다() throws Exception {
    // given
    var request = post(PATH + "/registration/options");

    // when
    var result = mvc.perform(request);

    // then
    result.andExpect(status().isUnauthorized());
  }

  @Test
  void 만료된_인증_요청은_거절한다() throws Exception {
    // given
    UUID id = UUID.randomUUID();
    repository.store(id, null, new byte[32], Duration.ZERO);

    // when
    var result = mvc.perform(verify(id));

    // then
    result.andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("PASSKEY-001"));
  }

  @Test
  void 인증이_실패해도_같은_요청을_재사용할_수_없다() throws Exception {
    // given
    UUID id = UUID.randomUUID();
    repository.store(id, null, new byte[32], Duration.ofMinutes(5));

    // when
    var result = mvc.perform(verify(id));

    // then
    result.andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("PASSKEY-001"));
    assertThat(repository.consume(id, null)).isEmpty();
  }

  private MockHttpServletRequestBuilder verify(UUID id) {
    return post(PATH + "/authentication/verify")
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"requestId\":\"%s\",\"credential\":{}}".formatted(id));
  }
}
