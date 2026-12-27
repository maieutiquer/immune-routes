import { expect, test } from "@playwright/test";

import { consentKey } from "../app/analytics";
import { withAccountRefresh } from "./account-refresh";
import { breakDrawings } from "./break-drawings";

test.use({ trace: "off", serviceWorkers: "block" });
test.skip(
  !process.env.CONTAINER_PORT,
  "Uses a synthetic public token in the local container",
);

test("usage is opt-in, bounded and independent of quiz results and delivery", async ({
  page,
}) => {
  const events: { event: string; distinct_id: string }[] = [];
  const names = () => events.map(({ event }) => event);
  // Block every PostHog request at the browser, including the synthetic token.
  await page.context().route("https://us.i.posthog.com/**", async (route) => {
    const request = route.request();
    expect(request.url()).toBe("https://us.i.posthog.com/i/v0/e/");
    expect(request.method()).toBe("POST");
    expect(await request.headerValue("referer")).toBeNull();
    expect(await request.headerValue("cookie")).toBeNull();
    const payload = request.postDataJSON();
    expect(payload).toEqual({
      api_key: "phc_" + "a".repeat(40),
      distinct_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      event: expect.any(String),
      properties: {
        environment: "local",
        $geoip_disable: true,
        $process_person_profile: false,
      },
    });
    events.push(payload);
    await route.abort("failed");
  });
  const help = page.getByRole("button", { name: "Help and about" });
  const share = page.getByRole("switch", { name: "Share usage data" });
  await withAccountRefresh(page, () => page.goto("/?private=synthetic"));
  await page.getByRole("button", { name: "Next step" }).click();
  await help.click();
  await expect(share).not.toBeChecked();
  expect(events).toHaveLength(0);
  await share.click();
  await expect(share).toBeChecked();
  await expect.poll(names).toEqual(["atlas_opened"]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next step" }).click();
  await expect.poll(names).toContain("journey_started");
  await page.getByRole("button", { name: "View evidence" }).click();
  // The event can arrive before route navigation mounts the dialog.
  const evidence = page.getByRole("dialog", { name: "Evidence" });
  await expect(evidence).toBeVisible();
  await expect.poll(names).toContain("evidence_opened");
  await evidence.getByRole("button", { name: "Close" }).click();
  await expect(evidence).toBeHidden();
  await page.getByRole("button", { name: /Step 5:/ }).click();
  await expect.poll(names).toContain("quiz_viewed");
  await page.getByRole("radio").first().check();
  await page.route(
    (url) => url.pathname === "/_.data",
    (route) => route.abort(),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status")).toContainText(
    "couldn’t check your answer",
  );
  expect(names()).not.toContain("quiz_submitted");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("status")).toContainText("Try again");
  await expect.poll(names).toContain("quiz_submitted");
  await page.getByRole("radio").nth(1).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByRole("status")).toContainText("Correct!");
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++)
      window.dispatchEvent(
        new ErrorEvent("error", {
          message: "private",
          error: new Error("private"),
        }),
      );
  });
  await expect
    .poll(names)
    .toEqual([
      "atlas_opened",
      "journey_started",
      "evidence_opened",
      "quiz_viewed",
      "quiz_submitted",
      "browser_error",
    ]);
  expect(new Set(events.map((e) => e.distinct_id)).size).toBe(1);

  await withAccountRefresh(page, () => page.goto("/"));
  await expect.poll(() => events.length).toBe(7);
  expect(events[6]?.event).toBe("atlas_opened");
  expect(events[6]?.distinct_id).not.toBe(events[0]?.distinct_id);
  await help.click();
  await share.click();
  await expect(share).not.toBeChecked();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next step" }).click();
  await withAccountRefresh(page, () => page.reload());
  await help.click();
  await expect(share).not.toBeChecked();
  expect(events).toHaveLength(7);
});

test("cookie settings share the Help preference without tracking notice views", async ({
  page,
}) => {
  const events: string[] = [];
  await page.context().route("https://us.i.posthog.com/**", async (route) => {
    events.push(route.request().postDataJSON().event);
    await route.abort();
  });
  const share = page.getByRole("switch", { name: "Share usage data" });
  await page.goto("/privacy#storage");
  await expect(share).not.toBeChecked();
  await share.click();
  await expect(share).toBeChecked();
  await page.reload();
  await expect(share).toBeChecked();
  expect(events).toEqual([]);
  const atlas = await page.context().newPage();
  await withAccountRefresh(atlas, () => atlas.goto("/"));
  await atlas.getByRole("button", { name: "Help and about" }).click();
  const helpShare = atlas.getByRole("switch", { name: "Share usage data" });
  await expect(helpShare).toBeChecked();
  await expect.poll(() => events).toEqual(["atlas_opened"]);
  await share.click();
  await expect(helpShare).not.toBeChecked();
  await atlas.keyboard.press("Escape");
  await atlas.getByRole("button", { name: "Next step" }).click();
  await atlas.close();
  expect(events).toEqual(["atlas_opened"]);
});

test("a failed drawing and the error page share one event, only with consent", async ({
  page,
}) => {
  const events: { event: string; distinct_id: string }[] = [];
  const names = () => events.map(({ event }) => event);
  const errors = () => names().filter((name) => name === "browser_error");
  await page.context().route("https://us.i.posthog.com/**", async (route) => {
    events.push(route.request().postDataJSON());
    await route.abort();
  });
  const next = page.getByRole("button", { name: "Next step" });
  const alert = page
    .getByRole("region", { name: "Interactive atlas" })
    .getByRole("alert");
  // The page itself scrolls the lesson up on a new step, outside any drawing.
  const openErrorPage = async () => {
    await page.evaluate(() => {
      Element.prototype.scrollTo = () => {
        throw new Error("private");
      };
    });
    await next.click();
    await expect(
      page.getByRole("heading", { name: "Couldn’t load the atlas" }),
    ).toBeVisible();
  };
  await withAccountRefresh(page, () => page.goto("/"));
  await breakDrawings(page);
  await next.click();
  await expect(alert).toBeVisible();
  await page.getByRole("button", { name: "Help and about" }).click();
  await page.getByRole("switch", { name: "Share usage data" }).click();
  // Opting in does not report what happened before.
  await expect.poll(names).toEqual(["atlas_opened"]);
  await page.keyboard.press("Escape");
  await next.click();
  await expect(alert).toBeVisible();
  await expect
    .poll(names)
    .toEqual(["atlas_opened", "journey_started", "browser_error"]);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toContainText("still won’t open");
  await openErrorPage();

  // The next visit starts with its own opening event, so anything the first
  // one still had to send has arrived by then.
  await withAccountRefresh(page, () => page.goto("/"));
  await expect.poll(() => names().at(-1)).toBe("atlas_opened");
  expect(errors()).toHaveLength(1);
  await openErrorPage();
  await expect.poll(errors).toHaveLength(2);
  expect(new Set(events.map((event) => event.distinct_id)).size).toBe(2);

  await page.evaluate((key) => localStorage.removeItem(key), consentKey);
  const sent = events.length;
  await withAccountRefresh(page, () => page.goto("/"));
  await openErrorPage();
  await withAccountRefresh(page, () => page.goto("/"));
  expect(events).toHaveLength(sent);
  expect(JSON.stringify(events)).not.toContain("private");
});

test("a drawing that fails on the first view is counted", async ({ page }) => {
  const events: string[] = [];
  await page.context().route("https://us.i.posthog.com/**", async (route) => {
    events.push(route.request().postDataJSON().event);
    await route.abort();
  });
  await page.addInitScript((key) => {
    localStorage.setItem(key, "true");
    Object.defineProperty(window, "ResizeObserver", {
      value: class {
        constructor() {
          throw new Error("private");
        }
      },
    });
  }, consentKey);
  await withAccountRefresh(page, () => page.goto("/"));
  await expect(page.locator("#reading")).toBeVisible();
  await expect
    .poll(() => new Set(events))
    .toEqual(new Set(["atlas_opened", "browser_error"]));
});
