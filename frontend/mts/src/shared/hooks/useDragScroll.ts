import { useRef } from "react";
import type { PointerEvent, WheelEvent } from "react";

export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);

  function release() {
    const gesture = drag.current;
    window.setTimeout(() => {
      if (drag.current === gesture) drag.current = null;
    }, 0);
  }

  return {
    ref,
    dragged: () => Boolean(drag.current?.moved),
    handlers: {
      onPointerDown: (event: PointerEvent<T>) => {
        if (event.pointerType === "mouse") {
          drag.current = {
            x: event.clientX,
            left: event.currentTarget.scrollLeft,
            moved: false,
          };
        }
      },
      onPointerMove: (event: PointerEvent<T>) => {
        const gesture = drag.current;
        if (!gesture) return;
        const dx = event.clientX - gesture.x;
        if (Math.abs(dx) > 4) gesture.moved = true;
        event.currentTarget.scrollLeft = gesture.left - dx;
      },
      onPointerUp: release,
      onPointerCancel: release,
      onPointerLeave: release,
      onWheel: (event: WheelEvent<T>) => {
        if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
          event.currentTarget.scrollLeft += event.deltaY;
        }
      },
    },
  };
}
