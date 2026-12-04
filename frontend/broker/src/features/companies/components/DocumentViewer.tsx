import { createContext, useContext, useState, type ReactNode } from "react";
import { CheckIcon, DownloadIcon, FileTextIcon } from "@/shared/ui/icons";
import type { OcrRow } from "../ocr";
import type { CompanyEvidence } from "../types";

interface ViewerContextValue {
  evidences: CompanyEvidence[];
  ocr: Record<string, OcrRow[]>;
  selectedId: string | undefined;
  select: (id: string) => void;
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

function useViewer() {
  const value = useContext(ViewerContext);
  if (!value)
    throw new Error("DocumentViewerProvider 안에서만 사용할 수 있습니다.");
  return value;
}

/** 제출 서류 목록과 문서 미리보기가 같은 선택 상태를 쓰도록 묶는다. */
export function DocumentViewerProvider({
  evidences,
  ocr,
  children,
}: {
  evidences: CompanyEvidence[];
  ocr: Record<string, OcrRow[]>;
  children: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string | undefined>(
    evidences[0]?.id,
  );
  return (
    <ViewerContext.Provider
      value={{ evidences, ocr, selectedId, select: setSelectedId }}
    >
      {children}
    </ViewerContext.Provider>
  );
}

const panel = "rounded-xl border border-line bg-white px-4 py-4";

export function SubmittedDocuments() {
  const { evidences, selectedId, select } = useViewer();
  return (
    <section aria-label="제출 서류" className={panel}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-body font-bold">
          <FileTextIcon className="h-5 w-5 text-accent" />
          제출 서류
          <span className="text-caption font-normal text-muted">
            총 {evidences.length}건
          </span>
        </h3>
        <button
          type="button"
          disabled
          title="시연 데이터라 내려받을 파일이 없습니다."
          className="flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-caption font-medium text-muted disabled:cursor-not-allowed"
        >
          전체 다운로드
          <DownloadIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      {evidences.length === 0 ? (
        <p className="py-6 text-center text-small text-muted">
          제출된 서류가 없습니다.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {evidences.map((evidence) => {
            const selected = evidence.id === selectedId;
            return (
              <li key={evidence.id}>
                <button
                  type="button"
                  onClick={() => select(evidence.id)}
                  aria-pressed={selected}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-small transition ${
                    selected
                      ? "border-accent bg-[#e6f1f8]"
                      : "border-line hover:border-accent/50 hover:bg-[#f7f9fd]"
                  }`}
                >
                  <FileTextIcon className="h-4 w-4 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate font-medium">
                    {evidence.fileName}
                  </span>
                  <span className="shrink-0 text-caption tabular-nums text-muted">
                    ({evidence.size})
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const stateStyle: Record<OcrRow["state"], string> = {
  match: "text-emerald-600",
  review: "text-amber-600",
  info: "text-muted",
};

export function DocumentPreview() {
  const { evidences, ocr, selectedId } = useViewer();
  const [tab, setTab] = useState<"preview" | "ocr">("preview");
  const evidence = evidences.find((item) => item.id === selectedId);
  const rows = (selectedId && ocr[selectedId]) || [];

  const tabClass = (active: boolean) =>
    `flex-1 border-b-2 px-3 py-2 text-small font-bold transition ${
      active
        ? "border-accent text-accent"
        : "border-transparent text-muted hover:text-foreground"
    }`;

  return (
    <section aria-label="문서 미리보기 / 추출정보" className={panel}>
      <h3 className="flex items-center gap-2 text-body font-bold">
        <FileTextIcon className="h-5 w-5 text-accent" />
        문서 미리보기 / 추출정보
      </h3>
      <div role="tablist" className="mt-3 flex border-b border-line">
        <button
          role="tab"
          type="button"
          aria-selected={tab === "preview"}
          onClick={() => setTab("preview")}
          className={tabClass(tab === "preview")}
        >
          문서 미리보기
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={tab === "ocr"}
          onClick={() => setTab("ocr")}
          className={tabClass(tab === "ocr")}
        >
          OCR 추출정보
        </button>
      </div>

      {!evidence ? (
        <p className="py-10 text-center text-small text-muted">
          선택한 서류가 없습니다.
        </p>
      ) : tab === "preview" ? (
        <div className="mt-3 rounded-lg bg-[#eef1f6] p-3">
          <div className="mx-auto flex aspect-[3/4] max-w-[220px] flex-col gap-2 rounded bg-white px-4 py-5 shadow-card">
            <p className="text-center text-caption font-bold">
              {evidence.name}
            </p>
            <div className="mt-1 flex flex-col gap-1.5" aria-hidden="true">
              {[90, 70, 85, 60, 80, 50, 75, 65].map((width, index) => (
                <span
                  key={index}
                  className="h-1.5 rounded bg-[#e3e7ee]"
                  style={{ width: `${width}%` }}
                />
              ))}
            </div>
          </div>
          <p className="mt-2 text-center text-caption text-muted">
            시연용 미리보기 · {evidence.fileName}
          </p>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-small font-bold">주요 추출정보 (OCR)</p>
          <dl className="mt-2 divide-y divide-line">
            {rows.map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-[88px_1fr_auto] items-start gap-2 py-2 text-small"
              >
                <dt className="text-muted">{row.label}</dt>
                <dd className="font-medium">{row.value}</dd>
                {row.state !== "info" && (
                  <dd
                    className={`flex items-center gap-0.5 whitespace-nowrap text-caption font-bold ${stateStyle[row.state]}`}
                  >
                    {row.state === "match" && (
                      <CheckIcon className="h-3.5 w-3.5" />
                    )}
                    {row.state === "match" ? "일치" : "검토 필요"}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
