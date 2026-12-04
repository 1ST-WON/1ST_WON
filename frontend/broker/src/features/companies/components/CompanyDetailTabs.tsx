import { useState, type ReactNode } from "react";

type TabKey = "basic" | "docs" | "checklist" | "history";

/** 상세 패널의 탭. 각 탭의 내용은 서버에서 만들어 넘겨받는다. */
export function CompanyDetailTabs({
  basic,
  docs,
  checklist,
  history,
  docCount,
  checkDone,
  checkTotal,
}: {
  basic: ReactNode;
  docs: ReactNode;
  checklist: ReactNode;
  history: ReactNode;
  docCount: number;
  checkDone: number;
  checkTotal: number;
}) {
  const [active, setActive] = useState<TabKey>("basic");

  const tabs: Array<{ key: TabKey; label: string; content: ReactNode }> = [
    { key: "basic", label: "기본정보", content: basic },
    { key: "docs", label: `제출 서류 (${docCount})`, content: docs },
    {
      key: "checklist",
      label: `검토 체크리스트 (${checkDone}/${checkTotal})`,
      content: checklist,
    },
    { key: "history", label: "이력", content: history },
  ];
  const current = tabs.find((tab) => tab.key === active) ?? tabs[0];

  return (
    <>
      <div
        role="tablist"
        aria-label="상세 정보"
        className="mt-4 flex gap-1 border-b border-line"
      >
        {tabs.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              id={`company-tab-${tab.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls="company-tabpanel"
              onClick={() => setActive(tab.key)}
              className={`-mb-px border-b-[3px] px-5 py-3 text-body transition-colors ${
                selected
                  ? "border-accent font-bold text-accent"
                  : "border-transparent font-medium text-foreground/75 hover:text-accent"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        id="company-tabpanel"
        role="tabpanel"
        aria-labelledby={`company-tab-${current.key}`}
        className="mt-5"
      >
        {current.content}
      </div>
    </>
  );
}
