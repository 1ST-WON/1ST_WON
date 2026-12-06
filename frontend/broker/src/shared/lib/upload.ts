export interface UploadedFileInfo {
  name: string;
  sizeBytes: string;
  uploadedAt: string;
  /** 열기 링크. 파일 저장소 연동 전이라 이 브라우저 탭에서만 유효한 임시 주소다. */
  url?: string;
}

export const PDF_MAX_BYTES = 20 * 1024 * 1024;

/**
 * FormData의 PDF 첨부를 검사하고 파일 정보만 돌려준다.
 * 파일 저장소 연동 전까지 본문은 저장하지 않는다.
 * 첨부가 없으면 undefined, 형식·크기가 맞지 않으면 error.
 */
export function readPdfUpload(
  formData: FormData,
  field: string,
  label: string,
): UploadedFileInfo | { error: string } | undefined {
  const file = formData.get(field);
  if (!(file instanceof File) || file.size === 0) return undefined;
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return { error: `${label}는 PDF 파일만 첨부할 수 있습니다.` };
  if (file.size > PDF_MAX_BYTES)
    return { error: `${label}는 20MB 이하로 첨부해 주세요.` };
  return {
    name: file.name,
    sizeBytes: String(file.size),
    uploadedAt: new Date().toISOString(),
    url:
      typeof URL.createObjectURL === "function"
        ? URL.createObjectURL(file)
        : undefined,
  };
}
