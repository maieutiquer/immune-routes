import type { Page } from "@playwright/test";

// Every diagram measures itself as it appears. Failing there breaks each new
// drawing inside React without a test switch in the app.
export async function breakDrawings(page: Page) {
  const original = await page.evaluateHandle(() => {
    const Original = window.ResizeObserver;
    window.ResizeObserver = class extends Original {
      constructor(callback: ResizeObserverCallback) {
        super(callback);
        throw new Error("Injected drawing failure");
      }
    };
    return Original;
  });
  return () =>
    original.evaluate((Original) => {
      window.ResizeObserver = Original;
    });
}
