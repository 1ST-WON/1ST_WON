import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/shared/components/Icon";

type GuideTarget = {
  selector: string;
  heading: string;
  tip: string;
  label?: string;
  scrollHint?: string;
};

export function GuideFocus({
  title,
  targets,
}: {
  title: string;
  targets: readonly GuideTarget[];
}) {
  const [hidden, setHidden] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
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

    function handleScroll(event: Event) {
      const scroller = event.target;
      if (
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
        if (target.scrollHint && document.querySelector(".splash")) {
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
        if (box.top < 0 || box.bottom > window.innerHeight) {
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
  }, [hidden, targets]);

  if (hidden || !focus) return null;
  const { box, parent, target } = focus;
  const width = Math.min(272, window.innerWidth - 24);
  const left = Math.max(12, Math.min(box.left, window.innerWidth - width - 12));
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
          ...(above
            ? { bottom: window.innerHeight - box.top + 12 }
            : { top: box.bottom + 12 }),
        }}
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
      </aside>
    </div>,
    parent,
  );
}
