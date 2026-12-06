import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const proxy = {
  "/issuer/api/": {
    target: "http://127.0.0.1:8081",
    rewrite: (path: string) => path.slice("/issuer".length),
    // 백엔드가 준 refresh 쿠키 경로(/api/v1/issuer/auth)를 브라우저가 보내는 경로로 바꾼다. nginx의 proxy_cookie_path와 같다.
    cookiePathRewrite: { "/api/v1/issuer/auth": "/issuer/api/v1/issuer/auth" },
  },
};

export default defineConfig({
  base: "/issuer/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 3001, strictPort: true, proxy },
  preview: { port: 3001, strictPort: true, proxy },
});
