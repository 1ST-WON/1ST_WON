import { useEffect, useState } from "react";
import { StatusBar } from "./MtsNavigation";
import "./splash.css";

const SHOW_MS = 5600; // SVG 한 바퀴(6.4초) 중 W 심볼이 완성돼 자리 잡을 때까지

export default function Splash() {
  const [phase, setPhase] = useState("show");
  useEffect(() => {
    if (phase !== "show") return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(
      () => setPhase("leaving"),
      reduced ? 1200 : SHOW_MS,
    );
    return () => clearTimeout(timer);
  }, [phase]);
  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = setTimeout(() => setPhase("gone"), 450);
    return () => clearTimeout(timer);
  }, [phase]);
  if (phase === "gone") return null;
  return (
    <div
      className={"splash" + (phase === "leaving" ? " leaving" : "")}
      role="status"
      aria-label="1ST WON 로딩 중"
      onClick={() => setPhase("leaving")}
    >
      <div className="splash-status">
        <StatusBar page="my" />
      </div>
      <img
        src={`${import.meta.env.BASE_URL}images/1st-won-splash.svg`}
        alt="1ST WON"
        draggable="false"
      />
      <div className="splash-foot">
        <p>
          앱을 준비하고 있어요
          <span className="splash-dots" aria-hidden="true">
            <i>.</i>
            <i>.</i>
            <i>.</i>
          </span>
        </p>
        <strong>우리투자증권</strong>
      </div>
    </div>
  );
}
