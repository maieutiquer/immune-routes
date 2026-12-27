import assert from "node:assert/strict";
import test from "node:test";

import { verifyNoDbContainerLifecycle } from "./test-container.mjs";

await test("verifyNoDbContainerLifecycle catches auth_service_error emitted during shutdown and removes the container", async () => {
  /** @type {string[]} */
  const events = [];
  let stderr = "";
  let exitCode = "0";

  await assert.rejects(
    verifyNoDbContainerLifecycle(
      "test-container",
      async () => {
        events.push("body");
      },
      {
        start: () => events.push("start"),
        stop: () => {
          events.push("stop");
          // Simulate apps/web/server.mjs shutdown failing inside closeServices().
          stderr = JSON.stringify({ event: "auth_service_error" }) + "\n";
          exitCode = "1";
        },
        readLogs: () => {
          events.push("logs");
          return { status: 0, stdout: "", stderr };
        },
        inspectExitCode: () => {
          events.push("inspect");
          return { status: 0, stdout: exitCode + "\n", stderr: "" };
        },
        remove: () => {
          events.push("remove");
          return { status: 0, stderr: "" };
        },
      },
    ),
    /Unexpected database call during --no-db run/,
  );

  assert.deepEqual(events, ["start", "body", "stop", "logs", "remove"]);
});

await test("verifyNoDbContainerLifecycle passes on clean shutdown in strict post-stop order", async () => {
  /** @type {string[]} */
  const events = [];
  await verifyNoDbContainerLifecycle(
    "test-container",
    async () => {
      events.push("body");
    },
    {
      start: () => events.push("start"),
      stop: () => events.push("stop"),
      readLogs: () => {
        events.push("logs");
        return { status: 0, stdout: "Listening\n", stderr: "" };
      },
      inspectExitCode: () => {
        events.push("inspect");
        return { status: 0, stdout: "0\n", stderr: "" };
      },
      remove: () => {
        events.push("remove");
        return { status: 0, stderr: "" };
      },
    },
  );
  assert.deepEqual(events, [
    "start",
    "body",
    "stop",
    "logs",
    "inspect",
    "remove",
  ]);
});

await test("verifyNoDbContainerLifecycle removes partially created container on startup failure without masking the error", async () => {
  for (const removeResult of [
    { status: 0, stderr: "" },
    { status: 1, stderr: "Error response from daemon: No such container: x\n" },
  ]) {
    /** @type {string[]} */
    const events = [];
    await assert.rejects(
      verifyNoDbContainerLifecycle(
        "test-container",
        async () => {
          events.push("body");
        },
        {
          start: () => {
            events.push("start");
            throw new Error("docker run failed with exit code 127");
          },
          stop: () => events.push("stop"),
          readLogs: () => {
            events.push("logs");
            return { status: 0, stdout: "", stderr: "" };
          },
          inspectExitCode: () => {
            events.push("inspect");
            return { status: 0, stdout: "0\n", stderr: "" };
          },
          remove: () => {
            events.push("remove");
            return removeResult;
          },
        },
      ),
      /docker run failed with exit code 127/,
    );
    assert.deepEqual(events, ["start", "remove"]);
  }
});

await test("verifyNoDbContainerLifecycle fails on non-zero or empty shutdown exit code", async () => {
  for (const status of ["137", ""]) {
    let removed = false;
    await assert.rejects(
      verifyNoDbContainerLifecycle("test-container", async () => {}, {
        start: () => {},
        stop: () => {},
        readLogs: () => ({ status: 0, stdout: "", stderr: "" }),
        inspectExitCode: () => ({ status: 0, stdout: status, stderr: "" }),
        remove: () => {
          removed = true;
          return { status: 0, stderr: "" };
        },
      }),
      /exited with status/,
    );
    assert.equal(removed, true);
  }
});

await test("verifyNoDbContainerLifecycle preserves body failure and still stops and removes container", async () => {
  /** @type {string[]} */
  const events = [];
  await assert.rejects(
    verifyNoDbContainerLifecycle(
      "test-container",
      async () => {
        events.push("body");
        throw new Error("Playwright assertion failed");
      },
      {
        start: () => events.push("start"),
        stop: () => events.push("stop"),
        readLogs: () => {
          events.push("logs");
          return { status: 0, stdout: "", stderr: "" };
        },
        inspectExitCode: () => {
          events.push("inspect");
          return { status: 0, stdout: "0\n", stderr: "" };
        },
        remove: () => {
          events.push("remove");
          return { status: 0, stderr: "" };
        },
      },
    ),
    /Playwright assertion failed/,
  );
  assert.deepEqual(events, ["start", "body", "stop", "remove"]);
});

await test("verifyNoDbContainerLifecycle fails if container removal fails", async () => {
  await assert.rejects(
    verifyNoDbContainerLifecycle("test-container", async () => {}, {
      start: () => {},
      stop: () => {},
      readLogs: () => ({ status: 0, stdout: "", stderr: "" }),
      inspectExitCode: () => ({ status: 0, stdout: "0\n", stderr: "" }),
      remove: () => ({ status: 1, stderr: "cannot remove container" }),
    }),
    /cannot remove container/,
  );
});
