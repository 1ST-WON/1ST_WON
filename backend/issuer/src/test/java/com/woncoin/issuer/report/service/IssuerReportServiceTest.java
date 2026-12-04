package com.woncoin.issuer.report.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.report.dto.IssuerReports.Closeout;
import com.woncoin.issuer.report.dto.IssuerReports.Issuance;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

class IssuerReportServiceTest {
  private static final long ACTOR = 126;
  private static final UUID SECURITY = UUID.randomUUID();
  private static final UUID PROJECT = UUID.randomUUID();
  private final ReportAccessService access = mock(ReportAccessService.class);
  private final BrokerIssuerReportClient broker = mock(BrokerIssuerReportClient.class);
  private final IssuerReportService reports = new IssuerReportService(access, broker);

  @Test
  void 검증된_프로젝트_범위로_집계를_요청한다() {
    var result = new Issuance("COMPLETED", "10000", Instant.EPOCH);
    when(broker.project("securities", SECURITY)).thenReturn(PROJECT);
    when(broker.report(
            "securities", SECURITY, "issuance-results", PROJECT, Map.of(), Issuance.class))
        .thenReturn(result);

    assertThat(reports.issuance(ACTOR, SECURITY)).isEqualTo(result);
    verify(access).requireProject(ACTOR, PROJECT);
  }

  @Test
  void 다른_기업의_집계는_Broker에_요청하지_않는다() {
    when(broker.project("securities", SECURITY)).thenReturn(PROJECT);
    doThrow(new BusinessException(CommonErrorCode.NOT_FOUND))
        .when(access)
        .requireProject(ACTOR, PROJECT);

    assertThatThrownBy(() -> reports.issuance(ACTOR, SECURITY))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-004");
    verify(broker).project("securities", SECURITY);
    verifyNoMoreInteractions(broker);
  }

  @Test
  void 사용자_확인을_Broker_호출보다_먼저_하고_실패하면_Broker를_부르지_않는다() {
    // given
    doThrow(new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT))
        .when(access)
        .requireActiveUser(ACTOR);

    // when
    Throwable thrown = catchThrowable(() -> reports.issuance(ACTOR, SECURITY));

    // then
    assertThat(thrown).isInstanceOf(BusinessException.class).hasMessage("AUTH-002");
    verifyNoInteractions(broker);
  }

  @Test
  void 사용자_확인_뒤_프로젝트_확인_소속_확인_집계_순서로_부른다() {
    // given
    when(broker.project("securities", SECURITY)).thenReturn(PROJECT);

    // when
    reports.closeout(ACTOR, SECURITY);

    // then
    InOrder order = inOrder(access, broker);
    order.verify(access).requireActiveUser(ACTOR);
    order.verify(broker).project("securities", SECURITY);
    order.verify(access).requireProject(ACTOR, PROJECT);
    order
        .verify(broker)
        .report("securities", SECURITY, "closeout", PROJECT, Map.of(), Closeout.class);
  }

  @Test
  void 잘못된_페이지나_기간은_내부_호출_없이_거부한다() {
    assertThatThrownBy(() -> reports.events(ACTOR, SECURITY, null, null, null, 0, 101))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-001");
    assertThatThrownBy(() -> reports.trading(ACTOR, SECURITY, Instant.EPOCH, Instant.EPOCH, null))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-001");
    verifyNoInteractions(broker, access);
  }
}
