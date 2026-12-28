import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BrandLogo } from "@/shared/components/BrandLogo";
import "@/features/landing/landing.css";

const SECTION_IDS = [
  "hero",
  "explore",
  "funding",
  "growth",
  "cases",
  "help",
  "start",
];
const SNAP_CLASS = "lp-snap";
/** landing.css의 헤더 높이(scroll-padding-top)와 같아야 한다. */
const HEADER_PX = 86;
/** 섹션 이동 애니메이션 동안 추가 휠 입력을 무시하는 시간 */
const MOVE_MS = 700;
const TOAST_MS = 2200;
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export default function LandingPage() {
  const [searchParams] = useSearchParams();
  const showScrollGuide = searchParams.get("guide") === "reviewer";
  const [active, setActive] = useState(0);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.add(SNAP_CLASS);
    window.scrollTo(0, 0);
    const targets = SECTION_IDS.map((id) => document.getElementById(id));
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting)
            setActive(targets.indexOf(entry.target as HTMLElement));
        }),
      { threshold: 0.55 },
    );
    targets.forEach((target) => target && observer.observe(target));

    // CSS 스냅만으로는 섹션 중간에 멈추는 브라우저가 있어(이전 섹션이 헤더 아래로 비침),
    // 데스크톱에서는 휠 한 번에 한 섹션씩 이동하고, 어긋난 채 멈추면 가장 가까운 섹션에 맞춘다.
    const sections = targets.filter((t): t is HTMLElement => t !== null);
    const desktop = window.matchMedia("(min-width: 961px)");
    const behavior: ScrollBehavior = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";
    let lockUntil = 0;
    let settleTimer: number | undefined;
    const nearest = () => {
      let best = 0;
      sections.forEach((section, index) => {
        const gap = Math.abs(section.getBoundingClientRect().top - HEADER_PX);
        if (
          gap < Math.abs(sections[best].getBoundingClientRect().top - HEADER_PX)
        )
          best = index;
      });
      return best;
    };
    const go = (index: number) => {
      sections[index]?.scrollIntoView({ behavior });
      lockUntil = Date.now() + MOVE_MS;
    };
    const onWheel = (event: WheelEvent) => {
      if (!desktop.matches || event.ctrlKey || Math.abs(event.deltaY) < 4)
        return;
      event.preventDefault();
      const now = Date.now();
      if (now < lockUntil) {
        // 관성 스크롤이 이어지는 동안에는 다음 섹션으로 넘어가지 않는다.
        lockUntil = Math.max(lockUntil, now + 120);
        return;
      }
      const next = Math.min(
        sections.length - 1,
        Math.max(0, nearest() + Math.sign(event.deltaY)),
      );
      go(next);
    };
    const onScroll = () => {
      if (window.scrollY > 0) setHasScrolled(true);
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!desktop.matches || Date.now() < lockUntil) return;
        const index = nearest();
        const gap = Math.abs(
          sections[index].getBoundingClientRect().top - HEADER_PX,
        );
        if (gap > 2) go(index);
      }, 160);
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.documentElement.classList.remove(SNAP_CLASS);
      observer.disconnect();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(settleTimer);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const soon = () => setToast("준비 중인 화면이에요.");
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  return (
    <div className="lp">
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
      >
        <filter id="creamMul" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values="0.961 0 0 0 0  0 0.961 0 0 0  0 0 0.949 0 0  0 0 0 1 0"
          />
        </filter>
      </svg>
      <header className="lp-header">
        <div className="lp-header-in">
          <Link to="/welcome" aria-label="1ST WON 사장님용 처음 화면">
            <BrandLogo audience="사장님용" />
          </Link>
          <nav className="lp-nav" aria-label="메인 메뉴">
            <Link className="lp-login" to="/login">
              로그인
            </Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero" id="hero">
          <img
            className="lp-wm"
            src={asset("assets/logo.png")}
            alt=""
            aria-hidden="true"
          />
          <div className="lp-hero-text">
            <p className="lp-eyebrow">우리투자증권의 기업금융, 1ST WON</p>
            <h1>
              사업의 다음 성장,
              <br />
              함께 준비해요.
            </h1>
            <p className="lp-lead">
              새로운 자금조달의 가능성부터
              <br />
              발행 이후의 관리까지, 함께해요.
            </p>
          </div>
          <div className="lp-art">
            <video
              src={asset("assets/hero.mp4")}
              poster={asset("img/hero.jpg")}
              autoPlay={!reduceMotion}
              muted
              loop
              playsInline
              preload="auto"
              aria-label="작업실에서 일하는 사업자들과 마스코트가 골목을 걷는 영상"
            />
          </div>
          {showScrollGuide && (
            <button
              type="button"
              className="lp-scroll-guide"
              aria-controls="explore"
              data-scroll-pending={!hasScrolled || undefined}
              onClick={() => {
                const section = document.getElementById("explore");
                section?.focus({ preventScroll: true });
                section?.scrollIntoView({
                  behavior: reduceMotion ? "auto" : "smooth",
                });
              }}
            >
              <span className="lp-scroll-guide-arrow" aria-hidden="true">
                ↓
              </span>
              아래로 스크롤해 사장님 웹 둘러보기
            </button>
          )}
        </section>

        <section className="lp-panel lp-p-stats" id="explore" tabIndex={-1}>
          <img
            className="lp-stats-wm"
            src={asset("img/wibee.png")}
            alt="위비프렌즈 캐릭터들"
            aria-hidden="true"
          />
          <div className="lp-stats">
            <h2>
              우리투자증권의 압도적인
              <br />
              고객 수와 경험,
            </h2>
            <div className="lp-stat-row">
              <div>
                <span>고객 계좌 수</span>
                <b>1,200만 +</b>
              </div>
              <div>
                <span>월간 앱 이용자 수</span>
                <b>480만 +</b>
              </div>
              <div>
                <span>누적 모집 지원 사업</span>
                <b>2,000개 +</b>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-panel lp-p-funding" id="funding">
          <div className="lp-wide">
            <h2 className="lp-bigtitle">
              우리투자증권의 압도적인 고객 수와 경험,
              <br />
              당신의 비즈니스 성장으로 이어져요
            </h2>
            <div className="lp-sechead">
              <h3>자금조달</h3>
              <p>
                꼼꼼한 심사로 완성하는 신뢰할 수 있는 모집,
                <br />
                투자자에게는 믿을 수 있는 기회가 되어 모집 성공률이 높아져요.
              </p>
            </div>
            <div className="lp-duo">
              <article className="lp-tile">
                <h4>정교한 사업 심사</h4>
                <p>
                  사업 계획과 증빙서류를 바탕으로
                  <br />
                  증권사가 꼼꼼히 심사하고
                  <br />
                  모의 가치평가까지 진행해요.
                </p>
                <img
                  className="lp-pic review"
                  src={asset("img/review.png")}
                  alt=""
                  aria-hidden="true"
                />
              </article>
              <article className="lp-tile wide">
                <div>
                  <h4>
                    믿을 수 있는
                    <br />
                    다양한 투자자
                  </h4>
                  <p>
                    우리투자증권 고객에게 사업이 소개되어 모집 목표를 향해
                    함께할 투자자를 만날 수 있어요.
                  </p>
                </div>
                <img
                  className="lp-pic phone"
                  src={asset("img/phone.png")}
                  alt=""
                  aria-hidden="true"
                />
              </article>
            </div>
          </div>
        </section>

        <section className="lp-panel lp-p-growth" id="growth">
          <div className="lp-wide">
            <div className="lp-sechead">
              <h3>성장 관리</h3>
              <p>
                발행 이후에도 이어지는 관리,
                <br />
                실적 보고부터 이익 분배까지 한 곳에서 확인하고 처리해요.
              </p>
            </div>
            <div className="lp-duo">
              <article className="lp-tile wide">
                <div>
                  <h4>간편한 실적 보고</h4>
                  <p>
                    분배 기간의 매출·비용과 진행 현황을 증빙과 함께 제출하면
                    증권사 확인 결과가 바로 반영돼요.
                  </p>
                </div>
                <img
                  className="lp-pic report"
                  src={asset("img/report.png")}
                  alt=""
                  aria-hidden="true"
                />
              </article>
              <article className="lp-tile">
                <h4>투명한 이익 분배</h4>
                <p>
                  확정된 실적에 따라 계약상
                  <br />
                  분배금을 확인하고
                  <br />
                  지급을 요청할 수 있어요.
                </p>
                <img
                  className="lp-pic payout"
                  src={asset("img/payout-icons.png")}
                  alt=""
                  aria-hidden="true"
                />
              </article>
            </div>
          </div>
        </section>

        <section className="lp-panel lp-p-cases" id="cases">
          <div className="lp-wide">
            <h2 className="lp-bigtitle dark">
              발행인의
              <br />
              성장 스토리를 확인해보세요
            </h2>
            <div className="lp-duo even">
              <article className="lp-story">
                <div className="lp-story-img a">
                  <img
                    src={asset("img/story1.jpg")}
                    alt="노트북을 보며 사업 계획을 논의하는 두 사람"
                  />
                </div>
                <p>
                  우리투자증권의 심사와 모집 절차 덕분에 시제품 이후 외주 생산
                  자금을 계획대로 모을 수 있었어요.
                </p>
                <button className="lp-link" type="button" onClick={soon}>
                  WattON Biz 사례 보기 &gt;
                </button>
              </article>
              <article className="lp-story">
                <div className="lp-story-img b">
                  <img
                    src={asset("img/story2.jpg")}
                    alt="작업실에서 태블릿으로 사업을 관리하는 사업자"
                  />
                </div>
                <p>
                  사업 등록부터 실적 보고까지 한 화면에서 처리돼서 앨범 제작
                  이후 관리가 훨씬 쉬워졌어요.
                </p>
                <button className="lp-link" type="button" onClick={soon}>
                  앨범 제작 사례 보기 &gt;
                </button>
              </article>
            </div>
          </div>
        </section>

        <section className="lp-panel lp-p-help" id="help">
          <div className="lp-wide">
            <h2 className="lp-bigtitle navy">
              발행의 시작과
              <br />
              운영을 쉽게
            </h2>
            <p className="lp-bigsub">
              가이드와 고객센터를 통해 쉽게 시작해보세요
            </p>
            <div className="lp-duo even">
              <article className="lp-help-card light">
                <h4>발행인 가이드</h4>
                <button className="lp-link" type="button" onClick={soon}>
                  자세히보기 &gt;
                </button>
                <img
                  className="lp-pic help-guide"
                  src={asset("img/help-guide.png")}
                  alt=""
                  aria-hidden="true"
                />
              </article>
              <article className="lp-help-card blue">
                <h4>발행인 고객센터</h4>
                <button className="lp-link" type="button" onClick={soon}>
                  채팅 문의하기 &gt;
                </button>
                <img
                  className="lp-pic help-chat"
                  src={asset("img/help-chat.png")}
                  alt=""
                  aria-hidden="true"
                />
              </article>
            </div>
          </div>
        </section>

        <section className="lp-panel lp-p-end" id="start">
          <div className="lp-end">
            <h2>
              우리투자증권과 함께
              <br />
              사업의 다음 성장을 시작하세요
            </h2>
            <p>
              자금조달부터 성장 관리까지, 우리투자증권이 사업의 모든 단계를
              함께합니다.
            </p>
            <div className="lp-cta" style={{ marginTop: 28 }}>
              <Link className="lp-btn primary" to="/login">
                로그인
              </Link>
              <Link className="lp-btn ghost" to="/signup">
                회원가입
              </Link>
            </div>
          </div>
          <footer className="lp-end-foot">
            <div className="footer-links">
              <Link to="/welcome">이용약관</Link>
              <Link to="/welcome">개인정보 처리방침</Link>
              <Link to="/welcome">운영 정책</Link>
            </div>
          </footer>
        </section>
      </main>

      <nav className="lp-dots" aria-label="섹션 이동">
        {SECTION_IDS.map((id, index) => (
          <a
            key={id}
            href={`#${id}`}
            className={active === index ? "on" : ""}
            aria-label={`${index + 1}번째 화면`}
            onClick={(event) => {
              event.preventDefault();
              document.getElementById(id)?.scrollIntoView({
                behavior: reduceMotion ? "auto" : "smooth",
              });
            }}
          />
        ))}
      </nav>
      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: 24,
            left: "50%",
            transform: "translateX(-50%)",
            background: "#1d2430",
            color: "#fff",
            padding: "12px 18px",
            borderRadius: 8,
            zIndex: 60,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
