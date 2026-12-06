import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./globals.css";

import { queryClient } from "./shared/api/session";
import { restoreIssuerAccess } from "./shared/api/browser-auth";
const basename = import.meta.env.BASE_URL.replace(/\/$/, "");

// 새로고침 뒤 refresh 쿠키로 로그인을 되살린다. 서버 오류 등으로 실패하면 로그인 화면으로 가고 원인은 콘솔에 남긴다.
restoreIssuerAccess().catch((error: unknown) => {
  console.error("로그인 상태를 되살리지 못했습니다.", error);
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={basename}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
