import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type GuideTarget = {
  selector: string;
  heading: string;
  tip: string;
  label?: string;
  reveal?: boolean;
  firstColumn?: boolean;
  preferBeside?: boolean;
  confirm?: boolean;
};

function firstColumnBox(table: HTMLElement) {
  const header = table.querySelector("thead th");
  const viewport = table.parentElement?.getBoundingClientRect();
  if (!header || !viewport) return null;

  const column = header.getBoundingClientRect();
  const left = Math.max(column.left, viewport.left, 0);
  const right = Math.min(column.right, viewport.right, window.innerWidth);
  const top = Math.max(viewport.top, 0);
  const bottom = Math.min(
    table.getBoundingClientRect().bottom,
    viewport.bottom,
    window.innerHeight,
  );
  return right > left && bottom > top
    ? new DOMRect(left, top, right - left, bottom - top)
    : null;
}

export function GuideFocus({
  title,
  targets,
  onClose,
  onConfirm,
}: {
  title: string;
  targets: readonly GuideTarget[];
  onClose?: () => void;
  onConfirm?: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [focus, setFocus] = useState<{
    box: DOMRect;
    target: GuideTarget;
    parent: HTMLElement;
  } | null>(null);

  useEffect(() => {
    if (hidden) return;
    let frame = 0;
    let revealedAt = 0;
    let scrollAttempts = 0;
    let observed: HTMLElement | undefined;
    const resize = new ResizeObserver(schedule);
    const mutations = new MutationObserver(schedule);

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function update() {
      frame = 0;
      const parent =
        Array.from(
          document.querySelectorAll<HTMLDialogElement>("dialog[open]"),
        ).at(-1) ?? document.body;
      for (const target of targets) {
        const { selector, label } = target;
        const element = Array.from(
          parent.querySelectorAll<HTMLElement>(selector),
        ).find((node) => {
          const rect = node.getBoundingClientRect();
          return (
            (!label || node.textContent?.trim() === label) &&
            !node.matches(":disabled") &&
            !node.closest("[inert]") &&
            rect.width > 0 &&
            rect.height > 0
          );
        });
        if (!element) continue;
        if (observed !== element) {
          resize.disconnect();
          resize.observe(element);
          observed = element;
          revealedAt = performance.now();
          scrollAttempts = 0;
        }
        const box = target.firstColumn
          ? firstColumnBox(element)
          : element.getBoundingClientRect();
        if (!box) continue;
        if (
          !target.firstColumn &&
          (box.top < (target.reveal ? 75 : 0) ||
            box.bottom > window.innerHeight)
        ) {
          if (scrollAttempts < 4 && performance.now() - revealedAt < 1_500) {
            scrollAttempts++;
            element.scrollIntoView({ block: "center", behavior: "instant" });
            schedule();
          }
          if (box.bottom <= 0 || box.top >= window.innerHeight) {
            setFocus(null);
            return;
          }
        }
        setFocus((previous) =>
          previous?.target === target &&
          previous.parent === parent &&
          previous.box.x === box.x &&
          previous.box.y === box.y &&
          previous.box.width === box.width &&
          previous.box.height === box.height
            ? previous
            : { box, target, parent },
        );
        return;
      }
      resize.disconnect();
      observed = undefined;
      setFocus(null);
    }

    mutations.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "open", "checked", "aria-expanded"],
    });
    window.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    document.addEventListener("change", schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("change", schedule, true);
    };
  }, [hidden, targets]);

  if (hidden || !focus) return null;
  const { box, parent, target } = focus;
  const width = Math.min(272, window.innerWidth - 24);
  const preferBeside = target.firstColumn || target.preferBeside;
  const rightSide = preferBeside && box.right + width + 24 <= window.innerWidth;
  const leftSide = preferBeside && box.left >= width + 24;
  const left = rightSide
    ? box.right + 12
    : leftSide
      ? box.left - width - 12
      : Math.max(12, Math.min(box.left, window.innerWidth - width - 12));
  const above =
    box.bottom + 150 > window.innerHeight &&
    box.top > window.innerHeight - box.bottom;
  return createPortal(
    <div data-demo-guide className="demo-guide">
      <span
        className="demo-guide-hole"
        aria-hidden="true"
        style={{
          left: Math.max(0, box.left - 5),
          top: Math.max(0, box.top - 5),
          width: box.width + 10,
          height: box.height + 10,
        }}
      />
      <aside
        className="demo-guide-tip"
        aria-label="시연 안내"
        style={{
          left,
          width,
          ...(rightSide || leftSide
            ? {
                top: Math.max(
                  12,
                  Math.min(
                    box.top + 12,
                    window.innerHeight - (target.confirm ? 245 : 190),
                  ),
                ),
              }
            : preferBeside
              ? { bottom: 12 }
              : above
                ? { bottom: window.innerHeight - box.top + 12 }
                : { top: box.bottom + 12 }),
        }}
      >
        <header>
          <span className="demo-guide-step">{title}</span>
          <button
            type="button"
            aria-label="시연 안내 닫기"
            onClick={() => (onClose ? onClose() : setHidden(true))}
          >
            ×
          </button>
        </header>
        <div aria-live="polite">
          <strong className="demo-guide-heading">{target.heading}</strong>
          <p>{target.tip}</p>
        </div>
        {target.confirm && onConfirm && (
          <button
            type="button"
            className="demo-guide-confirm"
            onClick={onConfirm}
          >
            확인
            <span aria-hidden="true">→</span>
          </button>
        )}
      </aside>
    </div>,
    parent,
  );
}
