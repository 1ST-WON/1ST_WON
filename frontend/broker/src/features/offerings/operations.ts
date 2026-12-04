import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { kstLocalInputToIso } from "@/shared/lib/datetime";
import { readPdfUpload } from "@/shared/lib/upload";
import { currentUser } from "@/features/portal/data";
import {
  OfferingRuleError,
  applyMockFilingResponse,
  cancelPublication,
  recordDueDiligence,
  registerProspectus,
  saveFilingDraft,
  schedulePublication,
  submitFiling,
  type MockFilingResponse,
} from "./store";
import { DUE_DILIGENCE_METHODS, type ActionResult } from "./types";

const MEMO_MAX = 500;
const SUMMARY_MAX = 2000;
const RISK_NOTICE_MIN = 20;
const RISK_NOTICE_MAX = 3000;
const FINDINGS_MAX = 1000;
const REASON_MAX = 500;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

async function run(id: string, mutate: () => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate();
  } catch (error) {
    if (error instanceof OfferingRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  return { ok: true };
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

// ── 증권신고서 ──

export async function saveFilingDraftAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const memo = text(formData, "memo");
  if (memo.length > MEMO_MAX)
    return { ok: false, message: `메모는 ${MEMO_MAX}자 이내로 입력해 주세요.` };
  const document = readPdfUpload(formData, "document", "증권신고서 파일");
  if (document && "error" in document)
    return { ok: false, message: document.error };
  return run(id, () =>
    saveFilingDraft(id, { memo, document }, currentUser.name),
  );
}

export async function submitFilingAction(id: string): Promise<ActionResult> {
  return run(id, () => submitFiling(id, currentUser.name));
}

export async function mockFilingResponseAction(
  id: string,
  response: MockFilingResponse,
  reason?: string,
): Promise<ActionResult> {
  if (!["ACCEPT", "REQUEST_CORRECTION", "MAKE_EFFECTIVE"].includes(response)) {
    return { ok: false, message: "알 수 없는 응답입니다." };
  }
  const trimmed = typeof reason === "string" ? reason.trim() : undefined;
  if (trimmed && trimmed.length > REASON_MAX) {
    return {
      ok: false,
      message: `사유는 ${REASON_MAX}자 이내로 입력해 주세요.`,
    };
  }
  return run(id, () => applyMockFilingResponse(id, response, trimmed));
}

// ── 투자설명서 ──

export async function registerProspectusAction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const summary = text(formData, "summary");
  const riskNotice = text(formData, "riskNotice");
  if (summary === "" || summary.length > SUMMARY_MAX) {
    return {
      ok: false,
      message: `상품 상세를 ${SUMMARY_MAX}자 이내로 입력해 주세요.`,
    };
  }
  if (
    riskNotice.length < RISK_NOTICE_MIN ||
    riskNotice.length > RISK_NOTICE_MAX
  ) {
    return {
      ok: false,
      message: `위험 고지문을 ${RISK_NOTICE_MIN}자 이상 ${RISK_NOTICE_MAX}자 이내로 입력해 주세요.`,
    };
  }
  const document = readPdfUpload(formData, "document", "투자설명서 파일");
  if (document && "error" in document)
    return { ok: false, message: document.error };
  return run(id, () =>
    registerProspectus(id, { summary, riskNotice, document }, currentUser.name),
  );
}

// ── 실사 기록 ──

export async function recordDueDiligenceAction(
  id: string,
  input: {
    conductedOn: string;
    method: string;
    findings: string;
    result: string;
  },
): Promise<ActionResult> {
  const conductedOn = String(input.conductedOn ?? "");
  const findings = String(input.findings ?? "").trim();
  const { method, result } = input;
  if (!DATE_PATTERN.test(conductedOn))
    return { ok: false, message: "실사일을 입력해 주세요." };
  if (!(DUE_DILIGENCE_METHODS as readonly string[]).includes(method)) {
    return { ok: false, message: "실사 방법을 선택해 주세요." };
  }
  if (result !== "NO_ISSUE" && result !== "ISSUE_FOUND")
    return { ok: false, message: "실사 결과를 선택해 주세요." };
  if (findings === "" || findings.length > FINDINGS_MAX) {
    return {
      ok: false,
      message: `주요 확인 사항을 ${FINDINGS_MAX}자 이내로 입력해 주세요.`,
    };
  }
  return run(id, () =>
    recordDueDiligence(
      id,
      {
        conductedOn,
        method: method as (typeof DUE_DILIGENCE_METHODS)[number],
        findings,
        result,
      },
      currentUser.name,
    ),
  );
}

// ── 상품 공개 ──

export async function schedulePublicationAction(
  id: string,
  input: { openAtLocal: string; closeAtLocal: string },
): Promise<ActionResult> {
  const openAt = kstLocalInputToIso(String(input.openAtLocal ?? ""));
  const closeAt = kstLocalInputToIso(String(input.closeAtLocal ?? ""));
  if (!openAt || !closeAt)
    return { ok: false, message: "청약 개시·마감 일시를 입력해 주세요." };
  return run(id, () =>
    schedulePublication(id, { openAt, closeAt }, currentUser.name),
  );
}

export async function cancelPublicationAction(
  id: string,
): Promise<ActionResult> {
  return run(id, () => cancelPublication(id, currentUser.name));
}
