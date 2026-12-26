import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

test.use({ reducedMotion: "reduce", trace: "off" });

async function audit(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect
    .soft(
      violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map((n) => n.target),
      })),
      screen,
    )
    .toEqual([]);
}

const options = (page: Page) => page.locator(".recall-option");
const next = (page: Page) =>
  page.getByRole("button", { name: "Next", exact: true });

// The deck is shuffled for each visit, so try the choices in order.
async function nameCard(page: Page) {
  for (const option of await options(page).all()) {
    await option.click();
    if (await next(page).isVisible()) return;
  }
}

test("a reader plays a round on a phone and gets missed cards back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/practice");
  await expect(page).toHaveTitle("Who’s that cell? · Immune Routes");
  await audit(page, "decks");
  await page.getByRole("link", { name: /^Innate defence/ }).click();
  await expect(page).toHaveURL("/practice?deck=innate");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(options(page)).toHaveCount(3);
  await audit(page, "card");

  // The clue, every option and the main button share the first screen.
  const bar = await page.locator(".recall-bar button").boundingBox();
  for (const option of await options(page).all()) {
    const box = await option.boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.y + box!.height).toBeLessThanOrEqual(bar!.y);
  }
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(812);

  let cards = 0;
  for (; (await options(page).count()) && cards < 12; cards++) {
    await nameCard(page);
    await expect(next(page)).toBeFocused();
    await expect(page.locator(".recall-colour")).toBeVisible();
    await expect(page.locator(".recall-gap")).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "See it in the atlas" }),
    ).toHaveAttribute("href", /^\/\?map=focus&topic=/);
    await next(page).click();
  }
  expect(cards).toBeGreaterThanOrEqual(6);
  expect(cards).toBeLessThanOrEqual(12);

  await expect(
    page.getByRole("heading", { name: "One for the road" }),
  ).toBeFocused();
  await page.locator(".predict-option").first().click();
  await audit(page, "guess");
  await page.getByRole("button", { name: "See your collection" }).click();
  await expect(
    page.getByRole("heading", { name: "Your collection" }),
  ).toBeFocused();
  const collected = page.locator(".recall-collection a");
  await expect(collected).toHaveCount(6);
  await expect(collected.getByText("Another look")).toHaveCount(cards - 6);
  if (cards > 6) await expect(collected.first()).toContainText("Another look");
  await audit(page, "collection");
  await page.getByRole("button", { name: "Play again with new cards" }).click();
  await expect(options(page)).toHaveCount(3);
  await expect(page).toHaveURL("/practice?deck=innate");
});

test("another choice explains itself and leaves the card open", async ({
  page,
}) => {
  await page.goto("/practice?deck=adaptive");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  // Move on until the first choice is not the answer.
  const missed = page.locator('.recall-option[data-state="missed"]');
  await expect(async () => {
    await page.keyboard.press("1");
    if (await next(page).isVisible()) await page.keyboard.press("Enter");
    await expect(missed).toHaveCount(1, { timeout: 200 });
  }).toPass();
  await expect(missed).toBeDisabled();
  await expect(missed).toContainText(/That’s|Those are/);
  await expect(page.getByRole("status")).toContainText("Not yet.");
  await expect(next(page)).toHaveCount(0);
  await page.keyboard.press("2");
  if (!(await next(page).isVisible())) await page.keyboard.press("3");
  await expect(next(page)).toBeFocused();
  await expect(page.getByRole("status")).toContainText("Yes.");
});

test("the first card is in the page as sent and nothing is stored", async ({
  page,
}) => {
  const response = await page.request.get("/practice?deck=regulation");
  const html = await response.text();
  expect(html.match(/class="recall-option"/g)).toHaveLength(3);
  // The production policy blocks inline styles.
  expect(html).not.toMatch(/\sstyle="/);
  await page.goto("/practice?deck=regulation");
  await nameCard(page);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((key) => /practice|recall/.test(key)),
    ),
  ).toEqual([]);
});

test("options and the next button stay reachable on a small phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ["/practice", "/practice?deck=all", "/guide"]) {
    await page.goto(path);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.goto("/practice?deck=all");
  await nameCard(page);
  await expect(next(page)).toBeInViewport({ ratio: 1 });
  await page.getByRole("contentinfo").getByRole("link").last().click();
  await expect(page).toHaveURL("/contact");
});

test("the guide marks the first journey and lists the illustrated lesson in order", async ({
  page,
}) => {
  await page.goto("/guide");
  const stops = page.locator(".course-stop");
  await expect(stops.first()).toContainText("Start here");
  await expect(stops.first().getByRole("link")).toHaveAttribute(
    "href",
    "/?journey=defences&view=mechanism",
  );
  const titles = await stops.locator("strong").allTextContents();
  expect(titles.indexOf("Linked recognition →")).toBe(
    titles.indexOf("Helper T cells at work →") + 1,
  );
  await audit(page, "guide");
  await page.getByRole("link", { name: /^Who’s that cell/ }).click();
  await expect(page).toHaveURL("/practice");
});
