import { expect, type Locator, type Page, test } from "@playwright/test";
import { entries } from "@repo/knowledge-base";

import { withAccountRefresh } from "./account-refresh";

// The outlines, colours and symbols that make one drawing differ from
// another. A small glyph leaves out its fine grain, which is all circles.
function outline(drawing: Locator) {
  return drawing.evaluate((node) =>
    Array.from(node.querySelectorAll("path, rect, ellipse, use"), (shape) =>
      ["d", "fill", "stroke", "href"]
        .map((name) => shape.getAttribute(name))
        .join(" "),
    ),
  );
}

test("every map topic is drawn, and opens as the same drawing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withAccountRefresh(page, () => page.goto("/?map=all"));
  const nodes = page.locator(".map-node");
  await expect(nodes.locator("title")).toHaveCount(0);
  const drawn = await nodes.evaluateAll((items) =>
    items.flatMap((item) => {
      const bounds = item.querySelector("g")?.getBBox();
      return bounds && bounds.width > 15 && bounds.height > 20
        ? [item.getAttribute("data-inspect")]
        : [];
    }),
  );
  expect(new Set(drawn)).toEqual(new Set(Object.keys(entries)));

  for (const id of [
    "macrophage",
    "basophil",
    "dendritic",
    "bcell",
    "antibody",
    "tcr",
    "igm",
    "spleen",
    "thymus",
    "epithelium",
    "marrow",
    "classical",
    "lectin",
    "acute-phase",
    "innate",
    "allograft",
    "germinal-centre",
    "lymph",
    "pd-l1",
  ]) {
    const small = await outline(
      page.locator(`.map-node[data-inspect="${id}"] > g`),
    );
    expect(small.length, id).toBeGreaterThan(0);
    await page.locator(`.map-node[data-inspect="${id}"]`).click();
    const opened = page.locator(`.wn [data-focus="${id}"] .wn-glyph`);
    await expect(opened).toBeVisible();
    expect(await outline(opened), id).toEqual(small);
    await page.getByTitle("Full network").click();
  }
});

test("processes and interactions have pictures of their own", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?map=all"));
  const pictures = await page.locator(".map-node").evaluateAll((items) =>
    items.map((item) => ({
      id: item.getAttribute("data-inspect")!,
      drawing: item.querySelector("g")!.innerHTML,
    })),
  );
  const seen = new Map<string, string>();
  for (const { id, drawing } of pictures) {
    if (["Cell", "Molecule", "Tissue", "Organ"].includes(entries[id]!.kind))
      continue;
    expect(seen.get(drawing), id).toBeUndefined();
    seen.set(drawing, id);
  }
});

function boxes(names: Locator) {
  return names.evaluateAll((items) =>
    items
      .filter((item) => getComputedStyle(item).display !== "none")
      .map((item) => {
        const { left, right, top, bottom } = item.getBoundingClientRect();
        return { text: item.textContent, left, right, top, bottom };
      }),
  );
}

async function expectApart(page: Page, minimum: number) {
  await page.evaluate(() => document.fonts.ready);
  const visible = await boxes(page.locator(".map-names text"));
  expect(visible.length).toBeGreaterThanOrEqual(minimum);
  for (const [i, a] of visible.entries())
    for (const b of visible.slice(i + 1)) {
      // Allow for the outline and the space around the letters.
      const overlap =
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6;
      expect(overlap, a.text + " and " + b.text).toBe(false);
    }
  return visible.length;
}

test("the busiest cells are always named and more names appear with zoom", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const size of [
    { width: 375, height: 812 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    await withAccountRefresh(page, () => page.goto("/?map=all"));
    const rest = await expectApart(page, 8);
    expect(rest).toBeLessThanOrEqual(10);
    await expect(
      page.locator(".map-names text", { hasText: /^B cell$/ }),
    ).toBeVisible();
    for (let i = 0; i < 4; i++) await page.getByTitle("Zoom in").click();
    await expect(page.getByTitle("Reset zoom")).toHaveText("200%");
    expect(await expectApart(page, rest)).toBeGreaterThan(rest);
  }
});

test.describe("touch", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  test("a tap beside a small topic opens the nearest one", async ({ page }) => {
    await withAccountRefresh(page, () => page.goto("/?map=all"));
    // Look for open space around a topic, then tap just outside its ring.
    const target = await page.locator(".atlas-map").evaluate((map) => {
      const rings = Array.from(
        map.querySelectorAll<SVGGElement>(".map-node"),
        (node) => {
          const box = node.querySelector(".map-halo")!.getBoundingClientRect();
          return {
            id: node.dataset.inspect!,
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
            r: box.width / 2,
          };
        },
      );
      for (const { id, x, y, r } of rings) {
        const point = { x, y: y - r - 8 };
        const clear = rings.every(
          (other) =>
            other.id === id ||
            Math.hypot(other.x - point.x, other.y - point.y) - other.r > 14,
        );
        const inside = map.getBoundingClientRect();
        if (clear && point.y > inside.top + 4) return { id, ...point };
      }
      return null;
    });
    expect(target).not.toBeNull();
    await page.touchscreen.tap(target!.x, target!.y);
    await expect(page.locator(`[data-focus="${target!.id}"]`)).toBeVisible();
  });
});

test("a mouse opens the drawing it points at, even under a name", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const id of ["bcr", "epithelium"]) {
    await withAccountRefresh(page, () => page.goto("/?map=all"));
    const ring = page.locator(`.map-node[data-inspect="${id}"] .map-halo`);
    const box = (await ring.boundingBox())!;
    // The ring belongs to the drawing as well as its middle.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height);
    await expect(page.locator(`.wn [data-focus="${id}"]`)).toBeVisible();
    await page.getByTitle("Full network").click();
    await page.locator(`.map-node[data-inspect="${id}"]`).click();
    await expect(page.locator(`.wn [data-focus="${id}"]`)).toBeVisible();
  }
});

test.describe("with a finger", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });

  test("a name on the map opens the topic it names", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await withAccountRefresh(page, () => page.goto("/?map=all"));
    const name = page.locator('.map-names [data-name="bcell"] tspan');
    const box = (await name.boundingBox())!;
    // The far end of this name covers the B-cell receptor.
    await page.touchscreen.tap(box.x + box.width - 3, box.y + box.height / 2);
    await expect(page.locator('.wn [data-focus="bcell"]')).toBeVisible();
  });
});
