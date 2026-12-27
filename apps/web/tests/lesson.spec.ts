import { expect, test } from "@playwright/test";

import { withAccountRefresh } from "./account-refresh";

test.use({ reducedMotion: "reduce" });

test("a guess reveals the explanation and never holds up the next step", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?step=2"));
  const guess = page.getByRole("region", { name: "Take a guess" });
  await expect(guess.locator(".predict-result")).toBeEmpty();
  await guess.getByRole("button", { name: /Unfolds it/ }).click();
  await expect(guess.locator(".predict-result")).toContainText(
    "breaks the protein into short peptides",
  );
  await expect(guess.locator('[data-answer="true"]')).toContainText(
    "Cuts it into short pieces",
  );
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page).toHaveURL("/?step=3");
  await expect(guess.locator(".predict-result")).toBeEmpty();
});

test("a detour returns to the view the reader left", async ({ page }) => {
  for (const view of ["", "&view=mechanism"]) {
    const lesson = "/?journey=complement&step=4" + view;
    await withAccountRefresh(page, () => page.goto(lesson));
    await page
      .getByRole("complementary")
      .getByRole("button", { name: /^Phagocytosis/ })
      .click();
    await page.getByRole("button", { name: "Anatomy" }).click();
    await page.getByRole("button", { name: "Resume journey" }).click();
    await expect(page).toHaveURL(lesson);
  }
});

test("a detour keeps the lesson's place and the open question", async ({
  page,
}) => {
  const lesson = "/?journey=barriers&view=anatomy&site=airway";
  await withAccountRefresh(page, () => page.goto(lesson));
  await page
    .locator(".atlas-panel .topic-heading + .topics button")
    .first()
    .click();
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(page).toHaveURL(lesson);

  const quiz = "/?journey=memory&step=5&view=mechanism";
  await withAccountRefresh(page, () => page.goto(quiz));
  await page.getByRole("radio").nth(1).check();
  await page.locator('.quiz-topic[data-inspect="memory-t"]').click();
  await page.getByTitle("Expand canvas").click();
  await page.goBack();
  await expect(page).toHaveURL(quiz);
  await expect(page.getByRole("radio").nth(1)).toBeChecked();
});

test("search forgives everyday spellings and Enter opens the best match", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  await page.getByRole("button", { name: "Search atlas..." }).click();
  const box = page.getByRole("searchbox");
  await box.fill("bacteria");
  await expect(
    page.getByRole("dialog").locator(".topics button"),
  ).not.toHaveCount(0);
  await box.fill("neutrophils");
  await box.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Neutrophil", exact: true }),
  ).toBeVisible();
});

test("the library narrows to one kind of topic", async ({ page }) => {
  await withAccountRefresh(page, () => page.goto("/"));
  await page.getByRole("button", { name: "Library", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Places", exact: true }).click();
  await expect(dialog.getByRole("button", { name: /^Spleen/ })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Neutrophil/ })).toHaveCount(
    0,
  );
});

test("sources load when a reader opens them and arrive with a shared link", async ({
  page,
}) => {
  const claim = "Source passages checked";
  await withAccountRefresh(page, () => page.goto("/?step=3"));
  await page.getByRole("button", { name: "View evidence" }).click();
  const dialog = page.getByRole("dialog", { name: "Evidence" });
  await expect(dialog).toContainText(claim);
  await expect(dialog.getByRole("article").first()).toBeVisible();
  const response = await page.request.get("/?step=3&evidence=1");
  expect(await response.text()).toContain("Lanzavecchia");
  const plain = await page.request.get("/?step=3");
  expect(await plain.text()).not.toContain("Lanzavecchia");
});

test.describe("on a phone", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });

  test("the step bar stays in reach and the explanation meets the picture", async ({
    page,
  }) => {
    for (const url of ["/?step=2", "/?journey=complement&step=4"]) {
      await withAccountRefresh(page, () => page.goto(url));
      const next = page.getByRole("button", { name: "Next step" });
      await expect(next).toBeInViewport({ ratio: 1 });
      expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.locator("#reading")).toBeInViewport();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(next).toBeInViewport({ ratio: 1 });
    }
    await page.getByRole("button", { name: /^Step 4 of 7/ }).tap();
    const sheet = page.getByRole("dialog", { name: "Complement" });
    await expect(sheet).toBeVisible();
    const box = (await sheet.boundingBox())!;
    expect(box.x).toBe(0);
    expect(Math.round(box.y + box.height)).toBe(812);
  });

  test("focus is never hidden behind the step bar", async ({ page }) => {
    await withAccountRefresh(page, () => page.goto("/?step=3"));
    const evidence = page.getByRole("button", { name: "View evidence" });
    await evidence.focus();
    const bar = (await page.locator(".footer").boundingBox())!;
    const box = (await evidence.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
  });
});
