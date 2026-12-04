package com.woncoin.issuer.global.outbox;

import java.util.Set;

// Broker와 주고받는 편지 종류다. 이름·내용은 infra/specs/02_API_SPEC.md의 우편함 표와 같아야 한다.
public final class IssuerEventTypes {

  public static final String COMPANY_REGISTRATION_REQUESTED = "COMPANY_REGISTRATION_REQUESTED";
  public static final String PROJECT_REVIEW_REQUESTED = "PROJECT_REVIEW_REQUESTED";
  public static final String PROJECT_REVIEW_SUPPLEMENTED = "PROJECT_REVIEW_SUPPLEMENTED";

  public static final String COMPANY_REGISTRATION_DECIDED = "COMPANY_REGISTRATION_DECIDED";
  public static final String PROJECT_REVIEW_STATUS_CHANGED = "PROJECT_REVIEW_STATUS_CHANGED";

  public static final Set<String> TO_BROKER =
      Set.of(COMPANY_REGISTRATION_REQUESTED, PROJECT_REVIEW_REQUESTED, PROJECT_REVIEW_SUPPLEMENTED);

  private IssuerEventTypes() {}
}
