import type { Entry } from "@repo/knowledge-base";
import { Check, ChevronRight, Copy, X } from "lucide-react";
import {
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { BookIcon } from "./AtlasBook";
import { requiredItem } from "./catalog";
import { type AtlasState, linkState } from "./journey";
import { discovery, revisions } from "./learning";
import type { Progress } from "./progress";
import { TopicGlyph } from "./TopicGlyph";
import { VisitLabel } from "./VisitMark";

const captions: Record<string, string> = {
  bcell: "Captures the protein",
  tcell: "Recognises a displayed peptide",
  antigen: "One intact, folded protein",
};

export function SkipLink({
  target,
  children,
}: {
  target: string;
  children: string;
}) {
  return (
    <a
      className="fixed top-3 left-3 z-50 rounded-lg border bg-card px-4 py-3 font-semibold text-primary not-focus:sr-only"
      href={"#" + target}
      // WebKit can skip ordinary links on Tab unless explicitly included.
      tabIndex={0}
      onClick={(event) => {
        // Keep local navigation out of shared URLs and the Back stack.
        event.preventDefault();
        document.getElementById(target)?.focus();
      }}
    >
      {children}
    </a>
  );
}

export function SearchStatus({
  heading: Heading = "h3",
  id,
  count,
  empty,
}: {
  heading?: "h2" | "h3";
  id: string;
  count: number;
  empty: string;
}) {
  // Keep the result summary reachable by heading when speech is interrupted.
  // Referencing the live text as the field description reads each update twice.
  const summary = count
    ? count + (count === 1 ? " result" : " results")
    : empty;
  return (
    <Heading
      id={id}
      aria-labelledby={id + "-text"}
      className={
        count
          ? "sr-only"
          : "my-3 text-body font-normal tracking-normal text-secondary-foreground normal-case"
      }
    >
      <output aria-live="polite" aria-atomic="true">
        <span id={id + "-text"}>{summary}</span>
      </output>
    </Heading>
  );
}

// Pull a phone sheet down by its heading. Close, Escape and the backdrop do the
// same without a drag.
function useDragToClose(
  ref: RefObject<HTMLDialogElement | null>,
  dismiss: () => void,
) {
  const start = useRef<number | null>(null);
  function release(event: PointerEvent<HTMLElement>) {
    const from = start.current;
    start.current = null;
    if (from === null || !ref.current) return;
    if (event.type === "pointerup" && event.clientY - from > 90) dismiss();
    else ref.current.style.translate = "";
  }
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (
        event.pointerType === "touch" &&
        event.isPrimary &&
        !(event.target as Element).closest("button") &&
        matchMedia("(max-width: 900px)").matches
      ) {
        start.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (start.current === null || !ref.current) return;
      const distance = Math.max(0, event.clientY - start.current);
      ref.current.style.translate = `0 ${distance}px`;
    },
    onPointerUp: release,
    onPointerCancel: release,
  };
}

export function Dialog({
  title,
  describedBy,
  mascot,
  close,
  children,
}: {
  title: string;
  describedBy?: string | undefined;
  mascot?: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const leaving = useRef(false);
  // Leave the way it came in. React removes the dialog once it has gone.
  function dismiss() {
    const dialog = ref.current;
    if (leaving.current) return;
    if (!dialog || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return close();
    leaving.current = true;
    const sheet = matchMedia("(max-width: 900px)").matches;
    dialog.dataset.leaving = "true";
    void dialog
      .animate(
        sheet
          ? { transform: "translateY(100%)" }
          : { opacity: 0, transform: "scale(0.97)" },
        { duration: sheet ? 180 : 110, easing: "ease-in", fill: "forwards" },
      )
      .finished.catch(() => {})
      .then(close);
  }
  const drag = useDragToClose(ref, dismiss);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const opener = document.activeElement;
    // Give the native dialog its initial target before opening. Otherwise
    // readers encounter the close button and then a second focus change.
    const start = dialog.querySelector<HTMLElement>(
      "[data-dialog-start], input:enabled",
    );
    if (start) start.autofocus = true;
    dialog.showModal();
    // Older Safari has no closedby. A click on the backdrop targets the dialog.
    if (!Object.hasOwn(HTMLDialogElement.prototype, "closedBy"))
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog)
          dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      });
    return () => {
      dialog.close();
      // React may detach the focused control during this commit. Don't
      // steal focus if a replacement dialog or another control took it.
      queueMicrotask(() => {
        if (
          document.activeElement === document.body &&
          opener instanceof HTMLElement &&
          opener.isConnected
        )
          opener.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <dialog
      className="sheet max-h-[85dvh] w-[min(480px,94vw)] rounded-2xl border border-input bg-popover p-0 text-popover-foreground"
      ref={ref}
      aria-label={title}
      aria-describedby={describedBy}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
      closedby="any"
    >
      <div className="modal px-6 pb-6">
        <div
          className="sheet-head sticky top-0 z-10 flex items-center justify-between gap-2 bg-popover pt-4 pb-3"
          {...drag}
        >
          <h2>
            {mascot && <BookIcon />}
            {title}
          </h2>
          <Button
            variant="icon"
            className="-mr-2"
            aria-label="Close"
            onClick={dismiss}
          >
            <X />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Topics({
  catalog,
  ids,
  progress = null,
  select,
  hover,
}: {
  catalog: Record<string, Entry>;
  ids: readonly string[];
  progress?: Progress | null;
  select: (id: string) => void;
  // Light the matching part of the diagram beside the list.
  hover?: (id: string) => void;
}) {
  return (
    <div className="topics grid gap-2">
      {ids.map((id) => {
        const entry = requiredItem(catalog, id);
        const status = discovery(id, progress);
        return (
          <Button
            variant="row"
            key={id}
            onClick={() => select(id)}
            onPointerEnter={() => hover?.(id)}
            onPointerLeave={() => hover?.("")}
            onFocus={() => hover?.(id)}
            onBlur={() => hover?.("")}
          >
            <TopicGlyph id={id} kind={entry.kind} size={42} />
            <span>
              <b className="block text-body font-[620] tracking-tight">
                {entry.title}
              </b>
              <small className="block text-caption text-muted-foreground">
                {(hover && captions[id]) || entry.kind}
                {status && (
                  <>
                    {" "}
                    · <VisitLabel status={status} />
                  </>
                )}
                {(status === "New" || status === "Updated") &&
                  revisions[id]?.note && (
                    <span className="block text-primary">
                      {revisions[id]?.note}
                    </span>
                  )}
              </small>
            </span>
            <ChevronRight data-icon="inline-end" />
          </Button>
        );
      })}
    </div>
  );
}

export function Share({ state }: { state: AtlasState }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">(
    "idle",
  );
  const ref = useRef<HTMLInputElement>(null);
  const url = new URL(window.location.origin);
  url.pathname = window.location.pathname;
  url.search = linkState(state).toString();

  async function copyLink() {
    setCopyStatus("idle");
    try {
      await navigator.clipboard.writeText(url.href);
      setCopyStatus("copied");
    } catch {
      ref.current?.select();
      try {
        if (document.execCommand("copy")) {
          setCopyStatus("copied");
          return;
        }
      } catch {
        // Clipboard access may be blocked by the browser.
      }
      ref.current?.focus();
      setCopyStatus("manual");
    }
  }

  return (
    <>
      <p id="share-intro">
        Anyone with this link can open the same view and journey step. The link
        excludes quiz answers, progress, zoom and the path you took.
      </p>
      <Input
        ref={ref}
        aria-label="Share link"
        readOnly
        onClick={(e) => e.currentTarget.select()}
        value={url.href}
      />
      <Button className="mt-2.5" onClick={() => void copyLink()}>
        {copyStatus === "copied" ? (
          <>
            <Check />
            Link copied
          </>
        ) : (
          <>
            <Copy />
            Copy link
          </>
        )}
      </Button>
      <output
        className={copyStatus === "manual" ? "mt-2 block text-sm" : "sr-only"}
      >
        {copyStatus === "copied"
          ? "Link copied"
          : copyStatus === "manual"
            ? "Copy the selected link using your device’s copy command."
            : ""}
      </output>
    </>
  );
}
