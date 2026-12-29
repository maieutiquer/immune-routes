import { type ReactNode, useEffect, useRef } from "react";

// Some actions remove or disable their own button, which drops focus to the
// page. Move it to the group around that button, unless the reader moved on.
export function KeepFocus({
  change,
  className = "",
  label,
  children,
}: {
  change: string;
  className?: string;
  label: string;
  children: ReactNode;
}) {
  const group = useRef<HTMLFieldSetElement>(null);
  const inside = useRef(false);
  useEffect(() => {
    function moved(event: Event) {
      inside.current =
        event.target instanceof Node && !!group.current?.contains(event.target);
    }
    // Tapping plain text moves on too, without focusing anything.
    document.addEventListener("focusin", moved);
    document.addEventListener("pointerdown", moved);
    return () => {
      document.removeEventListener("focusin", moved);
      document.removeEventListener("pointerdown", moved);
    };
  }, []);
  useEffect(() => {
    // A button disabled just now keeps its focus until the next frame.
    const active = document.activeElement;
    const dropped =
      active === document.body ||
      (group.current?.contains(active) && active?.matches(":disabled"));
    if (inside.current && dropped) group.current?.focus();
  }, [change]);
  return (
    <fieldset
      ref={group}
      aria-label={label}
      tabIndex={-1}
      className={
        className +
        " mx-0 min-w-0 border-0 p-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      }
    >
      {children}
    </fieldset>
  );
}
