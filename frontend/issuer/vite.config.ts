import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const proxy = {
  "/issuer/api/": {
    target: "http://127.0.0.1:8081",
    rewrite: (path: string) => path.slice("/issuer".length),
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
