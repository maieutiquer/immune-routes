import { expect, type Page } from "@playwright/test";

// Loading the atlas and closing the account dialog both trigger a refresh
// from a React effect. Register before acting so fast responses aren't missed.
export async function withAccountRefresh<T>(
  page: Page,
  action: () => Promise<T>,
): Promise<T> {
  const [account, result] = await Promise.all([
    page.waitForResponse("**/api/account"),
    action(),
  ]);
  expect(account.status()).toBe(200);
  return result;
}
