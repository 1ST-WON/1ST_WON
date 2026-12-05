import Image from "@/shared/ui/Image";
import { LoginForm } from "./LoginForm";

/**
 * 로그인 카드의 안쪽(로고, 제목, 입력란). 로그인 화면(흰 카드)과 첫 화면의 로그인 창(glass, 반투명)이 함께 쓴다.
 */
export function LoginPanel({
  titleId,
  glass = false,
}: {
  titleId?: string;
  glass?: boolean;
}) {
  return (
    <>
      <div className="flex items-center gap-2.5">
        <Image
          src={`${import.meta.env.BASE_URL}images/symbol.png`}
          alt=""
          width={34}
          height={34}
          priority
          className="h-[34px] w-[34px]"
        />
        <span
          className={`font-brand text-title-lg font-bold ${glass ? "text-white" : "text-brand"}`}
        >
          우리투자증권
        </span>
      </div>
      <h1
        id={titleId}
        className={`mt-9 text-title-lg font-bold ${glass ? "text-white" : ""}`}
      >
        현업 포털 로그인
      </h1>
      <p className={`mt-2 text-body ${glass ? "text-white/80" : "text-muted"}`}>
        우리투자증권 임직원만 이용할 수 있습니다.
      </p>

      <LoginForm glass={glass} />
    </>
  );
}
