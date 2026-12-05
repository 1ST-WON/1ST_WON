import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const proxy = {
  "/mts/api/": {
    target: "http://127.0.0.1:8083",
    rewrite: (path: string) => path.slice("/mts".length),
  },
};

export default defineConfig({
  base: "/mts/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 3003, strictPort: true, proxy },
  preview: { port: 3003, strictPort: true, proxy },
});
