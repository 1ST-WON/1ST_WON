import type { PageMetadata } from "@/shared/lib/navigation";
import {
  LandingHero,
  type LandingSlide,
} from "@/features/portal/components/LandingHero";
import { loadHeroMedia } from "@/features/portal/hero-media";

export const metadata: PageMetadata = {
  title: "우리투자증권 현업 포털",
};

// 모든 배너에 같은 문구를 쓴다. 배너마다 다르게 하려면 목록에 항목을 더하면 된다(사진 순서대로, 넘치면 처음부터 다시).
const COPY: Array<Pick<LandingSlide, "title" | "lines">> = [
  {
    title: "새로운 투자의 시작, 우리투자증권",
    lines: [
      "기업의 가능성을 투자 가치로,",
      "토큰증권으로 열어가는 새로운 금융의 미래",
    ],
  },
];

// 로그인 전에 "/"로 들어오면 이 화면이 보인다(proxy가 주소는 그대로 두고 연결한다).
export default function WelcomePage() {
  const slides: LandingSlide[] = loadHeroMedia().map((media, i) => ({
    ...media,
    ...COPY[i % COPY.length],
  }));
  return <LandingHero slides={slides} />;
}
