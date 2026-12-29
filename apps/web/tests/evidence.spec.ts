import { expect, test } from "@playwright/test";
import { claims, entries, studies } from "@repo/knowledge-base";

test.use({ reducedMotion: "reduce" });

test("guests can search locally, follow a claim and return to their results", async ({
  page,
}) => {
  await page.goto("/science");
  await page
    .getByRole("main")
    .getByRole("link", { name: "scientific evidence index" })
    .click();
  const input = page.getByRole("searchbox", { name: "Search evidence" });
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await input.fill("Lanzavecchia");
  const source = page.getByRole("article").first();
  await expect(source).toContainText(claims["C-003"]!.locator);
  await expect(source).toContainText(claims["C-003"]!.limit);
  await expect(
    source.getByRole("link", { name: /Lanzavecchia/ }),
  ).toHaveAttribute("href", claims["C-003"]!.url);
  await expect(
    source.getByRole("link", { name: /Lanzavecchia/ }),
  ).toHaveAccessibleName(
    claims["C-003"]!.source +
      " " +
      claims["C-003"]!.locator +
      " (opens in a new tab)",
  );
  await expect(page).toHaveURL("/evidence");
  expect(requests.some((url) => url.includes("Lanzavecchia"))).toBe(false);
  await source.getByRole("link", { name: /View claim C-003/ }).press("Enter");
  await expect(page).toHaveURL("/evidence?claim=C-003");
  await expect(page.getByRole("heading", { name: "C-003" })).toBeFocused();
  await expect(
    page.getByRole("link", { name: "C-003", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Capture the protein" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "B-cell receptor", exact: true }),
  ).toBeVisible();
  const crossReference = page
    .getByRole("link", { name: "C-002", exact: true })
    .last();
  await crossReference.press("Enter");
  await expect(page.getByRole("heading", { name: "C-002" })).toBeFocused();
  await page.goBack();
  await expect(crossReference).toBeFocused();
  await expect(crossReference).toBeInViewport();
  await page.goBack();
  await expect(input).toHaveValue("Lanzavecchia");
  await expect(
    source.getByRole("link", { name: /View claim C-003/ }),
  ).toBeFocused();
  await input.fill("unknown-claim-xyz");
  await expect(page.getByRole("status")).toHaveText("0 results");
  await page.getByRole("button", { name: "Reset search" }).click();
  await expect(input).toBeFocused();
  await page.getByRole("button", { name: /^Topics / }).click();
  await expect(page.getByRole("status")).toHaveText(
    Object.keys(entries).length + " results",
  );
  const rows = page.getByRole("article");
  const before = await rows.count();
  await page.getByRole("button", { name: "Show more results" }).press("Enter");
  await expect(rows.nth(before)).toBeFocused();
});

test("narrow screens can browse mechanisms and reveal quiz explanations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/evidence");
  const categories = page.getByRole("combobox", { name: "Show" });
  await categories.selectOption("Mechanisms");
  const first = page.getByRole("article").first();
  await expect(first).toContainText("B-cell capture");
  await expect(
    first.getByRole("link", { name: "B-cell receptor", exact: true }),
  ).toHaveAttribute("href", "/?view=mechanism&map=focus&topic=bcr");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await categories.selectOption("Quizzes");
  await expect(page.getByRole("status")).toHaveText(
    studies.length + 1 + " results",
  );
  await expect(first.getByText(/^Correct ·/)).toBeHidden();
  await first.locator("summary").press("Enter");
  await expect(first.getByText(/^Correct ·/)).toBeVisible();
  await expect(first.getByText(/^Hint ·/)).toHaveCount(2);
  await expect(first).toContainText(
    "The protein links the two cells’ responses",
  );
  await first.getByRole("link", { name: "Take quiz" }).click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(3);
});

test("claim permalinks work without opening the atlas first", async ({
  page,
}) => {
  await page.goto("/evidence?claim=C-716");
  await expect(page.getByRole("heading", { name: "C-716" })).toBeVisible();
  await page.getByRole("link", { name: "Open in atlas" }).first().click();
  await expect(page.locator(".ir-sites")).toBeVisible();
  await page.goto("/evidence?claim=missing");
  await expect(
    page.getByRole("heading", { name: "Claim not found" }),
  ).toBeVisible();
  await page
    .getByRole("main")
    .getByRole("link", { name: "Evidence index" })
    .click();
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("a reader can report one claim from the index on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/evidence?claim=C-003");
  await page
    .getByRole("link", { name: "Report a problem with claim C-003" })
    .press("Enter");
  await expect(page).toHaveURL("/contact?claim=C-003#corrections");
  await expect(
    page.getByRole("heading", { name: "Scientific corrections and feedback" }),
  ).toBeInViewport();
  const report = page.getByRole("textbox", { name: "Report for claim C-003" });
  await expect(report).toHaveValue(/^Claim: C-003\n/);
  expect(await report.inputValue()).toContain(claims["C-003"]!.text);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const correction = "The cited figure shows mouse cells & not human cells.";
  await report.fill((await report.inputValue()) + correction);
  // The heading target moves the tab order to the report.
  await page.getByRole("heading", { name: /^Scientific corrections/ }).click();
  await page.keyboard.press("Tab");
  await expect(report).toBeFocused();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text;
        },
      },
      configurable: true,
    });
  });
  const copy = page.getByRole("button", { name: "Copy report" });
  await expect(copy).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Report copied");
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied",
    await report.inputValue(),
  );
  await expect(page.locator("body")).toHaveAttribute(
    "data-copied",
    new RegExp(correction),
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await copy.press("Enter");
  await expect(page.getByRole("status")).toContainText("Copy the selected");
  await expect(report).toBeFocused();
  expect(
    await report.evaluate(
      (el: HTMLTextAreaElement) =>
        el.selectionStart === 0 && el.selectionEnd === el.value.length,
    ),
  ).toBe(true);
});

test("a shared claim keeps keyboard focus when its scripts load late", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/evidence?claim=C-003", { waitUntil: "commit" });
  const link = page.getByRole("link", { name: /^Report a problem/ });
  await link.focus();
  release();
  // React marks the elements it has taken over.
  await page.waitForFunction(() =>
    Object.keys(document.querySelector("main")!).some((key) =>
      key.startsWith("__react"),
    ),
  );
  await page.waitForLoadState("networkidle");
  await expect(link).toBeFocused();
});

test("a claim report cannot be edited until it can keep the text", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/*.js", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/contact?claim=C-003", { waitUntil: "commit" });
  const report = page.getByRole("textbox", { name: "Report for claim C-003" });
  await expect(report).not.toBeEditable();
  release();
  await expect(report).toBeEditable();
  await report.fill("A correction");
  await expect(report).toHaveValue("A correction");
});

test("diagram sources link to a report for each claim", async ({ page }) => {
  await page.goto("/?step=2");
  await page.getByRole("button", { name: "Diagram sources" }).click();
  const report = page
    .getByRole("dialog")
    .getByRole("link", { name: "Report a problem with claim C-003" });
  await expect(report).toHaveAttribute(
    "href",
    "/contact?claim=C-003#corrections",
  );
  // The atlas keeps an unsaved quiz answer only while its page stays open.
  await expect(report).toHaveAttribute("target", "_blank");
  await expect(report).toHaveAccessibleName(/opens in a new tab/);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the report is ready to select and unknown claims are ignored", async ({
    page,
  }) => {
    await page.goto("/contact?claim=C-003#corrections");
    await expect(
      page.getByRole("textbox", { name: "Report for claim C-003" }),
    ).toHaveValue(/What is wrong:/);
    // Text typed before scripts load would be replaced.
    await expect(page.getByRole("textbox")).not.toBeEditable();
    await expect(page.getByRole("button")).toHaveCount(0);
    for (const claim of ["C-000", "__proto__", '"><img src=x id=hostile>']) {
      await page.goto("/contact?claim=" + encodeURIComponent(claim));
      await expect(
        page.getByRole("heading", { name: "Contact", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("textbox")).toHaveCount(0);
      expect(await page.content()).not.toContain("hostile");
    }
  });
});
