import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/shared/components/Icon";

type GuideTarget = {
  selector: string;
  heading: string;
  tip: string;
  label?: string;
  scrollHint?: string;
  placement?: "left" | "right";
};

export function GuideFocus({
  title,
  targets,
  waitForSplash = false,
  onNext,
}: {
  title: string;
  targets: readonly GuideTarget[];
  waitForSplash?: boolean;
  onNext?: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [focus, setFocus] = useState<{
    box: DOMRect;
    target: GuideTarget;
    parent: HTMLElement;
    surface: HTMLElement;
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

    function handleScroll(event: Event) {
      const scroller = event.target;
      if (
        !waitForSplash &&
        scroller instanceof HTMLElement &&
        scroller.matches(".biz-scroll") &&
        scroller.scrollTop > 0
      ) {
        setHasScrolled(true);
      }
      schedule();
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
        if (
          (waitForSplash || target.scrollHint) &&
          document.querySelector(".splash")
        ) {
          setFocus(null);
          return;
        }
        if (observed !== element) {
          resize.disconnect();
          resize.observe(element);
          observed = element;
          revealedAt = performance.now();
          scrollAttempts = 0;
        }
        const box = element.getBoundingClientRect();
        const surface =
          parent === document.body
            ? (element.closest<HTMLElement>(".phone-frame") ?? parent)
            : parent;
        if (
          !(waitForSplash && target.scrollHint) &&
          (box.top < 0 || box.bottom > window.innerHeight)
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
          previous.surface === surface &&
          previous.box.x === box.x &&
          previous.box.y === box.y &&
          previous.box.width === box.width &&
          previous.box.height === box.height
            ? previous
            : { box, target, parent, surface },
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
      attributeFilter: ["disabled", "open", "checked"],
    });
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", schedule);
    document.addEventListener("change", schedule, true);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      mutations.disconnect();
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("change", schedule, true);
    };
  }, [hidden, targets, waitForSplash]);

  if (hidden || !focus) return null;
  const { box, parent, surface, target } = focus;
  const surfaceBox = surface.getBoundingClientRect();
  const leftSpace = surfaceBox.left - 24;
  const rightEdge = Math.max(
    surfaceBox.right,
    surface.closest(".phone-frame")?.getBoundingClientRect().right ??
      document.querySelector(".phone-frame")?.getBoundingClientRect().right ??
      surfaceBox.right,
  );
  const rightSpace = window.innerWidth - rightEdge - 24;
  const sideSpace = target.placement === "left" ? leftSpace : rightSpace;
  const beside = Boolean(target.placement) && sideSpace >= 180;
  const inlineHost =
    target.placement && !beside
      ? surface.querySelector<HTMLElement>(".demo-guide-inline")
      : null;
  const width = Math.min(272, beside ? sideSpace : window.innerWidth - 24);
  const left = beside
    ? target.placement === "left"
      ? surfaceBox.left - width - 12
      : rightEdge + 12
    : Math.max(12, Math.min(box.left, window.innerWidth - width - 12));
  const above =
    box.bottom + (onNext ? 205 : 150) > window.innerHeight &&
    box.top > window.innerHeight - box.bottom;
  const position = beside
    ? {
        top: Math.max(
          12,
          Math.min(box.top, window.innerHeight - (onNext ? 255 : 205)),
        ),
      }
    : above
      ? { bottom: window.innerHeight - box.top + 12 }
      : { top: box.bottom + 12 };
  const tooltip = (
    <aside
      className="demo-guide-tip"
      aria-label="시연 안내"
      data-guide-side={target.placement}
      style={inlineHost ? undefined : { left, width, ...position }}
    >
      <header>
        <span className="demo-guide-step">{title}</span>
        <button
          type="button"
          aria-label="시연 안내 닫기"
          onClick={() => setHidden(true)}
        >
          ×
        </button>
      </header>
      <div aria-live="polite">
        <strong className="demo-guide-heading">{target.heading}</strong>
        <p>{target.tip}</p>
        {target.scrollHint && (
          <div
            className={`demo-guide-scroll-hint${hasScrolled ? " is-dismissed" : ""}`}
            aria-hidden={hasScrolled || undefined}
          >
            <span aria-hidden="true">
              <Icon name="chevron" size={14} />
            </span>
            {target.scrollHint}
          </div>
        )}
      </div>
      {onNext && (
        <button type="button" className="demo-guide-advance" onClick={onNext}>
          다음
          <span aria-hidden="true">→</span>
        </button>
      )}
    </aside>
  );

  return createPortal(
    <div
      data-demo-guide
      data-inline-page-guide={
        inlineHost && parent === document.body ? "" : undefined
      }
      className="demo-guide"
    >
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
      {inlineHost ? createPortal(tooltip, inlineHost) : tooltip}
    </div>,
    parent,
  );
}
