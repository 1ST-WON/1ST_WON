package com.woncoin.issuer.company.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

// toString이 연락처를 찍지 않도록 직접 정의한다. 요청 객체가 로그나 예외 메시지에 실려도 개인정보가 새지 않게 하려는 것이다.
public record CreateCompanyRequest(
    @NotBlank @Pattern(regexp = "^[0-9]{10}$") @NoNullCharacter String businessNumber,
    @NotBlank @Size(max = 100) @NoNullCharacter String name,
    @NotBlank @Size(max = 50) @NoNullCharacter String representativeName,
    @NotBlank @Size(max = 50) @NoNullCharacter String managerName,
    @NotBlank @Pattern(regexp = "^[0-9-]{9,13}$") String managerPhone) {

  @Override
  public String toString() {
    return "CreateCompanyRequest[businessNumber=" + businessNumber + "]";
  }
}
