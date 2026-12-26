import { type PointerEvent, useRef } from "react";

type Point = { x: number; y: number; id: number };

const edge = 24;
const distance = 56;

// The angle keeps an ordinary scroll from changing the step.
export function swipeDirection(from: Point, to: Point) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  if (Math.abs(x) < distance || Math.abs(x) < 2 * Math.abs(y)) return 0;
  return x < 0 ? 1 : -1;
}

// A shortcut for the buttons in the step bar. Leave the screen edges to the
// browser and anything that scrolls sideways or takes text to itself.
export function useStepSwipe(turn: (direction: 1 | -1) => void) {
  const start = useRef<Point | null>(null);
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      start.current =
        event.pointerType === "touch" &&
        event.isPrimary &&
        event.clientX > edge &&
        event.clientX < window.innerWidth - edge &&
        !(event.target as Element).closest("input, .progress, dialog")
          ? { x: event.clientX, y: event.clientY, id: event.pointerId }
          : null;
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const from = start.current;
      start.current = null;
      if (!from || from.id !== event.pointerId) return;
      const direction = swipeDirection(from, {
        x: event.clientX,
        y: event.clientY,
        id: event.pointerId,
      });
      if (direction) turn(direction);
    },
    onPointerCancel() {
      start.current = null;
    },
  };
}
