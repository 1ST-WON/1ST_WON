import { Icon } from "@/shared/components/Icon";
import type { IconName } from "@/shared/components/Icon";
import "./login-gate.css";

export default function LoginGate({
  title,
  text,
  perks,
  notice,
  onLogin,
}: {
  title: string;
  text: string;
  perks: ReadonlyArray<readonly [IconName, string]>;
  notice?: string;
  onLogin: () => void;
}) {
  return (
    <main className="gate">
      <div className="gate-art" aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}images/wibee-blue.png`} alt="" />
      </div>
      <h1>{title}</h1>
      <p>{text}</p>
      {notice && <p role="status">{notice}</p>}
      {perks.length > 0 && (
        <ul className="gate-perks">
          {perks.map(([icon, label]) => (
            <li key={label}>
              <i>
                <Icon name={icon} size={20} />
              </i>
              {label}
            </li>
          ))}
        </ul>
      )}
      <button className="gate-login" onClick={onLogin}>
        로그인하기
      </button>
    </main>
  );
}
