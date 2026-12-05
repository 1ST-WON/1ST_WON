import { Link } from "react-router-dom";

type HomeBannerProps = {
  companyName: string;
  liveCount: number;
  prepCount: number;
  doneCount: number;
};

export function HomeBanner({
  companyName,
  liveCount,
  prepCount,
  doneCount,
}: HomeBannerProps) {
  const who = companyName.replace("(주)", "").trim();
  return (
    <section className="gp-banner gp-banner-full">
      <img
        className="gp-banner-bg"
        src={`${import.meta.env.BASE_URL}img/growth-wide.jpg`}
        alt=""
        aria-hidden="true"
      />
      <div className="gp-banner-text">
        <span className="gp-eyebrow">GROWING TOGETHER</span>
        <h2>안녕하세요, {who} 대표님</h2>
        <p>
          진행 중인 사업 {liveCount}개 · 준비 중인 사업 {prepCount}개 · 함께해
          온 사업 {doneCount}개
          <br />
          우리투자증권과 쌓아가는 금융의 기록입니다.
        </p>
      </div>
      <Link className="gp-cta gp-banner-cta" to="/projects/new">
        새로운 사업 준비하기
      </Link>
    </section>
  );
}
