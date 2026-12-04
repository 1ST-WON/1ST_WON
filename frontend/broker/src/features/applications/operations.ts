import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { currentUser } from "@/features/portal/data";
import { CHECKLIST_OPINION_MAX } from "./checklist";
import {
  ApplicationRuleError,
  approveIpValuation,
  confirmReview,
  receiveApplication,
  recordDocumentView,
  requestExternalValuation,
  reject,
  requestSupplement,
  returnIpValuation,
  saveChecklist,
  setDocumentStatus,
} from "./store";
import {
  type ActionResult,
  type ChecklistEntryInput,
  type DocumentStatus,
} from "./types";

const REASON_MAX_LENGTH = 500;
const APPROVER_ROLE = "심사 책임자";

async function requireSession(): Promise<ActionResult | null> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  return null;
}

function validateReason(reason: string): ActionResult | null {
  const trimmed = reason.trim();
  if (trimmed === "") return { ok: false, message: "사유를 입력해 주세요." };
  if (trimmed.length > REASON_MAX_LENGTH) {
    return {
      ok: false,
      message: `사유는 ${REASON_MAX_LENGTH}자 이내로 입력해 주세요.`,
    };
  }
  return null;
}

async function run(id: string, mutate: () => void): Promise<ActionResult> {
  const denied = await requireSession();
  if (denied) return denied;
  try {
    mutate();
  } catch (error) {
    if (error instanceof ApplicationRuleError)
      return { ok: false, message: error.message };
    throw error;
  }

  // 상세·요건 체크리스트·IP 가치평가 화면은 같은 신청 데이터를 보여 주므로 함께 갱신한다.

  return { ok: true };
}

export async function updateDocumentStatusAction(
  id: string,
  documentId: string,
  status: DocumentStatus,
): Promise<ActionResult> {
  return run(id, () =>
    setDocumentStatus(id, documentId, status, currentUser.name),
  );
}

export async function recordDocumentViewAction(
  id: string,
  documentId: string,
): Promise<ActionResult> {
  return run(id, () => recordDocumentView(id, documentId, currentUser.name));
}

export async function requestSupplementAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  const invalid = validateReason(reason);
  if (invalid) return invalid;
  return run(id, () => requestSupplement(id, reason.trim(), currentUser.name));
}

export async function receiveApplicationAction(
  id: string,
): Promise<ActionResult> {
  return run(id, () => receiveApplication(id, currentUser.name));
}

export async function confirmReviewAction(
  id: string,
  approvedAmountWon: string,
  reason: string,
): Promise<ActionResult> {
  if (currentUser.role !== APPROVER_ROLE) {
    return { ok: false, message: "심사 확정은 심사 책임자만 할 수 있습니다." };
  }
  return run(id, () =>
    confirmReview(id, { approvedAmountWon, reason }, currentUser.name),
  );
}

export async function rejectAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  if (currentUser.role !== APPROVER_ROLE) {
    return { ok: false, message: "반려는 심사 책임자만 할 수 있습니다." };
  }
  const invalid = validateReason(reason);
  if (invalid) return invalid;
  return run(id, () => reject(id, reason.trim(), currentUser.name));
}

function isChecklistEntry(value: unknown): value is ChecklistEntryInput {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.itemId === "string" &&
    (entry.result === null ||
      entry.result === "MET" ||
      entry.result === "NOT_MET") &&
    typeof entry.opinion === "string"
  );
}

export async function saveChecklistAction(
  id: string,
  entries: unknown,
): Promise<ActionResult> {
  if (!Array.isArray(entries) || !entries.every(isChecklistEntry)) {
    return { ok: false, message: "체크리스트 입력 형식이 올바르지 않습니다." };
  }
  if (
    entries.some((entry) => entry.opinion.trim().length > CHECKLIST_OPINION_MAX)
  ) {
    return {
      ok: false,
      message: `의견은 ${CHECKLIST_OPINION_MAX}자 이내로 입력해 주세요.`,
    };
  }
  return run(id, () => {
    saveChecklist(id, entries, currentUser.name);
  });
}

export async function requestExternalValuationAction(
  id: string,
): Promise<ActionResult> {
  return run(id, () => requestExternalValuation(id, currentUser.name));
}

export async function approveIpValuationAction(
  id: string,
): Promise<ActionResult> {
  if (currentUser.role !== APPROVER_ROLE) {
    return {
      ok: false,
      message: "IP 가치평가 승인은 심사 책임자만 할 수 있습니다.",
    };
  }
  return run(id, () => approveIpValuation(id, currentUser.name));
}

export async function returnIpValuationAction(
  id: string,
  reason: string,
): Promise<ActionResult> {
  if (currentUser.role !== APPROVER_ROLE) {
    return {
      ok: false,
      message: "IP 가치평가 반려는 심사 책임자만 할 수 있습니다.",
    };
  }
  const invalid = validateReason(reason);
  if (invalid) return invalid;
  return run(id, () => returnIpValuation(id, reason.trim(), currentUser.name));
}
