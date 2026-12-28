const lockupUrl = new URL("../brand/1st-won-lockup.svg", import.meta.url).href;
const symbolUrl = new URL("../brand/1ST-WON-symbol.svg", import.meta.url).href;

// 넓은 화면은 lockup, 좁은 화면은 심볼만 보여 준다. 이미지는 장식이고 접근 가능한 이름은 바깥 요소 하나에 둔다.
export function BrandLogo({
  className = "",
  audience = "기업용",
}: {
  className?: string;
  audience?: string;
}) {
  return (
    <span
      role="img"
      aria-label={`1ST WON ${audience}`}
      className={`inline-flex items-center gap-2 ${className}`}
    >
      <img
        src={lockupUrl}
        alt=""
        aria-hidden="true"
        className="hidden h-8 w-auto min-[520px]:block"
      />
      <img
        src={symbolUrl}
        alt=""
        aria-hidden="true"
        className="h-8 w-auto min-[520px]:hidden"
      />
      <span
        aria-hidden="true"
        className="brand-logo-audience rounded-full border border-brand px-2 py-0.5 text-[0.7rem] leading-none font-bold text-brand"
      >
        {audience}
      </span>
    </span>
  );
}
