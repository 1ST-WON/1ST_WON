import { ApiError, NOT_FOUND } from "@/shared/api/errors";

// 서버 규칙(backend DocumentFile.MAX_SIZE·DocumentFormat)과 같은 값이다. 서버는 파일 앞부분 시그니처로 최종 판별한다.
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = ".pdf,.png,.jpg,.jpeg";

const ALLOWED_MIME = ["application/pdf", "image/png", "image/jpeg"];
const ALLOWED_EXTENSION = /\.(pdf|png|jpe?g)$/i;

export const MSG_FORMAT_OR_SIZE =
  "PDF·JPG·PNG 파일만, 10MB까지 올릴 수 있어요.";
export const MSG_NO_FILE = "첨부할 파일을 선택해 주세요.";
export const MSG_STORAGE =
  "파일을 저장하지 못했어요. 잠시 후 다시 첨부해 주세요.";
const MSG_NOT_FOUND =
  "대상을 찾지 못했어요. 화면을 새로고침한 뒤 다시 시도해 주세요.";

/** 올리기 전 화면 검사. 문제가 없으면 null. */
export function checkAttachment(file: File | null | undefined) {
  if (!file) return MSG_NO_FILE;
  if (file.size < 1 || file.size > MAX_ATTACHMENT_BYTES)
    return MSG_FORMAT_OR_SIZE;
  const typeOk = ALLOWED_MIME.includes(file.type);
  if (!typeOk && !ALLOWED_EXTENSION.test(file.name)) return MSG_FORMAT_OR_SIZE;
  return null;
}

/** 업로드 실패를 원인별 한 문장으로 바꾼다. 분기는 상태·code로 하고 서버 문구는 그 밖의 경우에만 보여 준다. */
export function attachmentErrorMessage(error: unknown) {
  if (!(error instanceof ApiError))
    return error instanceof Error ? error.message : "요청을 처리하지 못했어요.";
  if (error.code === "COMMON-009" || error.code === "COMMON-999")
    return MSG_STORAGE;
  if (error.code === "COMMON-001") return MSG_FORMAT_OR_SIZE;
  if (error.code === NOT_FOUND) return MSG_NOT_FOUND;
  // 본문 없이 거절되는 413은 code가 없어 상태로만 구분한다.
  if (error.status === 413) return MSG_FORMAT_OR_SIZE;
  return error.message;
}

export function fileSizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
