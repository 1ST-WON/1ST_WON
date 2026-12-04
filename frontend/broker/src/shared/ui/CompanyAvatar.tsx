// 기업마다 다른 색이 나오도록 색상 12가지 × 밝기 2가지 = 24가지 중에서 이름으로 하나를 고른다.
// 같은 기업은 항상 같은 색이고, 시연 데이터의 기업 20곳은 서로 다른 색이 되도록 SALT를 골랐다.
const HUES = [0, 20, 38, 150, 172, 192, 212, 232, 252, 272, 300, 330];
const LIGHTNESS = [34, 46];
const SLOTS = HUES.length * LIGHTNESS.length;
const SALT = 133889;

/** "(주)", "주식회사", 공백을 뺀 기업 이름. "하늘진바이오"와 "하늘진바이오(주)"는 같은 기업으로 본다. */
function plainName(name: string): string {
  return name.replace(/\(주\)|주식회사|\s/g, "") || name;
}

function hash(text: string): number {
  let h = 2166136261 ^ SALT;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  return h >>> 0;
}

function colorOf(name: string): string {
  const slot = hash(plainName(name)) % SLOTS;
  return `hsl(${HUES[slot % HUES.length]} 62% ${LIGHTNESS[Math.floor(slot / HUES.length)]}%)`;
}

/** 기업 로고 파일이 없어서 이름의 첫 글자와 이름에서 정한 색으로 원형 로고를 대신한다. */
export function CompanyAvatar({
  name,
  size = 28,
}: {
  name: string;
  size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        backgroundColor: colorOf(name),
        fontSize: size * 0.46,
      }}
      className="inline-flex shrink-0 select-none items-center justify-center rounded-full text-center font-bold leading-none text-white"
    >
      {plainName(name).charAt(0)}
    </span>
  );
}
