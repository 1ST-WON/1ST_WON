import Image from "@/shared/ui/Image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { HeroMedia } from "../hero-media";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** 시스템의 "움직임 줄이기" 설정 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

/**
 * 영상 배너. 보이는 동안만 재생하고, 움직임 줄이기 설정이면 첫 화면만 보여 준다.
 * 가로 영상은 배너를 꽉 채운다. 세로 영상은 잘리지 않게 오른쪽에 전체를 보여 주고
 * (왼쪽은 글씨 자리), 뒤는 같은 영상을 흐리게 깔아 채운다.
 */
function SlideVideo({
  src,
  active,
  still,
  onProgress,
}: {
  src: string;
  active: boolean;
  still: boolean;
  onProgress?: (ratio: number) => void;
}) {
  const backdrop = useRef<HTMLVideoElement>(null);
  const front = useRef<HTMLVideoElement>(null);
  const [portrait, setPortrait] = useState(false);

  useEffect(() => {
    for (const video of [backdrop.current, front.current]) {
      if (!video) continue;
      if (active && !still) void video.play().catch(() => undefined);
      else video.pause();
    }
  }, [active, still]);

  // 서버에서 그려진 뒤 이미 메타데이터가 읽힌 경우도 방향을 맞춘다.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const video = front.current;
      if (video && video.videoWidth > 0)
        setPortrait(video.videoHeight > video.videoWidth);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const preload = active ? "auto" : "metadata";
  return (
    <>
      {portrait && (
        <video
          ref={backdrop}
          src={src}
          muted
          loop
          playsInline
          preload={preload}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-90 blur-2xl"
        />
      )}
      <video
        ref={front}
        src={src}
        muted
        loop
        playsInline
        preload={preload}
        aria-hidden="true"
        onTimeUpdate={(event) => {
          const { currentTime, duration } = event.currentTarget;
          if (active && onProgress && duration > 0)
            onProgress(currentTime / duration);
        }}
        onLoadedMetadata={(event) => {
          const { videoWidth, videoHeight } = event.currentTarget;
          setPortrait(videoHeight > videoWidth);
        }}
        className={
          portrait
            ? "absolute right-[8vw] top-0 h-full w-auto max-w-[90vw]"
            : "absolute inset-0 h-full w-full object-cover object-center"
        }
      />
    </>
  );
}

/** 배너 한 장의 배경(사진 또는 영상). 보이는 장만 불투명하다. */
export function HeroSlideMedia({
  item,
  active,
  priority,
  still,
  onProgress,
}: {
  item: HeroMedia;
  active: boolean;
  priority: boolean;
  still: boolean;
  /** 영상이 재생되는 동안 진행률(0~1)을 알려 준다 */
  onProgress?: (ratio: number) => void;
}) {
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-0 transition-opacity duration-700 ${active ? "opacity-100" : "opacity-0"}`}
    >
      {item.kind === "video" ? (
        <SlideVideo
          src={item.src}
          active={active}
          still={still}
          onProgress={onProgress}
        />
      ) : item.layout === "corner" ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-b from-[#58aefb] to-[#8fcdfc]" />
          <div className="absolute bottom-0 right-[5%] aspect-[2/1] w-[min(1450px,95%)] [-webkit-mask-composite:source-in] [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_16%),linear-gradient(to_bottom,transparent,black_14%),linear-gradient(to_left,transparent,black_5%)]">
            <Image
              src={item.src}
              alt=""
              fill
              priority={priority}
              sizes="1450px"
              className="object-cover"
            />
          </div>
        </>
      ) : (
        <Image
          src={item.src}
          alt=""
          fill
          priority={priority}
          sizes="100vw"
          className="object-cover object-right"
        />
      )}
    </div>
  );
}
