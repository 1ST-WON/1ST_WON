import { useState } from "react";
import { signOutIssuer } from "@/shared/api/browser-auth";

export function LogoutButton() {
  const [pending, setPending] = useState(false);

  const logout = async () => {
    setPending(true);
    try {
      await signOutIssuer();
    } finally {
      setPending(false);
    }
  };

  return (
    <button
      type="button"
      onClick={logout}
      disabled={pending}
      className="ap-logout"
    >
      로그아웃
    </button>
  );
}
