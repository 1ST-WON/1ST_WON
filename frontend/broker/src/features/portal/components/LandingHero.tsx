import Image from "@/shared/ui/Image";
import Link from "@/shared/ui/Link";
import { useEffect, useState } from "react";
import type { HeroMedia } from "../hero-media";
import { HeroSlideMedia, useReducedMotion } from "./HeroSlideMedia";
import { LoginDialog } from "./LoginDialog";

export interface LandingSlide extends HeroMedia {
  title: string;
  lines: [string, string];
}

const INTERVAL_MS = 6_000;

/**
 * 로그인 전 첫 화면. 전체 화면 배경 위에 문구와 슬라이드 표시가 놓이고, 오른쪽 위 "로그인" 버튼으로 로그인 화면에 간다.
 */
export function LandingHero({ slides }: { slides: LandingSlide[] }) {
  const [index, setIndex] = useState(0);
  const [loginOpen, setLoginOpen] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [manualPause, setManualPause] = useState<boolean | null>(null);
  const reducedMotion = useReducedMotion();
  const paused = manualPause ?? reducedMotion;
  const multiple = slides.length > 1;
  const slide = slides[index];
  // 배너가 영상 하나뿐이면 막대는 영상이 재생된 만큼 차오른다.
  const followVideo = slides.length === 1 && slide?.kind === "video";

  useEffect(() => {
    if (!multiple || paused) return;
    const timer = window.setTimeout(() => {
      setIndex((current) => (current + 1) % slides.length);
    }, INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [multiple, paused, slides.length, index]);

  const number = (value: number) => String(value).padStart(2, "0");

  return (
    <main className="relative flex min-h-svh flex-1 overflow-hidden bg-black text-white">
      {slides.map((item, i) => (
        <HeroSlideMedia
          key={item.src}
          item={item}
          active={i === index}
          priority={i === 0}
          still={paused}
          onProgress={setVideoProgress}
        />
      ))}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/30"
      />

      <header className="absolute inset-x-0 top-0 z-10 flex h-[104px] items-center justify-between px-6 sm:px-[4vw]">
        <Link href="/" className="flex items-center gap-3.5">
          <Image
            src={`${import.meta.env.BASE_URL}images/symbol.png`}
            alt=""
            width={52}
            height={52}
            priority
            className="h-[52px] w-[52px]"
          />
          <span className="font-brand text-[30px] font-bold leading-none">
            우리투자증권
          </span>
        </Link>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => setLoginOpen(true)}
          className="flex h-11 items-center rounded-full border border-white/70 px-7 text-body font-bold transition hover:bg-white hover:text-brand"
        >
          로그인
        </button>
      </header>

      <div
        key={index}
        aria-live={paused ? "polite" : "off"}
        className="hero-slide absolute bottom-[16vh] left-6 right-6 [text-shadow:0_2px_14px_rgb(0_0_0/0.4)] sm:left-[6vw] sm:right-auto sm:max-w-[min(640px,32vw)]"
      >
        <h1 className="text-[clamp(26px,3vw,56px)] font-bold leading-[1.2] tracking-[-0.02em]">
          {slide?.title}
        </h1>
        <p className="mt-3 text-[clamp(13px,1.15vw,22px)] leading-snug text-white/95">
          {slide?.lines[0]}
          <br />
          {slide?.lines[1]}
        </p>
      </div>

      {slides.length > 0 && (
        <div className="absolute bottom-[8vh] left-6 flex items-center gap-4 text-small font-bold tabular-nums sm:left-[6vw]">
          <button
            type="button"
            disabled={!multiple}
            aria-label={
              multiple
                ? `${number(index + 1)}번 화면 (전체 ${number(slides.length)}장), 다음으로 이동`
                : "재생 진행 표시"
            }
            onClick={() => setIndex((index + 1) % slides.length)}
            className="flex h-5 w-[clamp(120px,13vw,240px)] items-center disabled:cursor-default"
          >
            <span className="relative h-1 w-full overflow-hidden rounded-full bg-white/35">
              {followVideo ? (
                <span
                  className="absolute inset-y-0 left-0 bg-accent transition-[width] duration-300 ease-linear"
                  style={{ width: `${Math.round(videoProgress * 100)}%` }}
                />
              ) : (
                <span
                  key={`${index}-${paused}`}
                  className="landing-progress absolute inset-y-0 left-0 bg-accent"
                  style={{
                    animationDuration: `${INTERVAL_MS}ms`,
                    animationPlayState: paused ? "paused" : "running",
                  }}
                />
              )}
            </span>
          </button>
          <button
            type="button"
            aria-label={paused ? "재생" : "일시정지"}
            onClick={() => setManualPause(!paused)}
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:bg-white/15"
          >
            {paused ? (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
              </svg>
            )}
          </button>
        </div>
      )}
      {loginOpen && <LoginDialog onClose={() => setLoginOpen(false)} />}
    </main>
  );
}
