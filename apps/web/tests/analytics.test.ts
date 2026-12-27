import assert from "node:assert/strict";
import test from "node:test";

import {
  consentKey,
  createVisit,
  currentVisit,
  saveConsent,
} from "../app/analytics.ts";

await test("each dispatch rechecks consent, browser privacy signals and storage access", (t) => {
  const prefs = { doNotTrack: "0", globalPrivacyControl: false };
  let saved: string | null = null;
  let blocked = false;
  const store = {
    setItem: (_key: string, value: string) => {
      saved = value;
    },
    removeItem: (key: string) => {
      if (blocked) throw new Error("blocked");
      assert.equal(key, consentKey);
      saved = null;
    },
    getItem: () => {
      if (blocked) throw new Error("blocked");
      return saved;
    },
  };
  for (const [name, value] of Object.entries({
    navigator: prefs,
    localStorage: store,
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const send = t.mock.method(globalThis, "fetch", () => {
    throw new Error("blocked");
  });
  const capture = createVisit({
    token: "phc_" + "b".repeat(40),
    environment: "staging",
  });
  capture("atlas_opened");
  saved = "true";
  prefs.doNotTrack = "1";
  capture("atlas_opened");
  assert.equal(saved, null);
  prefs.doNotTrack = "0";
  capture("atlas_opened");
  saved = "true";
  prefs.globalPrivacyControl = true;
  capture("atlas_opened");
  assert.equal(saved, null);
  prefs.globalPrivacyControl = false;
  saved = "true";
  blocked = true;
  capture("atlas_opened");
  assert.equal(send.mock.callCount(), 0);
  blocked = false;
  capture("atlas_opened");
  capture("atlas_opened");
  saved = null;
  capture("evidence_opened");
  assert.equal(send.mock.callCount(), 1);
  const init = send.mock.calls[0]?.arguments[1];
  assert.equal(init?.credentials, "omit");
  assert.equal(init?.referrerPolicy, "no-referrer");
  assert.equal(init?.redirect, "error");

  // Every caller shares a visit until the reader withdraws consent.
  const config = {
    token: "phc_" + "b".repeat(40),
    environment: "staging",
  } as const;
  assert.equal(currentVisit(config), null);
  saved = "true";
  assert.equal(currentVisit(null), null);
  const visit = currentVisit(config);
  visit?.("browser_error");
  currentVisit(config)?.("browser_error");
  blocked = true;
  assert.equal(currentVisit(config), null);
  blocked = false;
  assert.equal(currentVisit(config), visit);
  assert.equal(send.mock.callCount(), 2);
  saved = null;
  assert.equal(currentVisit(config), null);
  saved = "true";
  assert.notEqual(currentVisit(config), visit);

  // Turning sharing off holds even when the saved choice cannot be removed.
  blocked = true;
  assert.throws(() => saveConsent(false));
  blocked = false;
  assert.equal(saved, "true");
  assert.equal(currentVisit(config), null);
  saveConsent(true);
  assert.notEqual(currentVisit(config), null);
});
