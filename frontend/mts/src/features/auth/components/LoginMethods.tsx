import { useLayoutEffect, useRef, useState } from "react";
import { Artwork } from "@/shared/components/Artwork";
import { Icon } from "@/shared/components/Icon";
import "./login-sheets.css";

const methods = [
  ["우리WON인증서", "certWon"],
  ["간편비밀번호", "certPin", "simple"],
  ["금융인증서", "certFinance"],
  ["클라우드 공동인증서", "certCloud"],
  ["공동인증서", "certJoint"],
  ["패스키 · Face ID / 지문", "certWon", "passkey"],
  ["아이디·비밀번호", "certPin", "password"],
];

export default function LoginMethods({
  onChoose,
  onClose,
}: {
  onChoose: (method: string) => void;
  onClose: () => void;
}) {
  const [mock, setMock] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const shell = dialog?.closest(".app-shell");
    if (!dialog || !shell) return;
    const align = () => {
      const box = shell.getBoundingClientRect();
      Object.assign(dialog.style, {
        left: box.left + "px",
        top: box.top + "px",
        width: box.width + "px",
        height: box.height + "px",
        borderRadius: getComputedStyle(shell).borderRadius,
      });
    };
    align();
    dialog.showModal();
    const observer = new ResizeObserver(align);
    observer.observe(shell);
    window.addEventListener("resize", align);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", align);
      dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="method-overlay"
      aria-labelledby="method-heading"
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <section className="method-sheet">
        <button
          autoFocus
          className="method-close"
          aria-label="로그인 방식 선택 닫기"
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
        {mock ? (
          <>
            <h2 id="method-heading">{mock} 인증 체험</h2>
            <p>데모 인증서 · 홍길동(예시)</p>
            <p role="status">
              {confirmed
                ? "모의 인증을 완료했습니다."
                : "예시 인증서의 확인 절차를 체험합니다. 실제 로그인과 거래에는 사용할 수 없습니다."}
            </p>
            <button
              className="auth-primary"
              onClick={() => (confirmed ? setMock("") : setConfirmed(true))}
            >
              {confirmed ? "방식 선택으로" : "모의 인증 확인"}
            </button>
          </>
        ) : (
          <>
            <h2 id="method-heading">로그인 방식을 선택해 주세요</h2>
            {methods.map(([name, art, method]) => (
              <div className="method-option" key={name}>
                <button
                  className="method-row"
                  onClick={() => {
                    if (method) onChoose(method);
                    else {
                      setMock(name);
                      setConfirmed(false);
                    }
                  }}
                >
                  <Artwork name={art} />
                  <span>{name}</span>
                  {!method && <small>목업</small>}
                </button>
                {method === "simple" && (
                  <button
                    className="method-register"
                    onClick={() => onChoose("register-simple")}
                  >
                    등록하기
                  </button>
                )}
              </div>
            ))}
            <p>
              패스키는 지원 기기에서 사용할 수 있습니다. 인증서 항목은 모의
              체험용입니다.
            </p>
          </>
        )}
      </section>
    </dialog>
  );
}
