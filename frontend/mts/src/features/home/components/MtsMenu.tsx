import { useState } from "react";
import { Icon } from "@/shared/components/Icon";
import "./mts-menu.css";

const sections = [
  [
    "투자상품",
    [
      ["청약 신청", "subscriptions"],
      ["발행기업·상품 찾기", "tokens"],
      ["관심 발행기업", "favorites"],
      ["금융상품 안내", "guide"],
    ],
  ],
  [
    "시세·투자정보",
    [
      ["국내현재가", "samsung"],
      ["해외현재가", "overseas"],
      ["시장 종목 찾기", "stocks"],
      ["국내·해외 종목 랭킹", "discover"],
    ],
  ],
  [
    "MY·인증",
    [
      ["MY 홈", "my"],
      ["내 활동", "activity"],
      ["로그인·패스키 관리", "auth"],
    ],
  ],
] as const;
export function MtsMenu({ navigate }: { navigate: (page: string) => void }) {
  const [query, setQuery] = useState("");
  const matches = sections
    .map(
      ([group, links]) =>
        [
          group,
          links.filter(([label]) => (group + label).includes(query.trim())),
        ] as const,
    )
    .filter(([, links]) => links.length);
  return (
    <main className="products-page">
      <h1>전체 메뉴</h1>
      <label className="mts-search">
        <Icon name="search" size={18} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="메뉴 검색"
          placeholder="찾으려는 메뉴를 입력하세요"
        />
      </label>
      {matches.map(([group, links]) => (
        <section className="menu-group" key={group}>
          <h2>{group}</h2>
          {links.map(([label, path]) => (
            <button key={path} onClick={() => navigate(path)}>
              {label}
              <Icon name="chevron" size={16} />
            </button>
          ))}
        </section>
      ))}
      {!matches.length && <p className="issue-empty">검색 결과가 없습니다.</p>}
    </main>
  );
}
const categories = [
  [
    "펀드",
    "여러 투자자의 자금을 모아 주식·채권 등으로 운용하는 상품입니다.",
    "투자 대상, 보수와 환매 소요 기간",
  ],
  [
    "채권",
    "발행자가 약정한 조건에 따라 이자와 원금을 지급하는 증권입니다.",
    "발행자 신용도, 만기와 중도 매매가격",
  ],
  [
    "RP",
    "약정한 시점과 가격에 증권을 다시 매수하는 조건의 거래입니다.",
    "약정 기간, 환매 조건과 거래상대방",
  ],
  [
    "예적금",
    "약정된 조건으로 자금을 예치하거나 적립합니다.",
    "가입 기간, 중도해지 조건과 보호 여부",
  ],
  [
    "연금·IRP",
    "연금계좌 안에서 상품을 선택하고 운용합니다.",
    "납입·인출 조건, 운용상품과 수수료",
  ],
];
export function ProductGuide({
  navigate,
}: {
  navigate: (page: string) => void;
}) {
  return (
    <main className="products-page">
      <h1>금융상품 안내</h1>
      <button className="guide-link" onClick={() => navigate("issuers")}>
        중소기업 투자계약증권 살펴보기 <Icon name="chevron" size={16} />
      </button>
      {categories.map(([name, description, terms]) => (
        <details className="news-entry" key={name}>
          <summary>{name}</summary>
          <p>{description}</p>
          <small>확인 항목 · {terms}</small>
        </details>
      ))}
      <a
        className="official-guide"
        href="https://play.google.com/store/apps/details?id=com.wooriib.wonmts&hl=ko"
        target="_blank"
        rel="noreferrer"
      >
        우리WON MTS 공식 서비스 안내 ↗
      </a>
    </main>
  );
}
