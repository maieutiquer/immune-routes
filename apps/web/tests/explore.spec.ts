import { expect, type Locator, type Page, test } from "@playwright/test";
import { entries } from "@repo/knowledge-base";
import { mechanisms } from "@repo/knowledge-base/mechanisms";
import { edges } from "@repo/knowledge-base/network";
import { sites } from "@repo/knowledge-base/sites";

import { withAccountRefresh } from "./account-refresh";

test("the T-cell receptor faces MHC on the presenting or target cell", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [topic, mhc, tCellOnLeft] of [
    ["priming", "II", false],
    ["cdc2", "II", false],
    ["cd8", "I", true],
    ["cell-mediated", "I", true],
  ] as const) {
    await withAccountRefresh(page, () =>
      page.goto("/?view=mechanism&map=focus&topic=" + topic),
    );
    const actor = page.locator(`.mech [data-focus="${topic}"]`);
    const anchors = actor.locator(`[data-mhc="${mhc}"]`);
    await expect(anchors.locator("path")).toHaveCount(mhc === "I" ? 1 : 2);
    const receptor = await actor.locator('[data-receptor="tcr"]').boundingBox();
    const presenter = await anchors.boundingBox();
    expect(
      receptor!.x + receptor!.width / 2 < presenter!.x + presenter!.width / 2,
      topic,
    ).toBe(tCellOnLeft);
  }
});

test("intestinal vesicles travel through a cell in opposite directions", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const topic of ["microfold", "malt", "pigr"]) {
    await withAccountRefresh(page, () =>
      page.goto("/?view=mechanism&map=focus&topic=" + topic),
    );
    const actor = page.locator(`.mech [data-focus="${topic}"]`);
    const vesicle = actor.locator(".mech-vesicle");
    await expect(vesicle).toHaveCSS("animation-name", "mech-cross");
    const frames = await actor.evaluate((node) => {
      const cell = node
        .querySelector("[data-transport-cell]")!
        .getBoundingClientRect();
      const cargo = node.querySelector(".mech-vesicle")!;
      const animation = cargo.getAnimations()[0]!;
      animation.pause();
      const duration = Number(animation.effect!.getComputedTiming().duration);
      return [0, 0.25, 0.5, 0.75, 0.99].map((fraction) => {
        animation.currentTime = fraction * duration;
        const box = cargo.getBoundingClientRect();
        return {
          inside: box.left > cell.left && box.right < cell.right,
          opacity: Number(getComputedStyle(cargo).opacity),
          y: (box.y + box.height / 2 - cell.y) / cell.height,
        };
      });
    });
    // Measure the rendered movement. The lumen is above the epithelium.
    for (const [i, frame] of frames.entries()) {
      expect(frame.inside, topic).toBe(true);
      expect(frame.opacity, topic).toBeGreaterThan(0);
      const previous = frames[i - 1];
      if (previous) {
        if (topic === "pigr") expect(frame.y).toBeLessThan(previous.y);
        else expect(frame.y).toBeGreaterThan(previous.y);
      }
    }
  }
});

test("the follicular dendritic cell marker lands on a branching support cell", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?view=anatomy&topic=fdc&site=follicle"),
  );
  const drawing = page.locator(".ir-sites");
  const dot = await drawing
    .locator('.site-region:has([data-inspect="fdc"]) .site-pin[r="6"]')
    .boundingBox();
  const centres = await drawing
    .locator('[data-cell-shape="branch"]')
    .evaluateAll((cells) =>
      cells.map((cell) => {
        const { x, y, width, height } = cell
          .querySelector(".site-breathe circle")!
          .getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      }),
    );
  expect(
    centres.some(
      ({ x, y }) =>
        Math.hypot(x - dot!.x - dot!.width / 2, y - dot!.y - dot!.height / 2) <
        1,
    ),
  ).toBe(true);
});

async function freezePair(page: Page, id: string) {
  // Freeze the first frame at commit, even if the CI runner is slow.
  await page.locator(".canvas").evaluate((root, id) => {
    const observer = new MutationObserver(() => {
      const next = root.querySelector(`.wn [data-focus="${id}"]`);
      if (!next) return;
      observer.disconnect();
      for (const animation of root
        .querySelector(".wn")!
        .getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 0;
      }
    });
    observer.observe(root, { childList: true, subtree: true });
  }, id);
}

function samplePair(network: Locator) {
  return network.evaluate((root) => {
    const incoming = root.querySelector(".wn-stage [aria-current]")!;
    const leaving = root.querySelector('.wn-stage [data-emphasis="Previous"]')!;
    const frame = (node: Element, t: number) => {
      const move = node.getAnimations()[0]!;
      move.currentTime = Number(move.effect!.getComputedTiming().duration) * t;
      const r = node.querySelector(".wn-halo")!.getBoundingClientRect();
      return {
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
        radius: r.width / 2,
      };
    };
    return Array.from({ length: 51 }, (_, i) => {
      const a = frame(incoming, i / 50),
        b = frame(leaving, i / 50);
      return {
        x: b.x,
        radius: b.radius,
        gap: Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius,
      };
    });
  });
}

function positions(network: Locator) {
  return network
    .locator(".wn-stage .wn-node")
    .evaluateAll((nodes) =>
      Object.fromEntries(
        nodes.map((node) => [
          node.getAttribute("data-inspect"),
          getComputedStyle(node).transform,
        ]),
      ),
    );
}

test("Back, Forward and the lesson's Back button move the same live pair as a click", async ({
  page,
}) => {
  const original = "/?journey=complement&step=4";
  const detour = original + "&topic=phagocytosis";
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await withAccountRefresh(page, () => page.goto(original));
  const network = page.locator(".wn");
  const vertex = (id: string) =>
    network.locator(`.wn-stage [data-inspect="${id}"]`);
  async function hop(from: string, to: string, action: () => Promise<unknown>) {
    await freezePair(page, to);
    await action();
    await expect(vertex(to)).toHaveAttribute("aria-current", "true");
    await expect(vertex(from)).toHaveAttribute("data-emphasis", "Previous");
    const samples = await samplePair(network);
    expect(samples[0]!.radius).toBeGreaterThan(samples[50]!.radius);
    expect(Math.min(...samples.map((frame) => frame.gap))).toBeGreaterThan(0);
    // Finish the finite animations before taking the next measurement.
    await network.evaluate((svg) => {
      for (const animation of svg.getAnimations({ subtree: true }))
        if (animation.effect?.getComputedTiming().endTime !== Infinity)
          animation.finish();
    });
  }
  await hop("c3b", "phagocytosis", () => vertex("phagocytosis").press("Enter"));
  const before = await positions(network);
  await hop("phagocytosis", "macrophage", () =>
    vertex("macrophage").press("Enter"),
  );
  await hop("macrophage", "phagocytosis", () => page.goBack());
  expect(await positions(network)).toEqual(before);
  await expect(page).toHaveURL(detour);
  await expect(
    page.getByRole("button", { name: /^Back to C3b/ }),
  ).toBeVisible();
  await hop("phagocytosis", "c3b", () => page.goBack());
  await expect(page).toHaveURL(original);
  await hop("c3b", "phagocytosis", () => page.goForward());
  await expect(page).toHaveURL(detour);
  await hop("phagocytosis", "c3b", () =>
    page.getByRole("button", { name: /^Back to C3b/ }).click(),
  );
  await expect(page).toHaveURL(original);
});

test("phone topics keep clear when swapping between a row and the rim", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const [from, to] of [
    ["recombination", "bcr"],
    ["adaptive", "humoral"],
  ] as const) {
    await withAccountRefresh(page, () =>
      page.goto("/?topic=" + from + "&map=focus"),
    );
    const network = page.locator(".wn");
    await freezePair(page, to);
    await network.locator(`.wn-stage [data-inspect="${to}"]`).press("Enter");
    await expect(network.locator(`[data-focus="${to}"]`)).toBeVisible();
    const samples = await samplePair(network);
    expect(
      Math.min(...samples.map((frame) => frame.gap)),
      from,
    ).toBeGreaterThan(0);
  }
});

test("topics pass each other without touching at maximum zoom", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await withAccountRefresh(page, () => page.goto("/?topic=inflammation"));
  await page.getByTitle("Expand canvas").click();
  const zoom = page.getByTitle("Zoom in");
  for (let i = 0; i < 8; i++) await zoom.click();
  await expect(page.getByTitle("Reset zoom")).toHaveText("300%");
  const network = page.locator(".wn");
  await freezePair(page, "c5a");
  await network
    .getByRole("button", { name: "C5a", exact: true })
    .press("Enter");
  await expect(network.locator('[data-focus="c5a"]')).toBeVisible();
  const samples = await samplePair(network);
  expect(Math.min(...samples.map((frame) => frame.gap))).toBeGreaterThan(0);
});

test("choosing a topic in the picture leaves a scrolled page where it is", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withAccountRefresh(page, () => page.goto("/?topic=inflammation"));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const scrolled = await page.evaluate(() => window.scrollY);
  expect(scrolled).toBeGreaterThan(0);
  await page.locator('.wn [data-inspect="acute-phase"]').click();
  await expect(page.locator('.wn [data-focus="acute-phase"]')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
});

test("both network topics move from their zoomed positions without fading", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await withAccountRefresh(page, () => page.goto("/?topic=inflammation"));
  await page.getByTitle("Expand canvas").click();
  // At 200% the selected topic starts outside the reset SVG's bounds.
  const zoom = page.getByTitle("Zoom in");
  for (let i = 0; i < 4; i++) await zoom.click();
  await expect(page.getByTitle("Reset zoom")).toHaveText("200%");
  const network = page.locator(".wn");
  const source = network
    .getByRole("button", { name: "Acute-phase response", exact: true })
    .locator(".wn-halo");
  await source.hover();
  // Compare SVG geometry throughout. Browser automation bounding boxes
  // include the stroke, whose width also changes when the node shrinks.
  const circle = (locator: Locator) =>
    locator.evaluate((halo) => {
      const { x, y, width, height } = halo.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, width };
    });
  const before = await circle(source);
  const oldCentre = await circle(network.locator("[aria-current] .wn-halo"));
  await freezePair(page, "acute-phase");
  await source.click();
  const focus = network.locator('[data-focus="acute-phase"]');
  await expect(focus).toBeVisible();
  await expect(page.getByTitle("Show journey")).toBeVisible();
  expect(
    await focus.evaluate((node) => {
      const rect = node.querySelector(".wn-halo")!.getBoundingClientRect();
      return node.contains(
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        ),
      );
    }),
  ).toBe(true);
  const exit = network.locator(".wn-exit");
  await expect(exit.locator("[tabindex], [role=button]")).toHaveCount(0);
  await expect(exit).toHaveCSS("opacity", "1");
  await expect(network.locator(".wn-stage .wn-connections")).toHaveCSS(
    "opacity",
    "0",
  );
  const previous = network.locator('.wn-stage [data-emphasis="Previous"]');
  await expect(previous).toHaveAttribute("data-inspect", "inflammation");
  await expect(previous).toHaveCSS("opacity", "1");
  await expect(exit.locator(".wn-node[aria-current]")).toHaveCount(0);
  const oldStart = await circle(previous.locator(".wn-halo"));
  expect(oldStart.x).toBeCloseTo(oldCentre.x, 0);
  expect(oldStart.y).toBeCloseTo(oldCentre.y, 0);
  expect(oldStart.width).toBeCloseTo(oldCentre.width, 0);
  const [start, middle, end] = await focus.evaluate((node) => {
    const move = node.getAnimations()[0]!;
    const duration = Number(move.effect!.getComputedTiming().duration);
    const frames = [0, 0.3, 1].map((fraction) => {
      move.currentTime = duration * fraction;
      const box = node.querySelector(".wn-halo")!.getBoundingClientRect();
      return {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        width: box.width,
      };
    });
    move.currentTime = duration / 4;
    return frames;
  });
  expect(start!.x).toBeCloseTo(before.x, 0);
  expect(start!.y).toBeCloseTo(before.y, 0);
  expect(start!.width).toBeCloseTo(before.width, 0);
  expect(middle!.x).toBeLessThan(start!.x);
  expect(middle!.x).toBeGreaterThan(end!.x);
  const box = (await network.boundingBox())!;
  expect(end!.x).toBeCloseTo(box.x + box.width / 2, 0);
  const samples = await samplePair(network);
  expect(samples[0]!.radius).toBeGreaterThan(samples[25]!.radius);
  expect(samples[25]!.radius).toBeGreaterThan(samples[50]!.radius);
  expect(samples[50]!.x).toBeGreaterThan(samples[0]!.x);
  expect(samples.every(({ gap }) => gap > 0)).toBe(true);
  await page.getByTitle("Pause diagram").click();
  expect(await previous.evaluate((node) => node.getAnimations().length)).toBe(
    0,
  );
  expect(await focus.evaluate((node) => node.getAnimations().length)).toBe(0);
  await expect(exit).toHaveCount(0);
  await expect(network.locator(".wn-connections")).toHaveCSS("opacity", "1");
  await focus.click();
  await expect(page.getByTitle("Expand canvas")).toBeVisible();
});

test("paused and reduced-motion network selections centre immediately with keyboard focus", async ({
  page,
}) => {
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    await page.emulateMedia({ reducedMotion });
    await withAccountRefresh(page, () => page.goto("/?topic=inflammation"));
    if (reducedMotion === "no-preference")
      await page.getByTitle("Pause diagram").click();
    await page
      .locator(".wn")
      .getByRole("button", { name: "C5a", exact: true })
      .press("Enter");
    const focus = page.locator('.wn [data-focus="c5a"]');
    await expect(focus).toBeFocused();
    expect(await focus.evaluate((node) => node.getAnimations().length)).toBe(0);
    const previous = page.locator('.wn-stage [data-emphasis="Previous"]');
    await expect(previous).toHaveAttribute("data-inspect", "inflammation");
    expect(await previous.evaluate((node) => node.getAnimations().length)).toBe(
      0,
    );
    await expect(page.locator(".wn-exit")).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL("/?topic=inflammation");
    await expect(previous).toHaveAttribute("data-inspect", "c5a");
    for (const node of [previous, page.locator(".wn-stage [aria-current]")]) {
      expect(await node.evaluate((el) => el.getAnimations().length)).toBe(0);
    }
    await expect(page.locator(".wn-exit")).toHaveCount(0);
  }
});

// Hold every scripted move at the first frame in which the selector matches.
async function freezeArrival(page: Page, selector: string) {
  await page.locator(".canvas").evaluate((root, selector) => {
    const observer = new MutationObserver(() => {
      if (!root.querySelector(selector)) return;
      observer.disconnect();
      for (const animation of root
        .querySelector(".diagram")!
        .getAnimations({ subtree: true }))
        if (!(animation instanceof CSSAnimation)) {
          animation.pause();
          animation.currentTime = 0;
        }
    });
    observer.observe(root, { childList: true, subtree: true });
  }, selector);
}

function halo(locator: Locator) {
  return locator.evaluate((circle) => {
    const { x, y, width, height } = circle.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, width };
  });
}

async function settle(page: Page) {
  await page.locator(".diagram").evaluate((root) => {
    for (const animation of root.getAnimations({ subtree: true }))
      if (!(animation instanceof CSSAnimation)) animation.finish();
  });
}

function expectSamePlace(
  a: Awaited<ReturnType<typeof halo>>,
  b: Awaited<ReturnType<typeof halo>>,
) {
  expect(Math.abs(a.x - b.x)).toBeLessThan(1.5);
  expect(Math.abs(a.y - b.y)).toBeLessThan(1.5);
  expect(Math.abs(a.width - b.width)).toBeLessThan(1.5);
}

for (const size of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
])
  test(`a topic glides from the full map and back at ${size.width} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await withAccountRefresh(page, () => page.goto("/?map=all"));
    const place = page.locator(
      '.map-node[data-inspect="macrophage"] .map-halo',
    );
    const centre = page.locator('.wn [data-focus="macrophage"]');
    const flight = page.locator('[data-flight="macrophage"] .wn-halo');
    await expect(place).toBeVisible();
    // Wait for the drawing to arrive before measuring it.
    await page.locator(".atlas-map").evaluate(async (map) => {
      await Promise.all(map.getAnimations().map((move) => move.finished));
    });
    const spot = await halo(place);

    await freezeArrival(page, '.wn [data-focus="macrophage"]');
    await page.locator('.map-node[data-inspect="macrophage"]').click();
    await expect(centre).toBeVisible();
    expectSamePlace(await halo(centre.locator(".wn-halo")), spot);
    // Its neighbours leave from their own places. Nothing claims to be the
    // previous topic, because the map has none.
    await expect(page.locator('[data-emphasis="Previous"]')).toHaveCount(0);
    expect(
      await page
        .locator(".wn-stage .wn-node")
        .evaluateAll((nodes) =>
          nodes.every((node) => node.getAnimations().length === 1),
        ),
    ).toBe(true);
    const exit = page.locator(".map-exit");
    await expect(exit).toHaveAttribute("aria-hidden", "true");
    await expect(exit.locator("[data-inspect]")).toHaveCount(0);
    await expect(exit.locator(".map-glyph").first()).toHaveCSS(
      "animation-play-state",
      "paused",
    );
    await expect(centre.locator(".wn-glyph")).toHaveCSS(
      "animation-play-state",
      "running",
    );
    await settle(page);
    await expect(exit).toHaveCount(0);
    const opened = await halo(centre.locator(".wn-halo"));
    expect(opened.width).toBeGreaterThan(spot.width * 1.8);

    await freezeArrival(page, ".map-flight");
    await page.goBack();
    await expect(page).toHaveURL("/?map=all");
    expectSamePlace(await halo(flight), opened);
    await flight.evaluate((circle) => {
      const move = circle.closest("[data-flight]")!.getAnimations()[0]!;
      move.currentTime =
        Number(move.effect!.getComputedTiming().duration) - 0.01;
    });
    expectSamePlace(await halo(flight), await halo(place));
    await settle(page);
    await expect(page.locator(".map-flight, .wn-exit")).toHaveCount(0);
    await expect(
      page.locator('.map-node[data-inspect="macrophage"]'),
    ).toHaveCSS("opacity", "1");
  });

test("a directory choice glides from its place on the map", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await withAccountRefresh(page, () => page.goto("/?map=all"));
  const place = page.locator('.map-node[data-inspect="eosinophil"] .map-halo');
  await expect(place).toBeVisible();
  await page.locator(".atlas-map").evaluate(async (map) => {
    await Promise.all(map.getAnimations().map((move) => move.finished));
  });
  const spot = await halo(place);
  await freezeArrival(page, '.wn [data-focus="eosinophil"]');
  await page
    .getByRole("complementary", { name: "Network directory" })
    .getByRole("button", { name: /^Eosinophil/ })
    .click();
  const centre = page.locator('.wn [data-focus="eosinophil"]');
  await expect(centre).toBeVisible();
  const start = await halo(centre.locator(".wn-halo"));
  expect(Math.abs(start.x - spot.x)).toBeLessThan(1.5);
  expect(Math.abs(start.y - spot.y)).toBeLessThan(1.5);
  // Pausing settles the journey and leaves nothing behind.
  await page.getByTitle("Pause diagram").click();
  await expect(page.locator(".map-exit")).toHaveCount(0);
  expect(await centre.evaluate((node) => node.getAnimations().length)).toBe(0);
  await page.getByTitle("Full network").click();
  await expect(page.locator(".atlas-map")).toBeVisible();
  await expect(page.locator(".map-flight, .wn-exit")).toHaveCount(0);
});

test("the map opens topics at once with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The map has no centre, so the lesson's own topic opens like any other.
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=4&map=all"),
  );
  await page.locator('.map-node[data-inspect="c3b"]').click();
  const centre = page.locator('.wn [data-focus="c3b"]');
  await expect(centre).toBeVisible();
  expect(await centre.evaluate((node) => node.getAnimations().length)).toBe(0);
  await expect(page.locator(".map-exit")).toHaveCount(0);
});

test("network phrases, names and marks keep clear of each other", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const size of [
    { width: 375, height: 812 },
    { width: 320, height: 568 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size);
    for (const route of [
      "/?journey=defences",
      "/?journey=complement",
      "/?journey=complement&step=4",
      "/?topic=bcell&map=focus",
    ]) {
      await withAccountRefresh(page, () => page.goto(route));
      await page.evaluate(() => document.fonts.ready);
      const { meets, smallest } = await page
        .locator(".wn")
        .evaluate((network) => {
          const shown = Array.from(
            network.querySelectorAll<SVGGraphicsElement>(
              ".wn-phrase, .wn-node text, .wn-node .wn-halo",
            ),
          ).filter((item) => item.getClientRects().length > 0);
          const boxes = shown.map((item) => ({
            owner: item.closest("[data-inspect], [data-edge]"),
            name:
              item.getAttribute("class") +
              " of " +
              item
                .closest("[data-inspect], [data-edge]")!
                .getAttribute("aria-label"),
            round: item.matches(".wn-halo"),
            rect: item.getBoundingClientRect(),
          }));
          // A halo is round. Compare the nearest point of the other box.
          const apart = (
            a: (typeof boxes)[number],
            b: (typeof boxes)[number],
          ) => {
            const x =
              Math.max(a.rect.left, b.rect.left) -
              Math.min(a.rect.right, b.rect.right);
            const y =
              Math.max(a.rect.top, b.rect.top) -
              Math.min(a.rect.bottom, b.rect.bottom);
            const ring = [a, b].find(({ round }) => round);
            if (!ring) return x > -2 || y > -4;
            const { rect } = ring === a ? b : a;
            const { left, top, width } = ring.rect;
            const cx = left + width / 2,
              cy = top + width / 2;
            return (
              Math.hypot(
                cx - Math.max(rect.left, Math.min(cx, rect.right)),
                cy - Math.max(rect.top, Math.min(cy, rect.bottom)),
              ) >
              width / 2 - 2
            );
          };
          return {
            meets: boxes.flatMap((a, i) =>
              boxes
                .slice(i + 1)
                .filter((b) => a.owner !== b.owner && !apart(a, b))
                .map((b) => a.name + " meets " + b.name),
            ),
            smallest: Math.min(
              ...Array.from(
                network.querySelectorAll<SVGTextElement>("text"),
              ).flatMap((text) =>
                text.getClientRects().length > 0
                  ? [
                      parseFloat(getComputedStyle(text).fontSize) *
                        text.getScreenCTM()!.a,
                    ]
                  : [],
              ),
            ),
          };
        });
      expect(meets, `${route} at ${size.width}`).toEqual([]);
      if (size.width === 375) expect(smallest).toBeGreaterThanOrEqual(11);
    }
  }
});

test("a list beside the diagram lights the matching topic", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const row = page
    .locator("aside .topics")
    .getByRole("button", { name: /^Alternative pathway/ });
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=2&view=mechanism"),
  );
  // The saved commentary setting inserts a panel above the rows. Wait
  // for it before positioning a stationary pointer over Alternative.
  await expect(
    page.getByRole("button", { name: "Cast commentary" }),
  ).toBeVisible();
  await row.hover();
  const lit = page.locator(".diagram [data-lit]");
  await expect(lit).toHaveCount(1);
  await expect(lit).toContainText("C3 hydrolysis");
  await page.locator(".switch").hover();
  await expect(lit).toHaveCount(0);
});

test("the full map and searchable directory lead to individual sources", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  await page.locator(".atlas-preview").click();
  const directory = page.getByRole("complementary", {
    name: "Network directory",
  });
  const rows = directory.locator(".index-items button");
  await expect(page.locator(".map-node")).toHaveCount(
    Object.keys(entries).length,
  );
  await expect(rows).toHaveCount(
    Object.values(entries).filter((entry) => entry.kind === "Cell").length,
  );
  await directory.getByRole("button", { name: /^Topics/ }).click();
  await expect(rows).toHaveCount(Object.keys(entries).length);
  await directory.getByRole("button", { name: /^Links/ }).click();
  await expect(rows).toHaveCount(edges.length);
  await directory.getByRole("searchbox").fill("c3b");
  await rows.filter({ hasText: "Phagocytosis" }).click();
  const evidence = page.getByRole("dialog", { name: "Connection evidence" });
  await expect(evidence.getByRole("link").first()).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  await evidence.getByRole("button", { name: /^C3b/ }).click();
  await expect(page.locator('[data-focus="c3b"]')).toBeVisible();
  await page.locator("[data-edge]").first().press("Enter");
  await expect(evidence).toBeVisible();
});

test("pickers focus the searched topic and restore the location on reload", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/?map=all"));
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Anatomy", exact: true }).click();
  await expect(dialog.locator(".scene-choice")).toHaveCount(sites.length);
  await dialog.getByRole("searchbox").fill("c3b");
  await dialog.getByRole("button", { name: /Show C3b/ }).click();
  await expect(page).toHaveURL(/site=/);
  await withAccountRefresh(page, () => page.reload());
  const mark = page.locator('[data-focus="c3b"]');
  await expect(mark).toBeVisible();
  await page.getByRole("button", { name: "Diagram sources" }).click();
  await expect(dialog.getByRole("link").first()).toHaveAttribute(
    "href",
    /^https:\/\//,
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Mechanism", exact: true }).click();
  await expect(page.locator('.mech [data-focus="c3b"]')).toBeVisible();
  await page.locator(".place").click();
  await expect(dialog.locator(".scene-choice")).toHaveCount(mechanisms.length);
  await dialog.getByRole("searchbox").fill("neutrophil");
  await dialog
    .getByRole("button", { name: /Show Neutrophil · Unvisited$/ })
    .first()
    .click();
  await expect(page.locator('.mech [data-focus="neutrophil"]')).toBeVisible();
});

test("journey focus follows the view and playback controls", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=4"),
  );
  const canvas = page.locator(".canvas");
  const example = page.locator("aside .ir-playback");
  await expect(example).toHaveAttribute("data-playing", "true");
  await canvas.getByRole("button", { name: "Pause diagram" }).click();
  await expect(example).toHaveAttribute("data-playing", "true");
  for (const name of ["Network", "Anatomy", "Mechanism"]) {
    await canvas.getByRole("button", { name, exact: true }).click();
    await expect(
      canvas.locator('.diagram[data-closeup=true] [data-focus="c3b"]'),
    ).toBeVisible();
    await expect(canvas).toHaveAttribute("data-paused", "true");
  }
  await canvas.getByRole("button", { name: "Replay diagram" }).click();
  await expect(canvas).toHaveAttribute("data-paused", "false");
});

test("switching away from linked recognition keeps a visible antigen", async ({
  page,
}) => {
  await withAccountRefresh(page, () => page.goto("/"));
  await page
    .locator("aside")
    .getByRole("button", { name: /Protein antigen/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Protein antigen" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Mechanism", exact: true }).click();
  await expect(page.locator('[data-focus="antigen"]')).toBeVisible();
  await withAccountRefresh(page, () => page.reload());
  await expect(page.locator('[data-focus="antigen"]')).toBeVisible();
});

test("a study quiz gives every topic the same place and waits during a look back", async ({
  page,
}) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=memory&step=5&view=mechanism"),
  );
  await expect(page.getByRole("radio")).toHaveCount(3);
  await expect(page.locator(".quiz-topic")).toHaveCount(4);
  await expect(page.locator(".atlas-map")).toHaveCount(0);
  await expect(page.locator("[data-focus]")).toHaveCount(0);
  await page.getByRole("radio").nth(1).check();
  await page.locator('.quiz-topic[data-inspect="memory-t"]').click();
  await expect(page.locator('.wn [data-focus="memory-t"]')).toBeVisible();
  await page.getByRole("button", { name: "Resume journey" }).click();
  await expect(page.getByRole("radio").nth(1)).toBeChecked();
  // The mechanism arrives with the right answer and never before it.
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status")).toContainText("Try again");
  await expect(page.locator(".mech")).toHaveCount(0);
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.locator('.mech [data-focus="memory-b"]')).toBeVisible();
  await expect(page.locator(".finish-count")).toContainText("1 of 28");
  // A closer look at the answer keeps it.
  await page.getByTitle("Expand canvas").click();
  await expect(page.locator('.mech [data-focus="memory-b"]')).toBeVisible();
  await page.getByTitle("Show journey").click();
  await expect(page.getByRole("status")).toContainText("Correct!");
  await page.getByRole("button", { name: "Next journey" }).click();
  await expect(page).toHaveURL(/&view=mechanism$/);
});

test("keyboard focus follows a newly selected actor", async ({ page }) => {
  await withAccountRefresh(page, () =>
    page.goto("/?journey=memory&view=mechanism"),
  );
  await page
    .locator(".mech")
    .getByRole("button", { name: /Memory CD8/ })
    .press("Enter");
  await expect(
    page.locator('[data-focus="memory-t"] [role=button]'),
  ).toBeFocused();
});

test("topic tour and sources stay reachable on small screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await withAccountRefresh(page, () => page.goto("/?journey=barriers&step=2"));
  await expect(page.getByRole("button", { name: "Topic tour" })).toBeInViewport(
    { ratio: 1 },
  );
  await page.setViewportSize({ width: 960, height: 720 });
  await withAccountRefresh(page, () => page.goto("/"));
  const sources = page.getByRole("button", { name: "Diagram sources" });
  await expect(sources).toBeVisible();
  await sources.click();
  await expect(
    page.getByRole("dialog", { name: "Diagram sources" }),
  ).toBeVisible();
});

test("playback follows the selected speed across Explore diagrams", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await withAccountRefresh(page, () =>
    page.goto("/?journey=complement&step=4"),
  );
  const canvas = page.locator(".canvas");
  const speed = canvas.getByRole("button", { name: /^Diagram speed/ });
  await speed.click();
  await expect(speed).toHaveText("1.5×");
  await canvas.getByRole("button", { name: "Mechanism", exact: true }).click();
  const dial = canvas.locator(".mech-target[data-focus] .mech-dial");
  await expect
    .poll(() => dial.evaluate((el) => el.getAnimations()[0]?.playbackRate))
    .toBe(1.5);
  await canvas.getByRole("button", { name: "Diagram sources" }).click();
  await expect(dial).toHaveCSS("animation-play-state", "paused");
  await page.keyboard.press("Escape");
  await expect(dial).toHaveCSS("animation-play-state", "running");
  await page.setViewportSize({ width: 320, height: 680 });
  await speed.click();
  await expect(speed).toHaveText("2×");
  await canvas.getByRole("button", { name: "Pause diagram" }).click();
  await expect(dial).toHaveCSS("animation-play-state", "paused");
});

test("class switching phrases bisect the visible straight arrows", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withAccountRefresh(page, () =>
    page.goto("/?topic=switching&map=focus"),
  );
  const arrows = page
    .locator(".wn-stage .wn-wide:visible")
    .filter({ has: page.locator(".wn-phrase") });
  await expect(arrows).toHaveCount(3);
  const offsets = await arrows.evaluateAll((groups) =>
    groups.map((group) => {
      const line = group.querySelector(".wn-line")!.getBoundingClientRect();
      const label = group.querySelector(".wn-phrase")!.getBoundingClientRect();
      return Math.hypot(
        (line.left + line.right - label.left - label.right) / 2,
        (line.top + line.bottom - label.top - label.bottom) / 2,
      );
    }),
  );
  expect(Math.max(...offsets)).toBeLessThan(1);
});

test("dense arrows retain every published phrase without stretching names", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const topic of ["dendritic", "bcell"]) {
    await withAccountRefresh(page, () =>
      page.goto("/?topic=" + topic + "&map=focus"),
    );
    const labels = page.locator(".wn-stage .wn-spoke-label:visible text");
    const direct = edges.filter(
      (edge) => edge.from === topic || edge.to === topic,
    );
    await expect(labels).toHaveText(direct.map((edge) => edge.label));
    await expect(
      page.locator(".wn [textLength], .wn [lengthAdjust]"),
    ).toHaveCount(0);
    if (topic === "dendritic") {
      const phrase = labels.filter({ hasText: "can supply" });
      await phrase.click();
      await expect(
        page.getByRole("dialog", { name: "Connection evidence" }),
      ).toHaveAccessibleDescription("Dendritic cell can supply Co-stimulation");
      await page.keyboard.press("Escape");
      await page.setViewportSize({ width: 375, height: 812 });
      await expect(labels).toHaveCount(direct.length);
      await page.setViewportSize({ width: 1280, height: 800 });
    }
  }
  await page.setViewportSize({ width: 375, height: 812 });
  const names = page.locator(".wn-rim-small:visible");
  await expect(names).toHaveCount(await page.locator(".wn-link").count());
  expect(
    await names.evaluateAll((items) =>
      items.every(
        (name) =>
          new Set(
            Array.from(
              name.querySelectorAll("tspan"),
              (line) => getComputedStyle(line).fontSize,
            ),
          ).size === 1,
      ),
    ),
  ).toBe(true);
  const labels = page.locator(".wn-spoke-label:visible");
  await expect(labels).toHaveCount(0);
  const zoom = page.getByTitle("Zoom in");
  await zoom.click();
  await zoom.click();
  await expect(labels).toHaveCount(await page.locator(".wn-link").count());
});

test("the whole network can be filtered without changing the topic", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withAccountRefresh(page, () => page.goto("/?topic=innate&map=focus"));
  const direct = edges.flatMap(({ from, to }, index) =>
    from === "innate" || to === "innate" ? [index] : [],
  );
  const filter = page.getByRole("combobox", { name: "Filter map connections" });
  const links = page.locator(".wn-stage .wn-link");
  const drawn = () =>
    links.evaluateAll((items) =>
      items.map((item) => Number(item.getAttribute("data-edge"))),
    );
  expect(await drawn()).toEqual(direct);
  for (const direction of ["Incoming", "Outgoing"]) {
    await filter.selectOption(direction);
    expect(await drawn()).toEqual(
      direct.filter(
        (i) => (edges[i]!.to === "innate") === (direction === "Incoming"),
      ),
    );
  }
  await filter.selectOption("Cell");
  expect(await drawn()).toEqual(
    direct.filter((i) => {
      const { from, to } = edges[i]!;
      return entries[from === "innate" ? to : from]!.kind === "Cell";
    }),
  );
  await filter.selectOption("");
  expect(await drawn()).toEqual(direct);
  await links.last().focus();
  await expect(links.last().locator(".wn-verb")).toBeVisible();
  await expect(page.locator(".wn-preview")).toBeHidden();
  await links.last().press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  const network = page.locator(".wn");
  const before = await positions(network);
  await page.locator('.wn-stage [data-inspect="eosinophil"]').press("Enter");
  // Wait for the new centre. Innate is also present before navigation.
  await expect(network.locator('[data-focus="eosinophil"]')).toBeVisible();
  await page.locator('.wn-stage [data-inspect="innate"]').press("Enter");
  await expect(
    page.locator('.wn-stage [data-emphasis="Previous"]'),
  ).toHaveAttribute("data-inspect", "eosinophil");
  await expect(links).toHaveCount(direct.length);
  expect(await positions(network)).toEqual(before);
  const previous = network.locator('.wn-stage [data-emphasis="Previous"]');
  await links.first().focus();
  await expect(previous).toHaveCSS("opacity", "0.35");
  await links.last().focus();
  await expect(previous).toHaveCSS("opacity", "1");
});

test("filtering to the lesson keeps its highlighting preference", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await withAccountRefresh(page, () => page.goto("/?journey=defences&step=1"));
  const lesson = page.getByRole("button", { name: "Lesson links" });
  const filter = page.getByRole("combobox", { name: "Filter map connections" });
  await filter.selectOption("Incoming");
  await expect(lesson).toBeDisabled();
  await filter.selectOption("Lesson");
  await expect(lesson).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".wn-link")).toHaveCount(1);
  await expect(page.locator(".wn [data-inspect=adaptive]")).toHaveAttribute(
    "data-emphasis",
    "Lesson",
  );
});

test("the complete neighbourhood is searchable on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withAccountRefresh(page, () => page.goto("/?topic=bcell&map=focus"));
  const direct = edges.filter(
    (edge) => edge.from === "bcell" || edge.to === "bcell",
  );
  await expect(page.locator(".wn-link")).toHaveCount(direct.length);
  const list = page.getByRole("button", {
    name: "List all " + direct.length + " connections",
  });
  await expect(list).toBeInViewport({ ratio: 1 });
  await list.press("Enter");
  const dialog = page.getByRole("dialog", { name: "B cell connections" });
  const rows = dialog.locator(".index-items button");
  await expect(rows).toHaveCount(direct.length);
  const icons = rows.locator(".topic-glyph");
  await expect(icons).toHaveCount(direct.length);
  expect(
    await icons.evaluateAll((items) =>
      items.map((item) => item.getAttribute("data-glyph")),
    ),
  ).toEqual(
    direct.map((edge) => (edge.from === "bcell" ? edge.to : edge.from)),
  );
  const input = dialog.getByRole("searchbox");
  await input.fill("not-a-topic");
  await expect(dialog.getByText("No matching connections.")).toBeVisible();
  await input.fill("SCID");
  await expect(rows).toHaveCount(1);
  await rows.first().press("Enter");
  await expect(page.locator('.wn [data-focus="scid"]')).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("the artwork loops after the entrance and respects pause and reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const [url, selector] of [
    ["/?map=all", ".map-node[data-hub] .map-glyph"],
    ["/?topic=monocyte&map=focus", ".wn-glyph"],
    ["/?view=anatomy&topic=mucus&site=airway", ".site-cilium, .site-breathe"],
    ["/?view=mechanism&topic=monocyte", ".mech-actor"],
    ["/?view=mechanism&topic=classical", ".mech-actor"],
  ] as const) {
    await withAccountRefresh(page, () => page.goto(url));
    const artwork = page.locator(selector);
    await expect(artwork.first()).toBeVisible();
    if (url === "/?map=all") {
      const still = await page
        .locator(".map-node:not([data-hub]) .map-glyph")
        .evaluateAll((items) =>
          items.every((item) => item.getAnimations().length === 0),
        );
      expect(still).toBe(true);
    }
    if (url.includes("site=airway")) {
      const delays = await page
        .locator(".site-cilium")
        .evaluateAll((tufts) =>
          tufts.map((tuft) => getComputedStyle(tuft).animationDelay),
        );
      expect(new Set(delays).size).toBeGreaterThan(1);
    }
    const moving = await artwork.evaluateAll((items) =>
      items.map((item) =>
        item
          .getAnimations({ subtree: true })
          .some(
            (animation) =>
              animation.effect?.getComputedTiming().endTime === Infinity &&
              animation.playState === "running",
          ),
      ),
    );
    expect(moving.every(Boolean), url).toBe(true);
    await page.getByRole("button", { name: "Pause diagram" }).press("Enter");
    await expect
      .poll(() =>
        artwork.evaluateAll((items) =>
          items
            .flatMap((item) => item.getAnimations({ subtree: true }))
            .every((animation) => animation.playState !== "running"),
        ),
      )
      .toBe(true);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".diagram")).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator(".diagram")
        .evaluate((root) => root.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
});
