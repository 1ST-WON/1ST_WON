import { useState } from "react";
import type { ReactNode } from "react";
import { Icon } from "@/shared/components/Icon";
import { StatusBar } from "@/shared/components/MtsNavigation";
import type { Acknowledgement } from "../hooks/offeringContext";
import type { Offering } from "../mocks/offerings";
import InfoSheet from "@/shared/components/InfoSheet";
export default function ReadinessPage({
  item,
  onBack,
  document,
  onNext,
}: {
  item: Offering;
  onBack: () => void;
  document?: {
    version: string;
    termsSummary?: string;
    opened: boolean;
    details: ReactNode;
    onOpen: () => void;
  };
  onNext: (ack: Acknowledgement) => void;
}) {
  const d = item.detail;
  const [demoOpened, setOpened] = useState(false);
  const opened = document?.opened ?? demoOpened;
  const version = document?.version ?? d.prospectus.version;
  const [sheet, setSheet] = useState(false);
  const [checked, setChecked] = useState<Partial<Record<string, boolean>>>({});
  const all = d.riskChecks.every(([key]) => checked[key]);
  const ready = opened && all;
  return (
    <div className="biz-ready">
      <header className="biz-bar">
        <StatusBar page="detail" />
        <div>
          <button aria-label="사업 상세로" onClick={onBack}>
            <Icon name="back" size={26} />
          </button>
          <h1>설명서·위험 확인</h1>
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
          {item.name} · 회차 {d.prospectus.round}
        </p>
        <button
          className="biz-doc"
          onClick={() => {
            setSheet(true);
            if (document) document.onOpen();
            else setOpened(true);
          }}
        >
          <span className="biz-doc-icon">
            <Icon name="receipt" size={24} />
          </span>
          <span>
            <strong>{d.prospectus.title}</strong>
            <small>
              {version} · {d.prospectus.tag}
            </small>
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
          {d.riskChecks.map(([key, title, body]) => (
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
          공모 회차와 설명서 버전({version})에 연결돼 청약 접수 때 함께
          전달돼요.
        </p>
      </div>
      <footer className="biz-cta">
        <button
          className="biz-go"
          disabled={!ready}
          onClick={() =>
            onNext({
              doc: version,
              read: true,
              risks: d.riskChecks.map((r) => r[0]),
            })
          }
        >
          확인하고 청약 수량 입력
        </button>
      </footer>
      {sheet && (
        <InfoSheet title={d.prospectus.title} close={() => setSheet(false)}>
          {d.docs.items.map(([title, body], index) => (
            <section key={title} className="biz-prospectus">
              <h3>{title}</h3>
              <p>
                {index === 0 && document?.termsSummary
                  ? document.termsSummary
                  : body}
              </p>
            </section>
          ))}
          {document?.details}
        </InfoSheet>
      )}
    </div>
  );
}
