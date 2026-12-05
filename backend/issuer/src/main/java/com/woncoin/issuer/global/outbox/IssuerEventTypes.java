package com.woncoin.issuer.global.outbox;

import java.util.Set;

// Broker와 주고받는 편지 종류다. 이름·내용은 infra/specs/02_API_SPEC.md의 우편함 표와 같아야 한다.
public final class IssuerEventTypes {

  public static final String COMPANY_REGISTRATION_REQUESTED = "COMPANY_REGISTRATION_REQUESTED";
  public static final String PROJECT_REVIEW_REQUESTED = "PROJECT_REVIEW_REQUESTED";
  public static final String PROJECT_REVIEW_SUPPLEMENTED = "PROJECT_REVIEW_SUPPLEMENTED";
  public static final String ISSUANCE_APPLICATION_SUBMITTED = "ISSUANCE_APPLICATION_SUBMITTED";
  public static final String CONTRACT_ACCEPTED = "CONTRACT_ACCEPTED";
  public static final String CONTRACT_REJECTED = "CONTRACT_REJECTED";
  public static final String PERFORMANCE_REPORT_SUBMITTED = "PERFORMANCE_REPORT_SUBMITTED";
  public static final String PAYOUT_REQUESTED = "PAYOUT_REQUESTED";

  public static final String COMPANY_REGISTRATION_DECIDED = "COMPANY_REGISTRATION_DECIDED";
  public static final String PROJECT_REVIEW_STATUS_CHANGED = "PROJECT_REVIEW_STATUS_CHANGED";
  public static final String PROJECT_OFFERING_LINKED = "PROJECT_OFFERING_LINKED";
  public static final String PROJECT_SECURITY_ISSUED = "PROJECT_SECURITY_ISSUED";
  public static final String ISSUANCE_APPLICATION_DECIDED = "ISSUANCE_APPLICATION_DECIDED";

  public static final Set<String> TO_BROKER =
      Set.of(
          COMPANY_REGISTRATION_REQUESTED,
          PROJECT_REVIEW_REQUESTED,
          PROJECT_REVIEW_SUPPLEMENTED,
          ISSUANCE_APPLICATION_SUBMITTED,
          CONTRACT_ACCEPTED,
          CONTRACT_REJECTED,
          PERFORMANCE_REPORT_SUBMITTED,
          PAYOUT_REQUESTED);

  private IssuerEventTypes() {}
}
