import Image from "@/shared/ui/Image";
import { useEffect, useState } from "react";
import { useReducedMotion } from "./HeroSlideMedia";

const INTERVAL_MS = 5_000;

export function DashboardBannerCarousel({
  images,
  userName,
}: {
  images: string[];
  userName: string;
}) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const reducedMotion = useReducedMotion();
  const multiple = images.length > 1;
  const running = multiple && !hovered && !reducedMotion;

  // 사진을 5초마다 넘긴다. 마우스를 올려 두거나 "움직임 줄이기"가 켜져 있으면 멈춘다.
  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(
      () => setIndex((current) => (current + 1) % images.length),
      INTERVAL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [running, index, images.length]);

  return (
    <section
      aria-label="인사말"
      aria-roledescription="carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="relative flex h-full min-h-[244px] overflow-hidden rounded-2xl bg-[#2f78d6] text-white shadow-card"
    >
      {images.map((src, i) => (
        <Image
          key={src}
          src={src}
          alt=""
          fill
          priority={i === 0}
          sizes="(min-width: 1280px) 720px, 100vw"
          className={`object-cover object-right transition-opacity duration-700 ${i === index ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      <div className="relative flex flex-col justify-center gap-2 px-8 py-8 [text-shadow:0_1px_8px_rgb(18_63_109/0.35)] sm:px-10">
        <p className="text-lead font-medium text-white/90">
          안녕하세요, {userName}님
        </p>
        <h1 className="text-title-lg font-bold">
          오늘도 꼼꼼한 업무,
          <br />
          든든하게 응원합니다!
        </h1>
      </div>
      {multiple && (
        <div className="absolute bottom-3.5 right-4 flex items-center gap-1.5">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-label={`${i + 1}번째 사진으로 이동`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className="flex h-4 w-4 items-center justify-center"
            >
              <span
                className={`h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/55"}`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
