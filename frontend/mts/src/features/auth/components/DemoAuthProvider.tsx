import { useState } from "react";
import type { ReactNode } from "react";
import { DemoAuthContext } from "../hooks/demoAuth";

export default function DemoAuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [simplePassword, setSimplePassword] = useState<string | null>(null);

  return (
    <DemoAuthContext.Provider
      value={{
        hasSimplePassword: simplePassword !== null,
        setSimplePassword,
        matchesSimplePassword: (code) => simplePassword === code,
      }}
    >
      {children}
    </DemoAuthContext.Provider>
  );
}
