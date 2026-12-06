package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectStatus;
import jakarta.validation.constraints.AssertTrue;
import java.util.Arrays;
import java.util.UUID;
import java.util.regex.Pattern;

// 숫자·enum 변환기는 앞뒤 공백을 지우고 같은 이름이 여러 번 오면 첫 값만 써서, 쿼리 원문을 문자열로 받아 직접 검사한다.
// 같은 이름이 여러 번 오면 바인더가 쉼표로 이어 붙이므로 아래 형식 검사에서 걸린다.
public record ProjectSearchCondition(String status, String page, String size, String companyId) {

  private static final Pattern NON_NEGATIVE_INTEGER = Pattern.compile("0|[1-9][0-9]{0,9}");
  private static final Pattern UUID_TEXT =
      Pattern.compile(
          "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
  private static final int DEFAULT_PAGE = 0;
  private static final int DEFAULT_SIZE = 20;
  private static final int MAX_SIZE = 100;

  public ProjectSearchCondition {
    status = emptyToNull(status);
    page = emptyToNull(page);
    size = emptyToNull(size);
    companyId = emptyToNull(companyId);
  }

  public UUID companyFilter() {
    return companyId == null ? null : UUID.fromString(companyId);
  }

  public ProjectStatus statusFilter() {
    return status == null ? null : ProjectStatus.valueOf(status);
  }

  public int pageNumber() {
    return page == null ? DEFAULT_PAGE : Integer.parseInt(page);
  }

  public int pageSize() {
    return size == null ? DEFAULT_SIZE : Integer.parseInt(size);
  }

  @AssertTrue
  boolean isStatusValid() {
    return status == null
        || Arrays.stream(ProjectStatus.values()).anyMatch(value -> value.name().equals(status));
  }

  @AssertTrue
  boolean isCompanyIdValid() {
    return companyId == null || UUID_TEXT.matcher(companyId).matches();
  }

  @AssertTrue
  boolean isPageValid() {
    return page == null || (parse(page) >= 0 && parse(page) <= Integer.MAX_VALUE);
  }

  @AssertTrue
  boolean isSizeValid() {
    return size == null || (parse(size) >= 1 && parse(size) <= MAX_SIZE);
  }

  // Spring Data가 offset(page × size)을 int로 바꾸다 넘치면 500이 나서 입력 단계에서 막는다.
  @AssertTrue
  boolean isOffsetWithinIntRange() {
    if (!isPageValid() || !isSizeValid()) {
      return true;
    }
    return (long) pageNumber() * pageSize() <= Integer.MAX_VALUE;
  }

  private static long parse(String value) {
    return NON_NEGATIVE_INTEGER.matcher(value).matches() ? Long.parseLong(value) : -1;
  }

  private static String emptyToNull(String value) {
    return value == null || value.isEmpty() ? null : value;
  }
}
