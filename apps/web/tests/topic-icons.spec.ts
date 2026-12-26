import { expect, test } from "@playwright/test";
import { entries } from "@repo/knowledge-base";

import { withAccountRefresh } from "./account-refresh";

test.use({ reducedMotion: "no-preference" });

test("the library draws every topic", async ({ page }) => {
  await withAccountRefresh(page, () => page.goto("/"));
  await page.getByRole("button", { name: "Library" }).click();
  const icons = page.getByRole("dialog").locator(".topic-glyph");
  await expect(icons.first()).toBeVisible();
  const rendered = await icons.evaluateAll((nodes) =>
    nodes.flatMap((node) => {
      const { width, height } = (node as SVGSVGElement).getBBox();
      return width > 0 && height > 0 ? [node.getAttribute("data-glyph")] : [];
    }),
  );
  expect(new Set(rendered)).toEqual(new Set(Object.keys(entries)));
});

test("topic icons follow keyboard selection while commentary stays optional", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=antibody-partners"),
  );
  const grid = page.getByRole("region", { name: "Journey overview" });
  const selected = grid.locator("[aria-current] .kind-icon");
  const glyph = selected.locator(".topic-glyph");
  await expect(glyph).toHaveAttribute("data-glyph", "fab-fc");
  const button = grid.getByRole("button", { name: /Fc receptor/ });
  await button.press("Enter");
  await expect(glyph).toHaveAttribute("data-glyph", "fc-receptor");
  await expect(selected).not.toHaveCSS("animation-name", "none");
  await expect(button).toBeFocused();
  await expect(page.getByRole("figure")).toContainText("other end");
  await page.getByRole("button", { name: "Cast commentary" }).click();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(glyph).toHaveAttribute("data-glyph", "adcp");
  await expect(page.getByRole("figure")).toHaveCount(0);
  await expect(page.getByText(entries.adcp!.description)).toBeVisible();
});
