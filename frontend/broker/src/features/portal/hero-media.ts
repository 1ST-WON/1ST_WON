// 배너(홈, 로그인 전 첫 화면)는 public/images/hero 폴더의 이미지(png, jpg, webp, avif)와 영상(mp4, webm) 파일이다.
// 파일을 넣거나 빼면 배너 장수가 바뀐다(이름순). 영상은 소리 없이 반복 재생된다.
const VIDEO_FILE = /\.(mp4|webm)$/i;
// 파일 이름이 -corner 로 끝나면(예: 01-group-corner.jpg) 사진을 배너 오른쪽 아래에 적당한 크기로 놓고,
// 왼쪽·위 가장자리를 하늘색 배경에 녹인다(가로로 넓고 인물이 오른쪽 아래에 있는 사진용).
const CORNER_FILE = /-corner\.[a-z0-9]+$/i;

export interface HeroMedia {
  src: string;
  kind: "image" | "video";
  /** cover: 배너 전체를 채움 / corner: 오른쪽 아래에 적당한 크기로 놓고 가장자리를 배경에 녹임 */
  layout: "cover" | "corner";
}

export function loadHeroMedia(): HeroMedia[] {
  const files = Object.keys(
    import.meta.glob("/public/images/hero/*.{png,jpg,jpeg,webp,avif,mp4,webm}"),
  )
    .sort()
    .map((file) => file.slice("/public/images/hero/".length));
  return files.map((name) => ({
    src: `${import.meta.env.BASE_URL}images/hero/${name}`,
    kind: VIDEO_FILE.test(name) ? ("video" as const) : ("image" as const),
    layout: CORNER_FILE.test(name) ? ("corner" as const) : ("cover" as const),
  }));
}
