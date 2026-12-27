import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { useLocation } from "react-router";

import "./public.css";

const pages = [
  ["/guide", "Study guide"],
  ["/practice", "Practice"],
  ["/evidence", "Evidence index"],
  ["/releases", "What’s new"],
  ["/science", "Scientific standards"],
  ["/privacy", "Privacy"],
  ["/privacy#storage", "Cookie settings"],
  ["/terms", "Terms"],
  ["/engineering", "Engineering case study"],
  ["/contact", "Contact"],
] as const;

export function NoticeLinks() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 px-4 py-2 text-caption font-medium text-muted-foreground max-sm:gap-y-0">
      {pages.map(([href, label]) => (
        <a
          key={href}
          href={href}
          className="py-1.5 hover:text-primary hover:underline max-sm:py-3"
        >
          {label}
        </a>
      ))}
    </div>
  );
}

export function PublicPage({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <>
      <header className="public-header border-b bg-header">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 sm:px-5">
          <a className="public-brand" href="/">
            <img src="/mark.svg" alt="" width="30" height="30" />
            <span className="max-[479px]:sr-only">Immune Routes</span>
          </a>
          <div className="flex">
            {[
              ["/guide", "Study guide"],
              ["/practice", "Practice"],
            ].map(([href, label]) => (
              <a
                key={href}
                className="public-link"
                href={href}
                aria-current={pathname === href ? "page" : undefined}
              >
                {label}
              </a>
            ))}
            <a className="public-link text-primary" href="/">
              <ArrowLeft className="max-[479px]:hidden" /> Open atlas
            </a>
          </div>
        </div>
      </header>
      <main className="notice">{children}</main>
      <footer>
        <NoticeLinks />
      </footer>
    </>
  );
}

export function Notice({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <PublicPage>
      <article className="relative mx-auto max-w-[48rem] px-5 py-10 wrap-anywhere mobile:py-6 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-8 [&_p]:text-base [&_p]:leading-7">
        <div className="eyebrow">Updated {updated}</div>
        <h1 className="text-4xl mobile:text-3xl">{title}</h1>
        {children}
      </article>
    </PublicPage>
  );
}
