package com.woncoin.issuer.report.controller;

import java.beans.PropertyEditorSupport;
import java.util.UUID;
import java.util.regex.Pattern;

// UUID.fromString은 "1-1-1-1-1"처럼 짧은 그룹도 받아 0을 채운다. 원문이 표준 형식일 때만 바꾸고, 아니면
// IllegalArgumentException으로
// 형 변환 실패(400 COMMON-001)가 되게 한다.
public final class StrictUuidEditor extends PropertyEditorSupport {

  private static final Pattern CANONICAL =
      Pattern.compile(
          "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");

  @Override
  public void setAsText(String text) {
    if (text == null || !CANONICAL.matcher(text).matches()) {
      throw new IllegalArgumentException("UUID 형식이 아니다.");
    }
    setValue(UUID.fromString(text));
  }
}
