import { expect, test } from "@playwright/test";

import { withAccountRefresh } from "./account-refresh";

test.use({ reducedMotion: "reduce" });

test("selecting a diagram topic follows the same step as the journey overview", async ({
  page,
}) => {
  const first = "/?journey=defences&view=mechanism";
  const second = "/?journey=defences&step=2&view=mechanism";
  await withAccountRefresh(page, () => page.goto(second));
  const rail = page.getByRole("region", { name: "Journey overview" });
  const active = rail.locator('[aria-current="step"]');
  const mechanism = page.locator(".mech");
  const innate = mechanism.getByRole("button", { name: /^Innate/ });
  const adaptive = mechanism.getByRole("button", { name: /^Adaptive/ });
  await adaptive.click();
  await expect(page).toHaveURL(second);
  await innate.press("Enter");
  await expect(page).toHaveURL(first);
  await expect(active).toContainText("Innate immunity");
  await expect(page.locator("#reading")).toHaveText("Innate immunity");
  await expect(
    page.getByRole("button", { name: "Resume journey" }),
  ).toHaveCount(0);
  await adaptive.click();
  await expect(page).toHaveURL(second);
  await expect(active).toContainText("Adaptive immunity");
  await expect(page.locator(".progress")).toContainText("Step 2 of 5");
  await page.goBack();
  await expect(page).toHaveURL(first);
  await expect(active).toContainText("Innate immunity");
  await rail.getByRole("button", { name: /Adaptive immunity/ }).click();
  await expect(page).toHaveURL(second);
  // A shared detour still opens with its original return point.
  await withAccountRefresh(page, () => page.goto(second + "&topic=innate"));
  await expect(active).toContainText("Adaptive immunity");
  await expect(
    page.getByRole("button", { name: "Resume journey" }),
  ).toBeVisible();
  await innate.click();
  await expect(page).toHaveURL(first);
  await expect(active).toContainText("Innate immunity");
});

test("Library selection cannot carry a full-map preview into a neighbourhood", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1352, height: 840 });
  await withAccountRefresh(page, () => page.goto("/?journey=defences&map=all"));
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^B cell / })
    .first()
    .click();
  await expect(page.locator('.wn-stage [data-focus="bcell"]')).toBeVisible();
  await page.locator(".switch").hover();
  await expect(page.locator(".wn-stage [data-lit]")).toHaveCount(0);
  const related = page.locator("aside .topics button").first();
  await related.focus();
  await expect(page.locator(".wn-stage [data-lit]")).toHaveCount(1);
  await page.getByRole("button", { name: "Library", exact: true }).focus();
  await expect(page.locator(".wn-stage [data-lit]")).toHaveCount(0);
});

test("returning through a lesson topic on a detour keeps the original step", async ({
  page,
}) => {
  const original = "/?journey=defences&step=2";
  await withAccountRefresh(page, () => page.goto(original));
  const map = page.locator(".wn-stage");
  const rail = page.getByRole("region", { name: "Journey overview" });
  for (const id of ["bcell", "adaptive", "innate"]) {
    await map.locator(`[data-inspect="${id}"]`).press("Enter");
    await expect(map.locator(`[data-focus="${id}"]`)).toBeVisible();
    await expect(rail.locator('[aria-current="step"]')).toContainText(
      "Adaptive immunity",
    );
  }
  await expect(
    page.getByRole("button", { name: "Back to Adaptive immunity" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(page).toHaveURL(original);
});

test("retracing a topic and resuming a journey are independent", async ({
  page,
}) => {
  const original = "/?journey=complement&step=4";
  await withAccountRefresh(page, () => page.goto(original));
  const map = page.locator(".wn-stage");
  const rail = page.getByRole("region", { name: "Journey overview" });
  const highlighted = map.locator('[data-emphasis="Lesson"]');
  await expect(highlighted.first()).toBeVisible();
  await page.getByRole("button", { name: "Lesson links" }).click();
  await expect(highlighted).toHaveCount(0);
  await map.locator('[data-inspect="phagocytosis"]').press("Enter");
  await expect(map.locator('[data-inspect="c3b"]')).toHaveAttribute(
    "data-emphasis",
    "Previous",
  );
  await expect(rail.locator('[aria-current="step"]')).toContainText("C3b");
  await map.locator('[data-inspect="macrophage"]').press("Enter");
  await expect(map.locator('[data-inspect="phagocytosis"]')).toBeVisible();
  await page
    .getByRole("button", { name: "Back to Phagocytosis" })
    .press("Enter");
  await expect(page).toHaveURL(original + "&topic=phagocytosis");
  await expect(page.getByRole("button", { name: /Back to C3b/ })).toBeVisible();
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(page).toHaveURL(original);
  await page.goto(original + "&topic=phagocytosis");
  await expect(page.getByRole("button", { name: /Back to C3b/ })).toHaveCount(
    0,
  );
});

test("a guest can opt in, continue and clear progress without saving quiz answers", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Journeys").click();
  await button("Remember progress on this device").click();
  await expect(button("Stop and clear progress")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Complement / })
    .click();
  await page.getByRole("button", { name: /^Step 4:/ }).click();
  await button("Network").click();
  await page.getByTitle("Expand canvas").click();
  await page.locator('.wn-stage [data-inspect="phagocytosis"]').press("Enter");
  await expect(page.getByTitle("Show journey")).toBeVisible();
  await button("Library").click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: /^Phagocytosis / }),
  ).not.toContainText("Visited");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await page.getByTitle("Show journey").click();
  await button("Library").click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: /^Phagocytosis / }),
  ).toContainText("Visited");
  await button("Unvisited").click();
  await expect(
    dialog.getByRole("button", { name: /^Phagocytosis / }),
  ).toHaveCount(0);
  await button("New & updated").click();
  await expect(dialog).toContainText("No topics match");
  await page.goto("/?journey=organs&step=3");
  await expect(page.locator("#reading")).toHaveText("Lymphocyte recirculation");
  await page.goto("/guide");
  await page.getByRole("link", { name: /Continue Complement/ }).click();
  await expect(page).toHaveURL("/?journey=complement&step=4");
  await page.getByRole("button", { name: /^Step 7:/ }).click();
  await page.getByRole("radio", { name: "C3b" }).check();
  await button("Check answer").click();
  await expect(button("Journey finished")).toBeVisible();
  await page.locator('.mech [role="button"]').first().click();
  await button("Resume journey").click();
  await expect(page.getByRole("status")).toContainText("Correct!");
  await page.reload();
  await expect(page.getByRole("radio", { name: "C3b" })).not.toBeChecked();
  await button("Journeys").click();
  await expect(
    dialog.getByRole("button", { name: /^Complement / }),
  ).toContainText("Finished");
  await button("Stop and clear progress").click();
  await button("Erase progress").click();
  await expect(button("Remember progress on this device")).toBeVisible();
  await expect(dialog).not.toContainText("Finished");
});

test("progress solved before saving starts is only added by choice", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?journey=organs&step=6"));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByRole("radio", { name: "Spleen" }).check();
  await button("Check answer").click();
  await expect(page.getByRole("status")).toContainText("Correct!");
  await button("Remember progress on this device").press("Enter");
  const card = page.getByRole("group", { name: "Journey solved" });
  await expect(card).toBeFocused();
  const stored = () =>
    page.evaluate(
      () =>
        JSON.parse(
          localStorage.getItem("immune-routes:guest-progress")!,
        ) as object,
    );
  // Nothing read or solved before saving started may enter the history.
  expect(await stored()).toHaveProperty("seen", {});
  expect(await stored()).toHaveProperty("journeys", {});
  expect(await stored()).not.toHaveProperty("latest");
  await page.keyboard.press("Tab");
  await expect(button("Finish journey")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button("Journey finished")).toBeVisible();
  await expect(card).toBeFocused();
  expect(await stored()).toMatchObject({
    seen: { "quiz-organs": 1 },
    journeys: { organs: { step: 6, finished: true } },
  });
});

test("an answer sent before saving starts never finishes the new history", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?journey=organs&step=6"));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let sent = false;
  await page.route(
    (url) => url.pathname === "/_.data",
    async (route) => {
      sent = true;
      await pending;
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole("radio", { name: "Spleen" }).check();
  await button("Check answer").click();
  await expect.poll(() => sent).toBe(true);
  await button("Choose another journey").click();
  await button("Remember progress on this device").click();
  await expect(button("Stop and clear progress")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(page.getByText("Correct!")).toHaveCount(0);
  release();
  await expect(page.getByRole("status")).toContainText("Correct!");
  await expect(button("Finish journey")).toBeEnabled();
  const journeys = await page.evaluate(
    () =>
      (
        JSON.parse(localStorage.getItem("immune-routes:guest-progress")!) as {
          journeys: object;
        }
      ).journeys,
  );
  expect(journeys).toEqual({});
  await button("Finish journey").click();
  await expect(button("Journey finished")).toBeVisible();
});

test("keyboard focus follows each change to saved progress", async ({
  page,
}) => {
  await page.goto("/guide");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Remember progress on this device").press("Enter");
  await expect(page.getByText(/^Saving in this browser/)).toBeFocused();
  await button("Stop and clear progress").press("Enter");
  const question = page.getByText(/This cannot be undone/);
  await expect(question).toBeFocused();
  await button("Cancel").press("Enter");
  await expect(button("Stop and clear progress")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(question).toBeFocused();
  await button("Erase progress").press("Enter");
  await expect(page.getByText(/^Visits reset on reload/)).toBeFocused();

  await withAccountRefresh(page, () => page.goto("/"));
  await button("Library").press("Enter");
  await page.getByText("Save progress beyond this visit").press("Enter");
  await button("Remember progress on this device").press("Enter");
  await expect(
    page.getByRole("group", { name: "Topics by visit" }),
  ).toBeFocused();
});

test("a guest can erase unreadable progress and start saving again across tabs", async ({
  page,
}) => {
  const key = "immune-routes:guest-progress";
  const stored = () => page.evaluate((k) => localStorage.getItem(k), key);
  const other = await page.context().newPage();
  for (const tab of [page, other]) await tab.goto("/guide");
  const button = (tab: typeof page, name: string) =>
    tab.getByRole("button", { name, exact: true });
  await button(page, "Remember progress on this device").click();
  await expect(button(other, "Stop and clear progress")).toBeVisible();

  for (const raw of ['{"generation":"guest","seen":', '{"version":2}']) {
    // Only other tabs hear a storage event. Reload the tab that writes.
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [
      key,
      raw,
    ] as const);
    await page.reload();
    for (const tab of [page, other]) {
      await expect(tab.getByRole("alert")).toContainText(
        "We can’t read the progress saved in this browser",
      );
      await expect(button(tab, "Remember progress on this device")).toHaveCount(
        0,
      );
    }
    await button(page, "Erase saved progress").click();
    await button(page, "Cancel").click();
    expect(await stored()).toBe(raw);
    await button(page, "Erase saved progress").click();
    await button(page, "Erase progress").click();
    for (const tab of [page, other])
      await expect(
        button(tab, "Remember progress on this device"),
      ).toBeEnabled();
    await expect(page.getByRole("alert")).toHaveCount(0);
    expect(await stored()).toBeNull();
    await button(other, "Remember progress on this device").click();
    await expect(button(page, "Stop and clear progress")).toBeVisible();
  }
});

test("blocked storage points to site settings and offers nothing to erase", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.goto("/guide");
  await expect(page.getByRole("alert")).toContainText(
    "Check this browser’s site settings",
  );
  await expect(
    page.getByRole("button", { name: "Remember progress on this device" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Erase saved progress" }),
  ).toHaveCount(0);
});

test("topic, diagram and quiz visits stay separate across reloads", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Library").click();
  await page.getByText("Save progress beyond this visit").click();
  await button("Remember progress on this device").click();
  const dialog = page.getByRole("dialog");
  const macrophage = dialog.getByRole("button", { name: /^Macrophage / });
  await expect(macrophage).toContainText("Unvisited");
  await macrophage.press("Enter");
  await button("Anatomy").click();
  await expect(page.locator(".ir-sites")).toBeVisible();
  const seen = () =>
    page.evaluate(() =>
      Object.keys(
        JSON.parse(localStorage.getItem("immune-routes:guest-progress")!).seen,
      ),
    );
  await expect.poll(seen).toContainEqual(expect.stringMatching(/^site-/));
  await button("Mechanism").click();
  await expect.poll(seen).toContainEqual(expect.stringMatching(/^mechanism-/));
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=7"),
  );
  await expect.poll(seen).toContain("quiz-complement");
  await button("Journeys").click();
  const row = dialog.getByRole("button", { name: /^Complement / });
  await expect(row).toContainText("Quiz visited");
  await expect(row).not.toContainText("Finished");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await button("Library").click();
  await button("Visited").click();
  await expect(macrophage).toContainText("Visited");
  await expect(dialog.locator(".topics button")).toHaveCount(1);
});

test("opting in waits for an explicit revisit to the current anatomy location", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?view=anatomy&topic=node&site=node"),
  );
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Library").click();
  await page.getByText("Save progress beyond this visit").click();
  await button("Remember progress on this device").click();
  await expect(page.getByText("Save progress beyond this visit")).toHaveCount(
    0,
  );
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const picker = page.locator("button.place");
  await picker.click();
  const node = dialog.getByRole("button", { name: /^Lymph node Keep/ });
  await expect(node).toContainText("Unvisited");
  await node.press("Enter");
  await picker.click();
  await expect(node).toContainText("Visited");
});

test("the map, directory and journey strip show temporary visits without opting in", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?journey=defences&map=all"));
  const atlas = page.locator('.map-node[data-inspect="macrophage"]');
  const row = page
    .getByRole("complementary", { name: "Network directory" })
    .getByRole("button", { name: /^Macrophage / });
  await expect(atlas.locator('[data-visit="Unvisited"]')).toBeVisible();
  await expect(row).toContainText("Unvisited");
  await row.press("Enter");
  await expect(
    page.locator('.wn-node[data-focus="macrophage"] [data-visit="Visited"]'),
  ).toBeVisible();
  await expect(
    page.locator('.wn-node[data-inspect="innate"] [data-visit="Unvisited"]'),
  ).toBeVisible();
  const first = page.locator(".study-grid button").first();
  await expect(first).toHaveAttribute("aria-description", "Unvisited");
  await first.press("Enter");
  await expect(first).toHaveAttribute("aria-description", "Visited");
  await page.getByTitle("Full network").click();
  await expect(atlas.locator('[data-visit="Visited"]')).toBeVisible();
  await expect(row).toContainText("Visited");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("immune-routes:guest-progress"),
    ),
  ).toBeNull();
  await withAccountRefresh(page, () => page.reload());
  await expect(atlas.locator('[data-visit="Unvisited"]')).toBeVisible();
});

test("the introductory network marks opened cells and temporary journey rows resume", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  const cell = page.locator('.network [data-concept="bcell"]');
  await expect(cell.locator('[data-visit="Unvisited"]')).toBeVisible();
  await cell.press("Enter");
  await expect(cell.locator('[data-visit="Visited"]')).toBeVisible();
  const journeys = page.getByRole("button", { name: "Journeys", exact: true });
  const complement = page
    .getByRole("dialog")
    .getByRole("button", { name: /^Complement / });
  await journeys.click();
  await complement.click();
  await page.getByRole("button", { name: /^Step 4:/ }).click();
  await journeys.click();
  await expect(complement).toContainText("Step 4 of 7");
  await complement.press("Enter");
  await expect(page.locator("#reading")).toHaveText("C3b and opsonisation");
});

test("direct lesson hops keep the previous node marked without creating a detour", async ({
  page,
}) => {
  const first = "/?journey=defences";
  await withAccountRefresh(page, () => page.goto(first));
  const map = page.locator(".wn-stage");
  const previous = map.locator('[data-emphasis="Previous"]');
  await map.locator('[data-inspect="adaptive"]').press("Enter");
  await expect(page).toHaveURL(first + "&step=2");
  await expect(previous).toHaveAttribute("data-inspect", "innate");
  await expect(
    page.getByRole("button", { name: "Resume journey" }),
  ).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(first);
  await expect(previous).toHaveAttribute("data-inspect", "adaptive");
  await page.goForward();
  await expect(previous).toHaveAttribute("data-inspect", "innate");
  // Reload preserves history.state. A shared URL opens without that history.
  const shared = await page.context().newPage();
  await withAccountRefresh(shared, () => shared.goto(page.url()));
  await expect(
    shared.locator('.wn-stage [data-focus="adaptive"]'),
  ).toBeVisible();
  await expect(
    shared.locator('.wn-stage [data-emphasis="Previous"]'),
  ).toHaveCount(0);
});
