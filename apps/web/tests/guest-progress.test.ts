import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import {
  deviceProgress,
  key,
  UnreadableProgress,
} from "../app/guest-progress.ts";
import { startProgress } from "../app/progress.ts";

const damaged = '{"generation":"guest","seen":';
const future = JSON.stringify({ version: 2, history: [] });

function storage(t: TestContext, initial: string | null) {
  const store = {
    value: initial,
    blocked: false,
    getItem(name: string) {
      assert.equal(name, key);
      if (store.blocked) throw new DOMException("Blocked", "SecurityError");
      return store.value;
    },
    setItem(_name: string, value: string) {
      store.value = value;
    },
    removeItem() {
      store.value = null;
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: store,
    configurable: true,
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return store;
}

const unreadable = (raw: string) => (error: unknown) =>
  error instanceof UnreadableProgress && error.raw === raw;

for (const [name, raw] of [
  ["damaged JSON", damaged],
  ["an empty value", ""],
  ["a future shape", future],
  [
    "a blank generation",
    JSON.stringify({ ...startProgress(), generation: "" }),
  ],
] as const) {
  await test(`${name} survives every operation until the reader erases it`, (t) => {
    const store = storage(t, raw);
    for (const operation of [
      undefined,
      { action: "enable" },
      { action: "clear", generation: "guest" },
      { change: { topic: "bcell" }, generation: "guest" },
    ] as const) {
      assert.throws(() => deviceProgress(operation), unreadable(raw));
      assert.equal(store.value, raw);
    }
    assert.equal(deviceProgress({ action: "erase", raw }), null);
    assert.equal(store.value, null);
    const next = deviceProgress({ action: "enable" });
    assert.deepEqual(deviceProgress(), next);
  });
}

await test("erasing leaves anything another tab saved in the meantime", (t) => {
  const store = storage(t, damaged);
  const operation = { action: "erase", raw: damaged } as const;
  const saved = startProgress();
  store.value = JSON.stringify(saved);
  assert.deepEqual(deviceProgress(operation), saved);
  assert.deepEqual(JSON.parse(store.value), saved);
  store.value = future;
  assert.throws(() => deviceProgress(operation), unreadable(future));
  assert.equal(store.value, future);
  store.value = null;
  assert.equal(deviceProgress(operation), null);
});

await test("blocked storage is not mistaken for unreadable progress", (t) => {
  const store = storage(t, damaged);
  store.blocked = true;
  for (const operation of [
    undefined,
    { action: "enable" },
    { action: "erase", raw: damaged },
  ] as const)
    assert.throws(
      () => deviceProgress(operation),
      (error) => error instanceof DOMException,
    );
  assert.equal(store.value, damaged);
});

await test("a stale tab cannot replace, change or clear another tab's progress", (t) => {
  const store = storage(t, null);
  const saved = deviceProgress({ action: "enable" });
  const raw = store.value;
  for (const operation of [
    { action: "enable" },
    { action: "clear", generation: "stale" },
    { change: { topic: "bcell" }, generation: "stale" },
  ] as const) {
    assert.deepEqual(deviceProgress(operation), saved);
    assert.equal(store.value, raw);
  }
});
