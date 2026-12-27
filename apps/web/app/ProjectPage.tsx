import type { ReactNode } from "react";

import { PublicPage } from "./Notices";

export function ProjectPage({
  title,
  eyebrow = "Behind the atlas",
  figure,
  children,
}: {
  title: string;
  eyebrow?: string;
  figure?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PublicPage>
      <article className="relative mx-auto max-w-3xl px-6 py-12 text-base leading-7 wrap-anywhere text-secondary-foreground mobile:py-7 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-9 [&_h2]:text-foreground [&_p]:mt-3">
        <div className="mb-6 border-b pb-5">
          <div className="eyebrow">{eyebrow}</div>
          <h1 className="text-4xl text-foreground mobile:text-3xl">{title}</h1>
          {figure}
        </div>
        {children}
      </article>
    </PublicPage>
  );
}
