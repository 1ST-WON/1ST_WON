import { currentUser } from "../data";
import { DashboardBannerCarousel } from "./DashboardBannerCarousel";

// 업무 현황 맨 위 인사말 카드의 사진은 public/images/dashboard 폴더의 이미지 파일이다(이름순).
// 파일을 넣거나 빼면 카드가 넘기는 사진 장수가 바뀐다.

function loadImages(): string[] {
  return Object.keys(
    import.meta.glob("/public/images/dashboard/*.{png,jpg,jpeg,webp,avif}"),
  )
    .sort()
    .map(
      (file) => `${import.meta.env.BASE_URL}${file.slice("/public/".length)}`,
    );
}

/** 업무 현황 맨 위의 인사말 카드. 사진이 여러 장이면 자동으로 넘어간다. */
export function DashboardBanner() {
  return (
    <DashboardBannerCarousel
      images={loadImages()}
      userName={currentUser.name}
    />
  );
}
