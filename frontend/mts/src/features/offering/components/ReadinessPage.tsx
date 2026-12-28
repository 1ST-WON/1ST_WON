import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import InfoSheet from "@/shared/components/InfoSheet";
import { GuideFocus } from "@/shared/GuideFocus";
import type { Acknowledgement } from "../hooks/offeringContext";
import "@/shared/guide-focus.css";

const documentGuide = [
  {
    selector: "[data-readiness-document]",
    heading: "투자설명서 읽기",
    tip: "읽기를 눌러 모집 조건과 투자 위험을 확인해요.",
  },
];
const closeDocumentGuide = [
  {
    selector: 'dialog[open] button[aria-label="닫기"]',
    heading: "설명서를 읽은 뒤 닫아 주세요",
    tip: "사업과 투자 조건을 확인했으면 위험 확인으로 돌아가요.",
  },
];
const risksGuide = [
  {
    selector: ".biz-risks li:has(input:not(:checked)) label",
    heading: "필수 투자 위험 확인하기",
    tip: "각 위험 항목을 읽고 확인해 주세요.",
  },
];
const nextGuide = [
  {
    selector: "[data-readiness-next]",
    heading: "청약 수량 입력으로 이동",
    tip: "확인을 눌러 원하는 청약 수량을 입력해요.",
  },
];

export default function ReadinessPage({
  name,
  round,
  prospectus,
  risks,
  onBack,
  document,
  nextDisabled = false,
  backDisabled = false,
  nextLabel = "확인하고 청약 수량 입력",
  notice,
  guided = false,
  onNext,
}: {
  name: string;
  round?: string;
  prospectus: {
    title: string;
    version: string;
    tag?: string;
    versionLabel?: string;
  };
  risks: readonly (readonly [string, string, string])[];
  onBack: () => void;
  document: {
    opened: boolean;
    details: ReactNode;
    onOpen: () => void;
  };
  backDisabled?: boolean;
  nextDisabled?: boolean;
  nextLabel?: string;
  notice?: ReactNode;
  guided?: boolean;
  onNext: (ack: Acknowledgement) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const [requestedDocument, setRequestedDocument] = useState(false);
  const opened = requestedDocument && document.opened;
  const { title, version, tag, versionLabel = version } = prospectus;
  const [sheet, setSheet] = useState(false);
  const [checked, setChecked] = useState<Partial<Record<string, boolean>>>({});
  const all = risks.every(([key]) => checked[key]);
  const ready = opened && all && !nextDisabled;
  const guideTargets = sheet
    ? closeDocumentGuide
    : !opened
      ? documentGuide
      : !all
        ? risksGuide
        : nextGuide;

  return (
    <div className="biz-ready">
      <header className="biz-bar">
        <StatusBar page="detail" />
        <div>
          <button
            type="button"
            aria-label="사업 상세로"
            disabled={backDisabled}
            onClick={onBack}
          >
            <Icon name="back" size={26} />
          </button>
          <h1 ref={heading} tabIndex={-1}>
            설명서·위험 확인
          </h1>
        </div>
      </header>
      <div className="biz-ready-body">
        <p className="biz-step">
          청약 준비 <b>1</b> / 3
        </p>
        <h2>
          충분히 이해한 뒤,
          <br />
          다음으로 넘어가요
        </h2>
        <p className="biz-ready-sub">
          {name}
          {round && ` · 회차 ${round}`}
        </p>
        <button
          type="button"
          className="biz-doc"
          data-readiness-document
          onClick={() => {
            setSheet(true);
            setRequestedDocument(true);
            document.onOpen();
          }}
        >
          <span className="biz-doc-icon">
            <Icon name="receipt" size={24} />
          </span>
          <span>
            <strong>{title}</strong>
            <small>{tag ? `${versionLabel} · ${tag}` : versionLabel}</small>
          </span>
          <em className={opened ? "done" : ""}>
            {opened ? "읽음" : "읽기"}
            {!opened && <Icon name="chevron" size={16} />}
          </em>
        </button>
        <div className="biz-ready-head">
          <h3>필수 위험을 확인해 주세요</h3>
          <small>모두 필수</small>
        </div>
        <ul className="biz-risks">
          {risks.map(([key, title, body]) => (
            <li key={key}>
              <label>
                <input
                  type="checkbox"
                  checked={!!checked[key]}
                  onChange={(e) =>
                    setChecked((c) => ({ ...c, [key]: e.target.checked }))
                  }
                />
                <span>
                  <strong>{title}</strong>
                  <small>{body}</small>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="biz-ready-note">
          설명서 읽기와 위험 확인을 모두 마쳐야 계속할 수 있어요. 확인 내용은
          공모와 설명서 버전({version})에 연결돼 청약 접수 때 함께 전달돼요.
        </p>
        {notice}
      </div>
      <footer className="biz-cta">
        <button
          type="button"
          className="biz-go"
          data-readiness-next
          disabled={!ready}
          onClick={() =>
            onNext({
              doc: version,
              read: true,
              risks: risks.map(([key]) => key),
            })
          }
        >
          {nextLabel}
        </button>
      </footer>
      {sheet && (
        <InfoSheet title={title} close={() => setSheet(false)}>
          {document.details}
        </InfoSheet>
      )}
      {guided && (
        <GuideFocus
          title="2단계 · MTS 청약"
          targets={guideTargets}
          waitForSplash
        />
      )}
    </div>
  );
}
