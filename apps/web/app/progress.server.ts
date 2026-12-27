import { entries, studies } from "@repo/knowledge-base";
import { mechanisms } from "@repo/knowledge-base/mechanisms";
import { sites } from "@repo/knowledge-base/sites";
import { and, eq, sql } from "drizzle-orm";

import { readAuthBody } from "./auth-guard.server.ts";
import { getServices, reply } from "./auth.server.ts";
import { steps } from "./journey.ts";
import { revisions } from "./learning.ts";
import {
  applyProgress,
  isProgressChange,
  opensQuiz,
  type ProgressChange,
  readProgress,
  startProgress,
} from "./progress.ts";
import { user } from "./schema.server.ts";

const items = new Set([
  ...sites.map(({ id }) => "site-" + id),
  ...mechanisms.map(({ id }) => "mechanism-" + id),
  ...["linked", ...studies.map(({ id }) => id)].flatMap((id) => [
    "journey-" + id,
    "quiz-" + id,
  ]),
]);

export function inCatalog(change: ProgressChange) {
  if (
    change.topic &&
    (!Object.hasOwn(entries, change.topic) ||
      (change.revision ?? 1) > (revisions[change.topic]?.revised ?? 1))
  )
    return false;
  for (const [id, version] of Object.entries(change.opened ?? {})) {
    if (!items.has(id) || version > (revisions[id]?.revised ?? 1)) return false;
  }
  if (!change.journey) return true;
  const study = studies.find((item) => item.id === change.journey);
  const last =
    change.journey === "linked"
      ? steps.length
      : study && study.topics.length + 1;
  if (!last || !change.step) return false;
  // The quiz comes last in every edition of a journey. An open page can still
  // give it the number it had before an edit.
  if (opensQuiz(change)) return true;
  return (
    change.step <= last &&
    (!change.finish || change.step === last) &&
    (!study || !change.topic || study.topics[change.step - 1] === change.topic)
  );
}

export async function accountProgress(
  request: Request,
  {
    id,
    studyProgress,
  }: { id: string; studyProgress?: string | null | undefined },
) {
  const { db } = getServices();
  const body =
    request.method === "POST" ? await readAuthBody(request, 1024) : null;
  if (body instanceof Response) return body;
  if (
    body &&
    !(body.action === "enable" && Object.keys(body).length === 1) &&
    !(
      typeof body.generation === "string" &&
      Object.keys(body).length === 2 &&
      (body.action === "clear" ||
        (isProgressChange(body.change) && inCatalog(body.change)))
    )
  )
    return reply(null, 400);

  // The session lookup for this request already read the account snapshot.
  // Compare and retry with a new read if another tab or device recorded a visit
  // before this one is written. Never replace a new opt-in.
  let raw = studyProgress ?? null;
  for (let n = 0; n < 3; n++) {
    if (n) {
      const [row] = await db
        .select({ raw: user.studyProgress })
        .from(user)
        .where(eq(user.id, id));
      if (!row) return reply(null, 401);
      raw = row.raw;
    }
    const current = readProgress(raw);
    if (!body) return reply(current);
    if (body.generation !== current?.generation) return reply(null, 409);
    const next = !current
      ? startProgress()
      : isProgressChange(body.change)
        ? applyProgress(current, body.change)
        : null;
    if (next === current) return reply(current);
    const [saved] = await db
      .update(user)
      .set({ studyProgress: next ? JSON.stringify(next) : null })
      .where(
        and(
          eq(user.id, id),
          sql`${user.studyProgress} IS NOT DISTINCT FROM ${raw}`,
        ),
      )
      .returning({ id: user.id });
    if (saved) return reply(next);
  }
  return reply(null, 409);
}
