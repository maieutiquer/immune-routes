import { expect, type Page, test } from "@playwright/test";

import { withAccountRefresh } from "./account-refresh";
import { breakDrawings } from "./break-drawings";

test.use({ reducedMotion: "reduce" });

const atlas = (page: Page) =>
  page.getByRole("region", { name: "Interactive atlas" });

test("a failed drawing leaves the lesson, its steps and the quiz usable", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  const { alert, retry } = failure(page);
  await breakDrawings(page);
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page).toHaveURL("/?step=2");
  await expect(alert).toContainText("couldn’t show this picture");
  await expect(page.locator("#reading")).toBeVisible();
  await expect(page.locator(".lesson-explanation")).toBeVisible();

  // Failing on the way to a new scene must not reach the page either.
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page).toHaveURL("/?step=3");
  await expect(alert).toBeVisible();
  await page.getByRole("button", { name: /Step 5:/ }).click();
  await page.getByRole("radio").nth(1).check();
  await expect(alert).toBeHidden();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status")).toContainText("Correct!");
  await expect(retry).toBeVisible();
});

test("Try again reports a second failure and then restores the drawing", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  const { alert, retry } = failure(page);
  const repair = await breakDrawings(page);
  await page.getByRole("button", { name: "Next step" }).click();
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(alert).toContainText("still won’t open");
  await expect(retry).toBeFocused();
  await repair();
  await page.keyboard.press("Enter");
  await expect(atlas(page).locator(".diagram svg").first()).toBeVisible();
  await expect(alert).toBeHidden();
  await expect(atlas(page)).toBeFocused();
});

test("a retry that fails while rendering keeps the keyboard on Try again", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=2"),
  );
  const { alert, retry } = failure(page);
  // The network drawing works out the angle of each link as it renders.
  await page.evaluate(() => {
    Math.atan2 = () => {
      throw new Error("Injected render failure");
    };
  });
  await page.getByRole("button", { name: "Next step" }).click();
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(alert).toContainText("still won’t open");
  await expect(retry).toBeFocused();
});

test("a failed illustration in the text keeps the lesson and the main drawing", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=4"),
  );
  const panel = page.getByRole("complementary");
  await expect(panel.locator(".example")).toBeVisible();
  // Changing the speed adjusts the animations that are already running.
  await page.evaluate(() => {
    Element.prototype.getAnimations = function () {
      if (this.closest("aside") && !document.body.dataset.repaired)
        throw new Error("Injected drawing failure");
      return [];
    };
  });
  await panel.getByRole("button", { name: /^Animation speed/ }).click();
  await expect(panel.getByRole("alert")).toContainText(
    "couldn’t show this picture",
  );
  await expect(panel.locator(".lesson-explanation")).toBeVisible();
  await expect(atlas(page).locator(".diagram svg").first()).toBeVisible();
  await expect(atlas(page).getByRole("alert")).toBeHidden();

  await page.evaluate(() => {
    document.body.dataset.repaired = "true";
  });
  await panel.getByRole("button", { name: "Try again" }).focus();
  await page.keyboard.press("Enter");
  await expect(panel.locator(".example")).toBeVisible();
  await expect(page.locator("#reading")).toBeFocused();
  await expect(page.locator("#reading")).toBeInViewport();
});

test("moving to another step gives the drawing a fresh start", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=2"),
  );
  const { alert } = failure(page);
  const repair = await breakDrawings(page);
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(alert).toBeVisible();
  await repair();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(atlas(page).locator(".diagram svg").first()).toBeVisible();
  await expect(alert).toBeHidden();
});

test("a phone shows the message and the lesson without sideways scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await withAccountRefresh(page, () => page.goto("/"));
  await breakDrawings(page);
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(failure(page).retry).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#reading")).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("the error page can reload the atlas", async ({ page }) => {
  // The canvas itself uses this observer, outside the drawing. Fail once.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("failed")) return;
    sessionStorage.setItem("failed", "true");
    window.IntersectionObserver = class extends IntersectionObserver {
      constructor(callback: IntersectionObserverCallback) {
        super(callback);
        throw new Error("Injected canvas failure");
      }
    };
  });
  await page.goto("/?step=3");
  await expect(page.getByRole("alert")).toContainText(
    "Couldn’t load the atlas",
  );
  await expect(
    page.getByRole("link", { name: "Open Immune Routes" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page).toHaveURL("/?step=3");
  await expect(page.locator("#reading")).toBeVisible();
});

function failure(page: Page) {
  return {
    alert: atlas(page).getByRole("alert"),
    retry: atlas(page).getByRole("button", { name: "Try again" }),
  };
}
