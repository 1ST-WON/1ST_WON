import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, RefObject } from "react";

const COLORS = [
  "#5fd0ea",
  "#ffc933",
  "#3b82f6",
  "#8fd1a6",
  "#ffb020",
  "#5aa9f5",
  "#7fdcf0",
];

// 접수 완료 시 양옆에서 터지는 폭죽. 모달 위에서도 보이도록 top layer(popover)에 올리고,
// 폰 화면(.app-shell) 영역으로만 잘라 화면 밖으로 번지지 않게 한다.
export default function Confetti({
  dialogRef,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [pieces] = useState(() =>
    ["l", "r"].flatMap((side) =>
      Array.from({ length: 46 }, (_, i) => {
        const dir = side === "l" ? 1 : -1; // 모서리에서 화면 안쪽으로 퍼진다
        const kind =
          i % 6 === 0
            ? "ribbon"
            : i % 3 === 0
              ? "dot"
              : i % 2
                ? "diamond"
                : "chip";
        const size =
          kind === "ribbon" ? 16 + Math.random() * 10 : 5 + Math.random() * 6;
        const color = COLORS[Math.floor(Math.random() * COLORS.length)];
        return {
          key: side + i,
          side,
          kind,
          style: {
            "--dx": `${dir * (-30 + Math.random() * 190)}px`,
            "--up": `${-(50 + Math.random() * 200)}px`,
            "--fall": `${40 + Math.random() * 230}px`,
            "--rot": `${(Math.random() - 0.5) * 720}deg`,
            "--delay": `${Math.random() * 0.45}s`,
            "--dur": `${2.2 + Math.random() * 1.4}s`,
            "--s": `${size}px`,
            "--c": color,
          },
        };
      }),
    ),
  );
  useLayoutEffect(() => {
    const el = box.current;
    const shell = document.querySelector(".app-shell")?.getBoundingClientRect();
    const dlg = dialogRef.current?.getBoundingClientRect();
    if (!el || !shell || !dlg) return;
    Object.assign(el.style, {
      left: shell.left + "px",
      top: shell.top + "px",
      width: shell.width + "px",
      height: shell.height + "px",
    });
    el.style.setProperty("--lx", dlg.left - shell.left + "px");
    el.style.setProperty("--rx", shell.right - dlg.right + "px");
    el.style.setProperty("--oy", dlg.top - shell.top + dlg.height * 0.3 + "px");
    if (typeof el.showPopover === "function") el.showPopover();
  }, [dialogRef]);
  return (
    <div className="confetti" popover="manual" ref={box} aria-hidden="true">
      {pieces.map((p) => (
        <i
          key={p.key}
          className={`confetti-piece ${p.kind} from-${p.side}`}
          style={p.style as CSSProperties}
        />
      ))}
    </div>
  );
}
