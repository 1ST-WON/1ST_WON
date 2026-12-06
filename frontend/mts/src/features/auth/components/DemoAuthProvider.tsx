import { useState } from "react";
import type { ReactNode } from "react";
import { DemoAuthContext } from "../hooks/demoAuth";

const storageKey = "mts.demo.signed-in";

export default function DemoAuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [signedIn, updateSignedIn] = useState(
    () => sessionStorage.getItem(storageKey) === "yes",
  );
  const [simplePassword, setSimplePassword] = useState<string | null>(null);

  function setSignedIn(value: boolean) {
    if (value) sessionStorage.setItem(storageKey, "yes");
    else sessionStorage.removeItem(storageKey);
    updateSignedIn(value);
  }

  return (
    <DemoAuthContext.Provider
      value={{
        signedIn,
        setSignedIn,
        hasSimplePassword: simplePassword !== null,
        setSimplePassword,
        matchesSimplePassword: (code) => simplePassword === code,
      }}
    >
      {children}
    </DemoAuthContext.Provider>
  );
}
