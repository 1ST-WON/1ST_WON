import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import "./globals.css";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route
        path="*"
        element={
          <main>
            <h1>페이지를 찾을 수 없습니다.</h1>
          </main>
        }
      />
    </Routes>
  </BrowserRouter>,
);
