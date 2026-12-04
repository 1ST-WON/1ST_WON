package com.woncoin.broker.issuerreport.dto;

import jakarta.validation.constraints.AssertTrue;
import java.util.regex.Pattern;

// Issuer의 ReportPageCondition·CEO-004(ProjectSearchCondition)와 같은 규칙이다. 숫자 변환기는 앞뒤 공백을 지우고 같은 이름이
// 여러 번 오면 첫 값만 써서,
// 쿼리 원문을 문자열로 받아 직접 검사한다. 같은 이름이 여러 번 오면 바인더가 쉼표로 이어 붙여 형식 검사에서 걸린다.
public record ReportPageCondition(String page, String size) {

  private static final Pattern NON_NEGATIVE_INTEGER = Pattern.compile("0|[1-9][0-9]{0,9}");
  private static final int DEFAULT_PAGE = 0;
  private static final int DEFAULT_SIZE = 20;
  private static final int MAX_SIZE = 100;

  public ReportPageCondition {
    page = emptyToNull(page);
    size = emptyToNull(size);
  }

  public int pageNumber() {
    return page == null ? DEFAULT_PAGE : Integer.parseInt(page);
  }

  public int pageSize() {
    return size == null ? DEFAULT_SIZE : Integer.parseInt(size);
  }

  @AssertTrue
  boolean isPageValid() {
    return page == null || (parse(page) >= 0 && parse(page) <= Integer.MAX_VALUE);
  }

  @AssertTrue
  boolean isSizeValid() {
    return size == null || (parse(size) >= 1 && parse(size) <= MAX_SIZE);
  }

  // offset(page × size)이 Integer.MAX_VALUE를 넘지 않게 CEO-004와 같은 범위에서 막는다.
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
