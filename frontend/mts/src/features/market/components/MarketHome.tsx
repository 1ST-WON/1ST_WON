import { useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import {
  absoluteAmount,
  formatInteger,
  percentageText,
} from "@/shared/lib/money";
import { Dots, PromoStrip } from "@/shared/components/HubParts";
import InfoSheet from "@/shared/components/InfoSheet";

const indices = [
  ["코스피", "4,869.96", "267.93", "5.21"],
  ["코스닥", "645.68", "39.13", "5.71"],
  ["코스피200", "755.34", "44.23", "5.53"],
  ["코스닥150", "1,058.72", "75.38", "6.65"],
] as const;
const headlines = [
  [
    "고려아연 관련 주요 소식과 공시 살펴보기",
    "marketHeadline",
    "종목 뉴스에서 기업의 발표 자료와 공시 내용을 함께 확인할 수 있습니다.",
  ],
  [
    "국내 증시, 투자자별 순매매 동향",
    "newsMarket",
    "외국인·기관·개인의 순매매를 코스피와 코스닥으로 나누어 봅니다.",
  ],
  [
    "ETF로 보는 미국 시장의 투자 심리",
    "newsFund",
    "S&P500, 나스닥, 다우존스별 시장 심리 예시를 비교할 수 있습니다.",
  ],
  [
    "이번 주 살펴볼 기업 일정",
    "newsNorway",
    "날짜별 기업설명회와 실적 발표 일정을 살펴봅니다.",
  ],
  [
    "중소기업 투자계약증권 공개서류 안내",
    "building",
    "발행기업의 재무 정보와 사업계획을 상품 탭에서 확인할 수 있습니다.",
  ],
];
const flows = [
  ["-15162", "-11229", "21116"],
  ["-1994", "-1073", "3120"],
].map((row) => row.map((value) => BigInt(value)));
const investors = ["외국인", "기관", "개인"];
const calendar = [
  [],
  ["원테크센서 기업설명회"],
  [],
  ["해온열에너지 사업 현황 발표"],
  ["다온순환소재 실적 설명회"],
  [],
  [],
];
const etfs = [
  [
    "S&P500",
    193,
    171,
    [
      50, 34, 42, 58, 41, 62, 23, 19, 48, 80, 76, 78, 73, 80, 67, 43, 36, 24, 5,
      11, 66, 58, 30, 39, 50, 84, 62, 57, 34,
    ],
  ],
  [
    "나스닥",
    142,
    168,
    [
      42, 39, 50, 60, 54, 58, 35, 24, 34, 52, 60, 72, 65, 67, 55, 45, 31, 27,
      16, 22, 36, 49, 45, 54, 63, 52, 41, 46, 38,
    ],
  ],
  [
    "다우존스",
    116,
    95,
    [
      48, 56, 52, 67, 60, 59, 48, 44, 51, 63, 69, 59, 64, 72, 61, 54, 40, 35,
      48, 50, 64, 70, 58, 68, 60, 66, 52, 48, 57,
    ],
  ],
] as const;
function TrendLine({
  values,
  axes = false,
  label,
}: {
  values: readonly number[];
  axes?: boolean;
  label: string;
}) {
  const width = axes ? 204 : 120;
  const height = axes ? 140 : 88;
  const step = width / (values.length - 1);
  const coords = values.map((v, i) => [i * step, height * (1 - v / 100)]);
  return (
    <svg
      className="trend-line"
      viewBox={"-1 -3 " + (width + (axes ? 44 : 2)) + " " + (height + 6)}
      role="img"
      aria-label={label}
    >
      {(axes ? [80, 60, 40, 20] : [96]).map((n) => (
        <g key={n}>
          <path
            d={"M0 " + ((100 - n) * height) / 100 + "h" + width}
            stroke="#d7dfe9"
            strokeDasharray="1 2"
          />
          {axes && (
            <text
              x={width + 8}
              y={((100 - n) * height) / 100 + 3}
              fill="#778396"
              fontSize="9"
            >
              {n}.00
            </text>
          )}
        </g>
      ))}
      <polyline
        points={coords.map((p) => p.join(",")).join(" ")}
        fill="none"
        stroke={axes ? "#2962ee" : "#4282ff"}
        strokeWidth={axes ? 1.7 : 1.25}
        strokeLinejoin="round"
      />
    </svg>
  );
}
function IndexCard({
  item,
  mini,
  onClick,
  line,
}: {
  item: (typeof indices)[number];
  mini?: boolean;
  onClick: () => void;
  line?: number[];
}) {
  const [name, price, diff, pct] = item;
  return (
    <button className={"index-card" + (mini ? " mini" : "")} onClick={onClick}>
      {!mini && line && <TrendLine values={line} label={name + " 모의 추이"} />}
      <span>
        {name}
        {!mini && <small>모의 시세</small>}
      </span>
      <strong>{price}</strong>
      <em>
        ▼ {diff} (−{pct}%)
      </em>
    </button>
  );
}
const spark = [
  54, 57, 52, 60, 51, 45, 37, 53, 57, 47, 51, 42, 45, 38, 42, 46, 42, 38, 40,
  32, 36, 34, 39, 33, 43, 47, 41, 34, 36, 29, 32, 26, 27, 22, 26, 20, 16, 21,
  22, 27, 24, 30, 28,
];
function MarketMood() {
  const [selected, setSelected] = useState(0);
  const [explained, setExplained] = useState(false);
  const [name, up, down, series] = etfs[selected];
  const pct = Math.round((100 * up) / (up + down));
  return (
    <>
      <section className="hub-card mood-card">
        <div className="hub-heading">
          <h2>지표로 보는 시장</h2>
          <Artwork name="us" />
        </div>
        <span className="mood-label">패닉&amp;붐</span>
        <div className="mood-gauge">
          <svg
            viewBox="0 0 180 100"
            role="img"
            aria-label="패닉앤붐 지표 48퍼센트"
          >
            <path
              d="M18 84a72 72 0 0 1 144 0"
              pathLength="100"
              stroke="#eff1f4"
              strokeWidth="20"
              fill="none"
              strokeLinecap="round"
            />
            <path
              d="M18 84a72 72 0 0 1 144 0"
              pathLength="100"
              strokeDasharray="48 100"
              stroke="#3ba647"
              strokeWidth="20"
              fill="none"
              strokeLinecap="round"
            />
            <circle cx="85.5" cy="12.2" r="6" fill="white" />
            <text
              x="90"
              y="82"
              textAnchor="middle"
              fill="#303740"
              fontSize="32"
              fontWeight="750"
            >
              48<tspan fontSize="19">%</tspan>
            </text>
          </svg>
          <div>
            BOOM <span>PANIC</span>
          </div>
        </div>
        <h3>
          신중하고 <em>중립적</em>인 상태예요
        </h3>
        <p>
          모의 지표는 48%로 중립 구간에 있어요. 게이지에서 미국 시장의 투자
          심리가 어느 쪽에 가까운지 확인할 수 있어요.
        </p>
      </section>
      <section className="hub-card etf-card">
        <h2>
          ETF로 바라본
          <br />
          미국 개미들의 시장 심리
        </h2>
        <div className="hub-chips">
          {etfs.map(([label], i) => (
            <button
              key={label}
              aria-pressed={i === selected}
              onClick={() => setSelected(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <TrendLine values={series} axes label={name + " 모의 심리 추이"} />
        <div className="hub-heading">
          <h3>{name} 시장 심리 비율은?</h3>
          <small>11.21 기준</small>
        </div>
        <div className="sentiment">
          <div
            className="sentiment-ring"
            aria-hidden="true"
            style={{
              background:
                "conic-gradient(#2c66ed 0 " + (100 - pct) + "%, #f03b49 0)",
            }}
          />
          <div>
            <p>
              🔸 상승(매수) <b>{pct}%</b> ({up})
            </p>
            <p>
              🔹 하락(매도) <b>{100 - pct}%</b> ({down})
            </p>
          </div>
        </div>
        <button
          className="method-link"
          aria-expanded={explained}
          onClick={() => setExplained(!explained)}
        >
          심리지수는 어떻게 만들어질까요?
        </button>
        {explained && (
          <p className="hub-explain">
            이 예시에서는 상승·하락 두 그룹의 건수를 합산하고 각 그룹의 비율을
            반올림해 표시합니다. 선 차트는 기간별 모의 심리 지수입니다.
          </p>
        )}
      </section>
    </>
  );
}

export default function MarketHome({
  navigate,
}: {
  navigate: (page: string) => void;
}) {
  const [news, setNews] = useState(0);
  const [list, setList] = useState(false);
  const [day, setDay] = useState(0);
  const [sheet, setSheet] = useState<{ title: string; body: string } | null>(
    null,
  );
  const open = (title: string, body: string) => setSheet({ title, body });
  const indexInfo = (item: (typeof indices)[number]) =>
    open(
      item[0],
      "모의 지수 " +
        item[1] +
        " · 전일 대비 −" +
        item[2] +
        " (−" +
        item[3] +
        "%)",
    );
  const flowInfo = (i: number) =>
    investors
      .map((label, k) => label + " " + formatInteger(flows[i][k]) + "억 원")
      .join(" · ");
  return (
    <main className="won-hub market-home" aria-label="시장 홈">
      <PromoStrip start={2} />
      <div className="index-rail">
        {indices.slice(0, 2).map((item, i) => (
          <IndexCard
            item={item}
            key={item[0]}
            line={i ? spark.map((v, k) => v + (k < 8 ? 6 : -2)) : spark}
            onClick={() => indexInfo(item)}
          />
        ))}
        <div className="index-pair">
          {indices.slice(2).map((item) => (
            <IndexCard
              key={item[0]}
              item={item}
              mini
              onClick={() => indexInfo(item)}
            />
          ))}
        </div>
      </div>
      <section className="hub-card">
        <div className="hub-heading">
          <h2>지금 시장은?</h2>
          <button
            className="news-list-button"
            aria-label="시장 뉴스 목록"
            aria-expanded={list}
            onClick={() => setList(!list)}
          >
            ☷
          </button>
        </div>
        {list ? (
          <div className="market-news-list">
            {headlines.map(([title], i) => (
              <button
                key={title}
                onClick={() => {
                  setNews(i);
                  setList(false);
                }}
              >
                {title}
              </button>
            ))}
          </div>
        ) : (
          <>
            <button
              className="headline-link"
              onClick={() => open(headlines[news][0], headlines[news][2])}
            >
              <span>{headlines[news][0]}</span>
              <Artwork name={headlines[news][1]} />
            </button>
            <Dots
              count={headlines.length}
              index={news}
              onChange={setNews}
              label="시장 뉴스"
            />
          </>
        )}
      </section>
      <section className="hub-card">
        <div className="hub-heading">
          <h2>국내증시 동향</h2>
          <small>금액(억) · 11.22 기준</small>
        </div>
        <div className="flow-pair">
          {flows.map((values, i) => (
            <div key={i}>
              <button
                onClick={() => open(indices[i][0] + " 수급", flowInfo(i))}
              >
                {indices[i][0]} ›
              </button>
              <div className="flow-bars">
                {values.map((v, k) => (
                  <div key={k}>
                    <span>{formatInteger(v)}</span>
                    <i
                      style={{
                        height:
                          "calc(13cqw * " +
                          percentageText(
                            absoluteAmount(v),
                            values
                              .map(absoluteAmount)
                              .reduce((max, amount) =>
                                max > amount ? max : amount,
                              ),
                          ) +
                          " / 100)",
                        background: v < BigInt(0) ? "#2964ec" : "#f23848",
                      }}
                    />
                    <small>{investors[k]}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button
          className="hub-more"
          onClick={() =>
            open(
              "국내증시 동향",
              "코스피 · " + flowInfo(0) + "\n\n코스닥 · " + flowInfo(1),
            )
          }
        >
          더 보기 <Icon name="chevron" size={15} />
        </button>
      </section>
      <section className="hub-card">
        <div className="hub-heading">
          <h2>이번 주 일정</h2>
          <small>● 종목 관련 일정</small>
        </div>
        <div className="week-strip">
          {Array.from("일월화수목금토", (weekday, i) => (
            <button key={i} aria-pressed={i === day} onClick={() => setDay(i)}>
              {weekday}
              <strong>{22 + i}</strong>
              <i>{calendar[i].length ? "●" : " "}</i>
            </button>
          ))}
        </div>
        {calendar[day].length ? (
          <p className="week-event">
            11월 {day + 22}일 · {calendar[day][0]}
          </p>
        ) : (
          <div className="week-empty">
            <Artwork name="weekEmpty" />
            <p>등록된 일정이 없어요</p>
          </div>
        )}
      </section>
      <MarketMood />
      <button className="pb-link" onClick={() => navigate("stocks")}>
        국내·해외 종목 찾기 <Icon name="chevron" size={17} />
      </button>
      {sheet && (
        <InfoSheet title={sheet.title} close={() => setSheet(null)}>
          <p>{sheet.body}</p>
        </InfoSheet>
      )}
    </main>
  );
}
