import { expect, type Page, test } from "@playwright/test";
import { claims } from "@repo/knowledge-base";

import { withAccountRefresh } from "./account-refresh";

test.use({ reducedMotion: "reduce" });

declare global {
  interface Window {
    staleText: string[];
  }
}

// Page translators such as Google Translate swap each text node for nested
// <font> elements, including text added later. React keeps the original nodes.
// Removing one, or inserting beside it, throws. Updating one changes nothing on
// screen, so record that too. The words stay in English to keep them testable.
async function translate(page: Page) {
  await page.evaluate(() => {
    window.staleText = [];
    const detached = new MutationObserver((records) => {
      for (const { target } of records)
        window.staleText.push(target.textContent ?? "");
    });
    function wrap(text: Node) {
      if (
        !text.textContent?.trim() ||
        !text.parentElement ||
        text.parentElement.closest("font, script, style, textarea")
      )
        return;
      const outer = document.createElement("font");
      const inner = outer.appendChild(document.createElement("font"));
      inner.textContent = text.textContent;
      text.parentElement.replaceChild(outer, text);
      detached.observe(text, { characterData: true });
    }
    function visit(root: Node) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const found = root instanceof Text ? [root as Node] : [];
      while (walker.nextNode()) found.push(walker.currentNode);
      found.forEach(wrap);
    }
    new MutationObserver((records) => {
      for (const { type, target, addedNodes } of records)
        if (type === "characterData") visit(target);
        else addedNodes.forEach(visit);
    }).observe(document.body, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    visit(document.body);
  });
  await expect(page.locator("h1 > font > font")).toBeVisible();
}

async function expectIntact(page: Page) {
  await expect(
    page.getByRole("heading", { name: "Couldn’t load the atlas" }),
  ).toHaveCount(0);
  expect(await page.evaluate(() => window.staleText)).toEqual([]);
}

test("a translated journey survives a detour and a quiz", async ({ page }) => {
  await withAccountRefresh(page, () => page.goto("/?step=4&topic=tcr"));
  await translate(page);
  const progress = page.locator(".progress > span");
  const heading = page.locator("#reading");
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(heading).toHaveText("Recognise the pair");
  await expect(progress).toHaveText("Step 4 of 5");
  await page.getByRole("button", { name: "Previous step" }).click();
  await expect(heading).toHaveText("Display a fragment");
  await expect(progress).toHaveText("Step 3 of 5");

  const related = page.locator(".topics button");
  const topic = await related.first().locator("b").textContent();
  await related.first().click();
  await expect(heading).toHaveText(topic!);
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(heading).toHaveText("Display a fragment");
  await page.getByRole("button", { name: "Step 5: " }).click();
  await expect(progress).toHaveText("Step 5 of 5");

  const answer = page.getByRole("radio");
  const check = page.getByRole("button", { name: "Check answer" });
  const feedback = page.getByRole("status");
  await answer.nth(0).check();
  await check.click();
  await expect(feedback).toContainText("Try again");
  await answer.nth(1).check();
  await expect(feedback).toHaveText("");
  await check.click();
  await expect(feedback).toContainText("Correct!");
  await expect(page.locator(".finish-count")).toContainText("1 of ");
  await page.getByRole("button", { name: "Restart journey" }).click();
  await expect(progress).toHaveText("Step 1 of 5");
  await expectIntact(page);
});

test("a translated atlas can leave its first view and change diagrams", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  await translate(page);
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.locator(".progress > span")).toHaveText("Step 2 of 5");
  for (const view of ["Network", "Anatomy", "Mechanism"]) {
    const button = page.getByRole("button", { name: view, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByRole("button", { name: "Explore", exact: true }).click();
  await expect(page.locator("#reading")).toHaveText("Immune network");
  await expectIntact(page);
});

test("translated evidence results and claims stay up to date", async ({
  page,
}) => {
  await page.goto("/evidence");
  const topics = page.getByRole("button", { name: /^Topics / });
  // Translate once the page responds, as a reader would see it.
  await expect(async () => {
    await topics.click();
    await expect(topics).toHaveAttribute("aria-pressed", "true", {
      timeout: 500,
    });
  }).toPass();
  await translate(page);
  const search = page.getByRole("searchbox", { name: "Search evidence" });
  const status = page.getByRole("status");
  await page.getByRole("button", { name: /^All / }).click();
  await search.fill("unknown-claim-xyz");
  await expect(status).toHaveText("0 results");
  await search.fill("C-003");
  await expect(status).toHaveText(/^[1-9]\d* results?$/);
  await page.getByRole("link", { name: /^View claim C-003 / }).click();
  const claim = page.getByRole("article").first();
  await expect(claim).toContainText(claims["C-003"]!.limit);
  await page.getByRole("link", { name: "C-002", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "C-002" })).toBeFocused();
  await expect(claim).toContainText(claims["C-002"]!.limit);
  await expectIntact(page);
});

test("a translated practice card reveals its answer", async ({ page }) => {
  await page.goto("/practice");
  await page.getByRole("link", { name: /^Innate defence/ }).click();
  const options = page.locator(".recall-option");
  await expect(options).toHaveCount(3);
  await translate(page);
  const next = page.getByRole("button", { name: "Next", exact: true });
  for (const option of await options.all()) {
    await option.click();
    if (await next.isVisible()) break;
  }
  await expect(
    page.getByRole("link", { name: "See it in the atlas" }),
  ).toBeVisible();
  await next.click();
  await expect(page.locator(".recall-status .sr-only")).toContainText(
    "Card 2 of ",
  );
  await expectIntact(page);
});
