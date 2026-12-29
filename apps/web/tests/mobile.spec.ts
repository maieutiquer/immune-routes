import { expect, test } from "@playwright/test";

import { withAccountRefresh } from "./account-refresh";

test.use({
  reducedMotion: "reduce",
  trace: "off",
  viewport: { width: 320, height: 640 },
});

test("sign-in and signup fit a narrow screen without horizontal scrolling", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  for (const name of ["Sign in", "Create account"]) {
    await page.getByRole("button", { name, exact: true }).click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog.getByLabel("Email", { exact: true })).toBeVisible();
    const submit = dialog.getByRole("button", { name, exact: true });
    await expect(submit).toBeEnabled();
    expect((await submit.boundingBox())!.width).toBeCloseTo(
      (await dialog.getByLabel("Email", { exact: true }).boundingBox())!.width,
      0,
    );
    expect(
      await dialog.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("a narrow mechanism detour restores commentary and keeps evidence within reach", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?step=2&scene=3"));
  const toggle = page.getByRole("button", { name: "Cast commentary" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("figure")).toContainText("excerpts");
  await page.getByRole("button", { name: "Return to step 2" }).click();
  await expect(
    page.getByRole("figure", { name: "Fictional dialogue" }),
  ).toContainText("B cell");
  await expect(page).toHaveURL("/?step=2");
  await expect(toggle).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "View evidence" }).click();
  await expect(page.getByRole("dialog", { name: "Evidence" })).toBeVisible();
});

test("a narrow journey supports a detour from the illustrated lesson", async ({
  page,
}) => {
  await page.goto("/?step=3&topic=mhc-i");
  await expect(
    page.getByRole("heading", { name: "MHC I", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(page).toHaveURL("/?step=3");
});

test("the longest filename in cast chat wraps on a phone", async ({ page }) => {
  await withAccountRefresh(page, () => page.goto("/?step=3"));
  await page.getByRole("button", { name: "Next script" }).click();
  await page.getByRole("button", { name: "Reply to Peptide" }).click();
  const chat = page.getByRole("dialog", { name: "Cast chat" });
  await chat.getByRole("button", { name: "Check version history." }).click();
  await expect(chat.getByText(/actually_final_small.pdf/)).toBeVisible();
  expect(
    await chat.evaluate(
      (el) =>
        el.scrollWidth <= el.clientWidth &&
        document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("long cell names, icons and study commentary fit without motion", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=dendritic-specialists"),
  );
  const grid = page.getByRole("region", { name: "Journey overview" });
  await grid
    .getByRole("button", { name: /Type 2 conventional dendritic cell/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Type 2 conventional dendritic cell" }),
  ).toBeVisible();
  await expect(grid.locator("[aria-current] .kind-icon")).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.getByRole("figure")).toContainText("Do you two click?");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test.describe("touch controls", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("expanded controls leave room for taps, panning and sources", async ({
    page,
  }) => {
    await withAccountRefresh(page, () => page.goto("/"));
    await page.getByTitle("Expand canvas").tap();
    const canvas = page.locator(".canvas");
    for (const width of [320, 375, 390, 430, 501, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await canvas.getByTitle("Zoom in").tap();
      const drawing = canvas.locator(".diagram");
      const before = (await drawing.boundingBox())!;
      const pan = canvas.getByRole("button", { name: "Pan controls" });
      await pan.tap();
      await canvas.getByTitle("Pan right").tap();
      expect((await drawing.boundingBox())!.x).toBeLessThan(before.x);
      await pan.tap();
      await canvas.getByTitle("Fit view").tap();
      await expect(canvas.getByTitle("Reset zoom")).toHaveText("100%");
      await canvas.getByRole("button", { name: "Diagram sources" }).tap();
      await page.getByRole("button", { name: "Close", exact: true }).tap();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await canvas.getByTitle("Show journey").tap();
    await expect(page.getByRole("complementary")).toBeVisible();
  });

  test("quiz, map, topic and study controls do not overlap", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const route of [
      "/?step=5",
      "/?map=all",
      "/?topic=allograft",
      "/?journey=organs",
    ]) {
      await withAccountRefresh(page, () => page.goto(route));
      const canvas = page.locator(".canvas");
      for (const width of [320, 390, 501, 844]) {
        await page.setViewportSize({
          width,
          height: width === 844 ? 390 : 720,
        });
        const issues = await canvas.evaluate(async (el) => {
          await document.fonts.ready;
          const buttons = Array.from(el.querySelectorAll("button")).filter(
            (b) => b.offsetWidth && !b.closest(".study-grid, .quiz-cast"),
          );
          return buttons
            .filter((b) => {
              const r = b.getBoundingClientRect();
              return (
                r.width < 24 ||
                r.height < 24 ||
                r.left < 0 ||
                r.right > innerWidth ||
                buttons.some((other) => {
                  if (other === b) return false;
                  const o = other.getBoundingClientRect();
                  return (
                    o.left < r.right &&
                    o.right > r.left &&
                    o.top < r.bottom &&
                    o.bottom > r.top
                  );
                })
              );
            })
            .map((b) => b.getAttribute("aria-label") || b.innerText);
        });
        expect(issues, route + " at " + width).toEqual([]);
      }
      if (route === "/?step=5") {
        // An open question has a stage of its own and no diagram to expand.
        await expect(canvas.locator(".quiz-topic")).toHaveCount(3);
        await expect(canvas.getByTitle("Expand canvas")).toHaveCount(0);
        continue;
      }
      await canvas.getByTitle("Expand canvas").tap();
      await canvas.getByTitle("Zoom in").tap();
      await expect(canvas.getByTitle("Show journey")).toBeInViewport({
        ratio: 1,
      });
      await expect(canvas.getByTitle("Fit view")).toBeInViewport({ ratio: 1 });
    }
  });
});

test("diagram sources are reachable on a phone and the expanded lesson fits in landscape", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?topic=allograft"));
  await page.getByRole("button", { name: "Diagram sources" }).click();
  await expect(
    page.getByRole("dialog", { name: "Diagram sources" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await withAccountRefresh(page, () => page.goto("/"));
  await page.getByRole("button", { name: "Expand canvas" }).click();
  const drawing = page.locator(".diagram");
  await expect(drawing).toBeInViewport({ ratio: 1 });
  expect((await drawing.boundingBox())!.height).toBeGreaterThan(170);
  await expect(page.locator(".playback-panel")).toBeInViewport({ ratio: 1 });
});

test("keyboard links from a topic bring the requested diagram into view", async ({
  page,
}) => {
  for (const [topic, action] of [
    ["bcr", "See mechanism"],
    ["location", "See anatomy"],
  ] as const) {
    await withAccountRefresh(page, () => page.goto("/?topic=" + topic));
    const show = page.getByRole("button", { name: action });
    await show.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await show.press("Enter");
    await expect(
      page.getByRole("region", { name: "Interactive atlas" }),
    ).toBeFocused();
    await expect(page.locator(".diagram")).toBeInViewport();
  }
});

test("the complete guiding question precedes the phone diagram", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=4"),
  );
  const intro = page.locator(".mobile-intro");
  await expect(intro).toContainText(
    "tag bacteria, call for help and damage membranes?",
  );
  await expect(intro).toBeInViewport({ ratio: 1 });
  expect(await intro.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.locator('.wn-stage [data-inspect="phagocytosis"]').press("Enter");
  await expect(intro).toContainText("Exploring from Complement");
  await expect(intro).toContainText("Phagocytosis");
});

test.describe("touch neighbourhood", () => {
  test.use({ hasTouch: true });
  test("names are visible at fit and one tap follows a neighbour", async ({
    page,
  }) => {
    await withAccountRefresh(page, () => page.goto("/?topic=innate&map=focus"));
    const neighbour = page.locator(
      '.wn-stage [data-inspect="eosinophil"] .wn-halo',
    );
    const names = page.locator(".wn-rim-small:visible");
    await expect(names).toHaveCount(15);
    await expect(names.last()).toHaveText("Eosinophil");
    await expect(names.last()).toBeInViewport({ ratio: 1 });
    await neighbour.tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.locator('.wn-stage [data-focus="eosinophil"]'),
    ).toBeVisible();
  });
});

test("anatomy offers full-size rows for the same topics as the diagram", async ({
  page,
}) => {
  const original = "/?view=anatomy&topic=cdc2&site=blood";
  await withAccountRefresh(page, () => page.goto(original));
  const summary = page
    .locator("aside summary")
    .filter({ hasText: "In this drawing" });
  const list = page
    .locator("aside details")
    .filter({ has: page.locator("summary", { hasText: "In this drawing" }) });
  const rows = list.locator(".topics button");
  await expect(rows.first()).toBeHidden();
  await summary.click();
  await expect(rows).toHaveCount(
    await page.locator(".ir-sites .site-key").count(),
  );
  const target = list.getByRole("button", {
    name: /Type 1 conventional dendritic cell/,
  });
  await expect(target).toBeVisible();
  expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await target.click();
  await expect(page).toHaveURL(original.replace("cdc2", "cdc1"));
  await expect(page.locator('.site-key[data-inspect="cdc1"]')).toHaveAttribute(
    "aria-current",
    "true",
  );
});

test("quiz feedback comes into view above the bottom bar", async ({ page }) => {
  for (const [height, reducedMotion] of [
    [812, "reduce"],
    [667, "no-preference"],
  ] as const) {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 375, height });
    await withAccountRefresh(page, () => page.goto("/?journey=organs&step=6"));
    const feedback = page.getByRole("status").filter({ hasText: /\S/ });
    // Measure both together, so that a moving page cannot mix two moments.
    const clear = () =>
      feedback.evaluate((element) => {
        const bar = document.querySelector(".footer")!.getBoundingClientRect();
        const box = element.getBoundingClientRect();
        return box.top > 0 && box.bottom <= bar.top;
      });
    for (const [answer, reply] of [
      ["Thymus", "Try again"],
      ["Spleen", "Correct!"],
    ] as const) {
      await page.getByRole("radio", { name: answer }).check();
      await page.getByRole("button", { name: "Check answer" }).click();
      await expect(feedback).toContainText(reply);
      await expect.poll(clear).toBe(true);
      if (reply === "Correct!")
        await expect(page.locator(".mech")).toBeVisible();
      // The picture above grows with the answer. Wait until nothing moves.
      await feedback.evaluate(async (element) => {
        let last = NaN;
        for (let still = 0; still < 20;) {
          await new Promise((resolve) => requestAnimationFrame(resolve));
          const { top } = element.getBoundingClientRect();
          still = top === last ? still + 1 : 0;
          last = top;
        }
      });
      // Without scrolling, the reply would sit behind the bar.
      if (reply === "Correct!")
        expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      expect(await clear()).toBe(true);
    }
  }
});

test("late quiz feedback leaves the page still for a reader who moved on", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await withAccountRefresh(page, () => page.goto("/?journey=organs&step=6"));
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/_.data",
    async (route) => {
      await pending;
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole("radio", { name: "Thymus" }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  const share = page.getByRole("button", { name: "Share", exact: true });
  await share.focus();
  await page.evaluate(() => window.scrollTo(0, 0));
  release();
  await expect(
    page.getByRole("status").filter({ hasText: "Try again" }),
  ).toHaveCount(1);
  await page.evaluate(async () => {
    for (let i = 0; i < 10; i++)
      await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(share).toBeFocused();
});

test("a new reader sees what the atlas is and where to start", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  const intro = page.locator(".mobile-intro");
  await expect(intro).toContainText("short illustrated journeys");
  const start = intro.getByRole("button", { name: "Start with the basics" });
  await expect(start).toBeInViewport({ ratio: 1 });
  expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await start.click();
  await expect(page).toHaveURL(/journey=defences/);
  await expect(start).toHaveCount(0);
});
