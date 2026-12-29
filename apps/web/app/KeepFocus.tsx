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
    function moved(event: FocusEvent) {
      inside.current =
        event.target instanceof Node && !!group.current?.contains(event.target);
    }
    document.addEventListener("focusin", moved);
    return () => document.removeEventListener("focusin", moved);
  }, []);
  useEffect(() => {
    // A button disabled just now keeps its focus until the next frame.
    const active = document.activeElement;
    if (
      inside.current &&
      (active === document.body || active?.matches(":disabled"))
    )
      group.current?.focus();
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
