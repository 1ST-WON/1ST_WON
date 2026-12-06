/** 이름의 첫 글자와 마지막 글자만 남기고 가린다. 한 글자는 전부, 두 글자는 끝 글자만 가린다. */
export function maskName(name: string): string {
  const chars = Array.from(name.trim());
  if (chars.length <= 1) return chars.length === 0 ? "" : "*";
  if (chars.length === 2) return `${chars[0]}*`;
  return `${chars[0]}${"*".repeat(chars.length - 2)}${chars[chars.length - 1]}`;
}
