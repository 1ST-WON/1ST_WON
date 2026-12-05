import { SideIcon } from "@/features/portal/components/SideIcons";
import { PageTop } from "./PageTop";

type CustodyViewProps = {
  name: string;
  book: string;
  ledger: string;
  total: string;
  checkedAt: string;
};

// 시연 사업은 모두 대사 완료(정상) 상태만 보여 준다.
const TONE = {
  chip: "정상 관리 중",
  title: "권리 기록을 꼼꼼하게 확인했어요",
  sub: "계좌관리기관의 대사 결과를 기준으로 안내합니다.",
  mid: "✓",
  midText: "대사 확인",
  recon: "정상 관리 중",
  tag: "계좌관리기관 확인",
};

function LedgerBox({
  icon,
  name,
  quantity,
  sub,
}: {
  icon: "doc" | "chart";
  name: string;
  quantity: string;
  sub: string;
}) {
  return (
    <div className="cs-box">
      <i>
        <SideIcon name={icon} />
      </i>
      <b>{name}</b>
      <div className="cs-qty">
        {quantity}
        <small>{quantity === "-" ? "" : "좌"}</small>
      </div>
      <span>{sub}</span>
    </div>
  );
}

function ListItem({
  icon,
  title,
  text,
}: {
  icon: "swap" | "lock" | "doc" | "shield";
  title: string;
  text: string;
}) {
  return (
    <li>
      <i>
        <SideIcon name={icon} />
      </i>
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
    </li>
  );
}

export function CustodyView({
  name,
  book,
  ledger,
  total,
  checkedAt,
}: CustodyViewProps) {
  return (
    <>
      <PageTop name={name} />
      <div className="pf-title">
        <h1>금융의 신뢰는, 보이지 않는 곳에서</h1>
      </div>
      <p className="pf-sub">
        증권의 권리 기록부터 마지막 확인까지 우리투자증권이 함께합니다.
      </p>
      <section className="cs-hero ok">
        <i className="cs-shield">
          <SideIcon name="shield" />
        </i>
        <div>
          <em>• {TONE.chip}</em>
          <h2>{TONE.title}</h2>
          <p>{TONE.sub}</p>
        </div>
      </section>
      <div className="cs-grid">
        <section className="pf-card">
          <div className="cs-head">
            <h2>두 기록, 하나의 정확한 권리</h2>
            <em className="ok">• {TONE.tag}</em>
          </div>
          <p className="cs-sub">
            우리투자증권이 계좌부와 분산원장 기록을 비교·확인합니다.
          </p>
          <div className="cs-ledgers">
            <LedgerBox
              icon="doc"
              name="증권 계좌부"
              quantity={book}
              sub="계좌관리기관 관리 기록"
            />
            <div className="cs-mid ok">
              <i>{TONE.mid}</i>
              <small>{TONE.midText}</small>
            </div>
            <LedgerBox
              icon="chart"
              name="분산원장"
              quantity={ledger}
              sub="분산원장 반영 기록"
            />
          </div>
          <div className="pf-info">
            총량 일치만으로 정상 상태를 판단하지 않습니다. 권리 기록 및 변동
            내역에 대한 증권사의 실제 대사 결과를 표시합니다.
          </div>
          <ul className="cs-list">
            <ListItem
              icon="swap"
              title="거래에 따른 권리 이전 관리"
              text="허용된 집계 범위에서 기록 반영 결과를 확인합니다."
            />
            <ListItem
              icon="lock"
              title="권리 기록의 지속적인 관리"
              text="발행인은 개별 투자자 기록을 직접 관리하지 않습니다."
            />
          </ul>
        </section>
        <section className="pf-card">
          <h2>최근 관리 결과</h2>
          <dl className="pf-lines">
            <dt>관리기관</dt>
            <dd>우리투자증권</dd>
            <dt>계좌관리기관 대사 결과</dt>
            <dd className="ok">• {TONE.recon}</dd>
            <dt>발행증권 총량</dt>
            <dd>{total}</dd>
            <dt>권리 이전 관리</dt>
            <dd className="ok">• 기록 반영 확인</dd>
            <dt>최종 확인 시점</dt>
            <dd>{checkedAt}</dd>
            <dt>조회 기준</dt>
            <dd>프로젝트 단위 집계</dd>
          </dl>
          <div className="pf-info cs-side">
            대표님은 사업에 집중하세요.
            <br />
            증권의 권리 기록과 금융 업무는 우리투자증권이 함께 관리합니다.
          </div>
        </section>
      </div>
      <div className="cs-trio">
        <ListItem
          icon="doc"
          title="정확한 권리 기록"
          text="발행 이후에도 계좌부를 책임 있게 관리합니다."
        />
        <ListItem
          icon="swap"
          title="연속성 있는 관리"
          text="거래에 따른 권리 변동을 확인합니다."
        />
        <ListItem
          icon="shield"
          title="금융기관의 책임"
          text="대사 결과와 확인 시점을 투명하게 안내합니다."
        />
      </div>
    </>
  );
}
