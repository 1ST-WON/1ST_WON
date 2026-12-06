import { currentUser } from "@/features/portal/data";
import { SESSION_EXPIRED_MESSAGE, hasValidSession } from "@/shared/lib/auth";
import { readPdfUpload } from "@/shared/lib/upload";
import { OfferingRuleError, submit } from "./store";
import { ATTACHMENT_TOTAL_MAX_BYTES, type ActionResult } from "./types";

async function run(mutate: (nowIso: string) => void): Promise<ActionResult> {
  if (!(await hasValidSession()))
    return { ok: false, message: SESSION_EXPIRED_MESSAGE };
  try {
    mutate(new Date().toISOString());
  } catch (error) {
    if (error instanceof OfferingRuleError)
      return { ok: false, message: error.message };
    throw error;
  }
  // 효력이 발생하면 공모 상품 공개 요건이 바뀐다.

  return { ok: true };
}

export async function submitFilingAction(
  productNo: string,
  formData: FormData,
): Promise<ActionResult> {
  const filing = readPdfUpload(formData, "filing", "증권신고서");
  const disclosure = readPdfUpload(formData, "disclosure", "투자설명서");
  const ipValuation = readPdfUpload(formData, "ipValuation", "IP 가치평가서");
  for (const file of [filing, disclosure, ipValuation]) {
    if (file && "error" in file) return { ok: false, message: file.error };
  }
  const documents = {
    filing: filing && !("error" in filing) ? filing : undefined,
    disclosure: disclosure && !("error" in disclosure) ? disclosure : undefined,
    ipValuation:
      ipValuation && !("error" in ipValuation) ? ipValuation : undefined,
  };
  const total = [documents.filing, documents.disclosure, documents.ipValuation]
    .filter((file) => file !== undefined)
    .reduce((sum, file) => sum + Number(file.sizeBytes), 0);
  if (total > ATTACHMENT_TOTAL_MAX_BYTES)
    return {
      ok: false,
      message: "첨부 파일 합계는 10MB 이하로 올려 주세요.",
    };
  return run((now) => submit(productNo, documents, currentUser.name, now));
}
