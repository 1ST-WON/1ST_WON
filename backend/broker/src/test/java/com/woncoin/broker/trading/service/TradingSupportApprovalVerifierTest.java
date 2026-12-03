package com.woncoin.broker.trading.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class TradingSupportApprovalVerifierTest {

  private static final UUID SECURITY = UUID.fromString("95000000-0000-4000-8000-000000000023");
  private final JsonMapper mapper = JsonMapper.builder().build();

  @Test
  void 등록한_종목과_승인_참조가_모두_일치해야_승인한다() {
    // given
    var verifier =
        new TradingSupportApprovalVerifier("{\"" + SECURITY + "\":\"approval\"}", mapper);
    // when
    boolean approved = verifier.isApproved(SECURITY, "approval");
    // then
    assertThat(approved).isTrue();
    assertThat(verifier.isApproved(UUID.randomUUID(), "approval")).isFalse();
    assertThat(verifier.isApproved(SECURITY, "other")).isFalse();
  }

  @Test
  void 승인_설정이_비어_있으면_검증할_수_없다() {
    // given
    var verifier = new TradingSupportApprovalVerifier("{}", mapper);
    // when
    boolean configured = verifier.isConfigured();
    // then
    assertThat(configured).isFalse();
    assertThat(verifier.isApproved(SECURITY, "approval")).isFalse();
  }

  @Test
  void 같은_종목을_중복_등록하면_설정을_거절한다() {
    // given
    String duplicated = "{\"" + SECURITY + "\":\"first\",\"" + SECURITY + "\":\"second\"}";
    // when
    var error =
        assertThatIllegalStateException()
            .isThrownBy(() -> new TradingSupportApprovalVerifier(duplicated, mapper));
    // then
    error.withMessageContaining("BROKER_TRADING_SUPPORT_APPROVALS").withNoCause();
  }
}
