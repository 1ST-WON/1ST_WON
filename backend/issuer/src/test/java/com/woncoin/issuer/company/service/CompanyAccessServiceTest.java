package com.woncoin.issuer.company.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.company.entity.CompanyMemberId;
import com.woncoin.issuer.company.repository.CompanyMemberRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class CompanyAccessServiceTest {

  private static final long USER_ID = 1L;
  private static final UUID COMPANY_ID = UUID.fromString("0b6a1a9e-2f4e-4c9b-9a51-3a3c2d1e0f11");

  @Mock private CompanyRepository companyRepository;
  @Mock private CompanyMemberRepository companyMemberRepository;

  @InjectMocks private CompanyAccessService companyAccessService;

  @Test
  void 멤버면_예외가_나지_않는다() {
    // given
    given(companyMemberRepository.existsById(new CompanyMemberId(COMPANY_ID, USER_ID)))
        .willReturn(true);

    // when
    Throwable thrown =
        catchThrowable(() -> companyAccessService.requireMember(USER_ID, COMPANY_ID));

    // then
    assertThat(thrown).isNull();
  }

  @Test
  void 멤버가_아니면_COMMON_004_예외가_나고_기업은_조회하지_않는다() {
    // given
    given(companyMemberRepository.existsById(new CompanyMemberId(COMPANY_ID, USER_ID)))
        .willReturn(false);

    // when
    Throwable thrown =
        catchThrowable(() -> companyAccessService.requireMember(USER_ID, COMPANY_ID));

    // then
    assertThat(thrown)
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(CommonErrorCode.NOT_FOUND);
    then(companyRepository).should(never()).findStatusByIdForShare(COMPANY_ID);
  }

  @Test
  void 승인된_기업이면_예외가_나지_않는다() {
    // given
    given(companyRepository.findStatusByIdForShare(COMPANY_ID)).willReturn(Optional.of("APPROVED"));

    // when
    Throwable thrown = catchThrowable(() -> companyAccessService.requireApproved(COMPANY_ID));

    // then
    assertThat(thrown).isNull();
  }

  @ParameterizedTest
  @ValueSource(strings = {"PENDING", "REJECTED"})
  void 승인되지_않은_기업이면_COMMON_007_예외가_난다(String status) {
    // given
    given(companyRepository.findStatusByIdForShare(COMPANY_ID)).willReturn(Optional.of(status));

    // when
    Throwable thrown = catchThrowable(() -> companyAccessService.requireApproved(COMPANY_ID));

    // then
    assertThat(thrown)
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(CommonErrorCode.BUSINESS_RULE_VIOLATION);
  }

  @Test
  void 기업이_없으면_COMMON_004_예외가_난다() {
    // given
    given(companyRepository.findStatusByIdForShare(COMPANY_ID)).willReturn(Optional.empty());

    // when
    Throwable thrown = catchThrowable(() -> companyAccessService.requireApproved(COMPANY_ID));

    // then
    assertThat(thrown)
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(CommonErrorCode.NOT_FOUND);
  }
}
