import { useCallback, useLayoutEffect, useRef, useState } from "react";

type Point = { x: number; y: number };
type Camera = Point & { zoom: number };

function draw(art: HTMLElement, camera: Camera) {
  art.style.translate = `${camera.x}px ${camera.y}px`;
  art.style.scale = String(camera.zoom / 100);
}

function bound(n: number, max: number) {
  return Math.max(-max, Math.min(max, n));
}

// Work in CSS pixels relative to the centre of the viewport. Keep the point
// beneath the fingers fixed when the distance between them changes.
export function useDiagramZoom(initial: number, max: number) {
  const diagram = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState<Camera>();
  const zoom = camera?.zoom ?? initial;

  // Compose every input sample against the latest camera. Only paint once
  // per frame and publish the final position to React on release.
  const live = useRef<Camera | undefined>(undefined);
  const frame = useRef(0);
  const wheelEnd = useRef(0);
  const size = useRef({ width: 0, height: 0 });
  const bounds = useRef<DOMRect | null>(null);

  const finish = useCallback(() => {
    clearTimeout(wheelEnd.current);
    bounds.current = null;
    const art = diagram.current!;
    if (!live.current || !art.hasAttribute("data-moving")) return live.current;
    if (frame.current) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      draw(art, live.current);
    }
    art.removeAttribute("data-moving");
    setCamera(live.current);
    return live.current;
  }, []);

  const update = useCallback(
    (next: Camera, mode: "move" | "step" | "scale") => {
      const art = diagram.current!;
      if (!size.current.width)
        size.current = { width: art.offsetWidth, height: art.offsetHeight };
      const excess = Math.max(0, next.zoom - 100) / 200;
      live.current = {
        zoom: next.zoom,
        x: bound(next.x, size.current.width * excess),
        y: bound(next.y, size.current.height * excess),
      };
      if (mode !== "move") {
        clearTimeout(wheelEnd.current);
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        art.removeAttribute("data-moving");
        art.dataset.gesture = String(mode === "step");
        draw(art, live.current);
        setCamera(live.current);
        return;
      }
      if (!art.hasAttribute("data-moving")) {
        art.dataset.gesture = "true";
        art.setAttribute("data-moving", "");
      }
      frame.current ||= requestAnimationFrame(() => {
        frame.current = 0;
        draw(art, live.current!);
      });
    },
    [],
  );

  function scale(next: number) {
    update({ zoom: next, x: 0, y: 0 }, "scale");
  }
  function pan(x: number, y: number, moving = false) {
    if (moving) clearTimeout(wheelEnd.current);
    update(
      { zoom: live.current?.zoom ?? zoom, x, y },
      moving ? "move" : "step",
    );
  }

  // Selecting a topic in the same lesson can change the default zoom
  // without replacing the viewport. Keep any gesture in progress.
  const origin = useRef({ x: 0, y: 0, zoom: initial });
  useLayoutEffect(() => {
    origin.current.zoom = initial;
  }, [initial]);

  useLayoutEffect(() => {
    const box = viewport.current!;
    const art = diagram.current!;
    function measure() {
      bounds.current = null;
      size.current = { width: art.offsetWidth, height: art.offsetHeight };
    }
    const observer = new ResizeObserver(() => {
      measure();
      const last = live.current;
      if (!last) return;
      const excess = Math.max(0, last.zoom - 100) / 200;
      if (
        Math.abs(last.x) > size.current.width * excess ||
        Math.abs(last.y) > size.current.height * excess
      )
        update(last, art.hasAttribute("data-moving") ? "move" : "step");
    });
    observer.observe(art);
    observer.observe(box);
    function clearBounds() {
      bounds.current = null;
    }
    window.addEventListener("scroll", clearBounds, { passive: true });
    function transform(from: Point, to: Point, factor: number) {
      const { width, height, left, top } = (bounds.current ??=
        box.getBoundingClientRect());
      const cx = left + width / 2,
        cy = top + height / 2;
      const old = live.current ?? origin.current;
      const zoom = Math.max(75, Math.min(max, old.zoom * factor));
      const ratio = zoom / old.zoom;
      update(
        {
          zoom,
          x: to.x - cx - (from.x - cx - old.x) * ratio,
          y: to.y - cy - (from.y - cy - old.y) * ratio,
        },
        "move",
      );
    }
    function wheel(event: WheelEvent) {
      if (!event.ctrlKey || !event.cancelable) return;
      event.preventDefault();
      const at = { x: event.clientX, y: event.clientY };
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      transform(at, at, Math.exp(-delta * 0.01));
      clearTimeout(wheelEnd.current);
      wheelEnd.current = window.setTimeout(finish, 100);
    }
    function touches(list: TouchList) {
      const a = list[0],
        b = list[1];
      if (
        !a ||
        !b ||
        list.length !== 2 ||
        !box.contains(a.target as Node) ||
        !box.contains(b.target as Node)
      )
        return;
      return {
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
        distance: Math.max(
          1,
          Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        ),
      };
    }
    let pinch: ReturnType<typeof touches>;
    function touch(event: TouchEvent) {
      const next = touches(event.touches);
      if (pinch && !next) finish();
      if (next) {
        clearTimeout(wheelEnd.current);
        if (event.cancelable) event.preventDefault();
        if (pinch && event.type === "touchmove")
          transform(pinch, next, next.distance / pinch.distance);
      }
      pinch = next;
    }
    box.addEventListener("wheel", wheel, { passive: false });
    box.addEventListener("touchstart", touch, { passive: false });
    box.addEventListener("touchmove", touch, { passive: false });
    box.addEventListener("touchend", touch);
    box.addEventListener("touchcancel", touch);
    return () => {
      clearTimeout(wheelEnd.current);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      observer.disconnect();
      window.removeEventListener("scroll", clearBounds);
      box.removeEventListener("wheel", wheel);
      box.removeEventListener("touchstart", touch);
      box.removeEventListener("touchmove", touch);
      box.removeEventListener("touchend", touch);
      box.removeEventListener("touchcancel", touch);
    };
  }, [max, finish, update]);
  return {
    viewport,
    diagram,
    camera,
    zoom: Math.round(zoom),
    scale,
    pan,
    finish,
  };
}
