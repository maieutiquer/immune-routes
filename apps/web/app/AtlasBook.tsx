import { Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

import { getAccount } from "./account-request";
import { readGuestCommentary } from "./guest-commentary";

import "./public.css";

export function AtlasBook() {
  return (
    <>
      <path
        fill="#27849d"
        stroke="#77dfed"
        d="M4 13Q18 7 32 16Q46 7 60 13V54Q46 50 32 58Q18 50 4 54Z"
      />
      <path
        fill="#fff1d2"
        stroke="#fdd897"
        d="M8 9Q22 6 32 14Q42 6 56 9V48Q44 45 32 53Q20 45 8 48Z"
      />
      <path stroke="#e1ae76" strokeWidth="2" d="M32 15V49" />
      <path
        className="book-ribbon"
        fill="#ff6374"
        d="M42 10V25L46 21L50 24V9Z"
      />
      <g stroke="#17263a">
        <circle cx="21" cy="30" r="7" />
        <circle cx="43" cy="30" r="7" />
        <path d="M28 29H36" />
        <path className="book-smile" d="M28 39Q32 44 36 39" />
        <path className="book-eyes" d="M22 30v1M44 30v1" />
        <path
          className="book-blink"
          display="none"
          d="M18 31Q21 34 24 31M40 31Q43 34 46 31"
        />
      </g>
      <path
        className="book-spark"
        fill="#ffda74"
        opacity="0"
        d="M7 0Q8 8 14 9Q8 10 7 18Q6 10 0 9Q6 8 7 0Z"
      />
    </>
  );
}

export function BookIcon({ size = 36 }: { size?: number }) {
  return (
    <svg
      className="book-icon"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
    >
      <AtlasBook />
    </svg>
  );
}

// Pages outside the atlas stay plain until the reader's choice is known.
export function useCommentary(available: boolean, accountsEnabled: boolean) {
  const [commentary, setCommentary] = useState(false);
  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    async function loadPreference() {
      const account = accountsEnabled
        ? await getAccount(controller.signal)
        : null;
      if (!controller.signal.aborted)
        setCommentary(account?.user?.commentary ?? readGuestCommentary());
    }
    void loadPreference().catch(() => {
      // Keep the page plain when the preference is unknown.
    });
    return () => controller.abort();
  }, [available, accountsEnabled]);
  return commentary;
}

export function AtlasLine({ children }: { children: string }) {
  const [paused, setPaused] = useState(false);
  const label = paused ? "Resume Atlas animation" : "Pause Atlas animation";
  return (
    <p className="book-note book-line" data-paused={paused}>
      <BookIcon />
      <span>
        <b>Atlas</b> “{children}”
      </span>
      <Button
        type="button"
        variant="control"
        className="shrink-0 text-muted-foreground motion-reduce:hidden"
        aria-label={label}
        title={label}
        onClick={() => setPaused(!paused)}
      >
        {paused ? <Play /> : <Pause />}
      </Button>
    </p>
  );
}
