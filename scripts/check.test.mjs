import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import test from "node:test";

/** @param {string[][]} steps */
const runner = (steps) => [
  "--input-type=module",
  "--eval",
  `import { check } from "./scripts/check.mjs";
  process.exitCode = await check(${JSON.stringify(steps)});`,
];

await test("every step runs in order and any failure fails the check", () => {
  const { status, stdout } = spawnSync(
    process.execPath,
    runner([
      ["sh", "-c", "echo ran first; exit 3"],
      ["echo", "ran second"],
      ["sh", "-c", "kill -KILL $$"],
      ["ir-no-such-command"],
    ]),
    { encoding: "utf8" },
  );
  assert.equal(status, 1);
  assert.match(stdout, /\nran first\n[^]*\nran second\n/);
  assert.match(
    stdout,
    /FAILED {2}sh .* \(exit 3\)\npassed {2}echo ran second\nFAILED {2}sh .* \(SIGKILL\)\nFAILED {2}ir-no-such-command \(.*ENOENT\)\n\n3 of 4 failed/,
  );
});

await test("the check passes when every step passes", () => {
  const { status } = spawnSync(process.execPath, runner([["true"]]));
  assert.equal(status, 0);
});

/**
 * Signal a runner once its first of two steps prints "ready".
 * @param {string} code
 * @param {(pid: number) => void} interrupt
 */
async function interrupted(code, interrupt) {
  const child = spawn(
    process.execPath,
    runner([
      [process.execPath, "--eval", code],
      ["echo", "ran next"],
    ]),
    // A new process group stands in for the terminal's foreground job.
    { detached: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    output += chunk;
    if (/^ready$/m.test(chunk) && child.pid) interrupt(child.pid);
  });
  const [status] = await once(child, "close");
  return { status, output };
}

// Exit eventually, so a lost signal fails the test instead of hanging it.
const wait = "setTimeout(() => {}, 10_000); console.log('ready');";
/** @param {string} signal */
const cleanup = (signal) =>
  `process.once("${signal}", () => { console.log("cleaned up"); process.exit(); }); ${wait}`;

await test("Ctrl-C lets the running step clean up and starts no other", async () => {
  const { status, output } = await interrupted(cleanup("SIGINT"), (pid) => {
    process.kill(-pid, "SIGINT");
  });
  assert.equal(status, 130);
  assert.match(output, /^cleaned up$/m);
  assert.doesNotMatch(output, /^ran next$/m);
});

await test("Ctrl-C stops the check when the step dies at once", async () => {
  const { status, output } = await interrupted(wait, (pid) => {
    process.kill(-pid, "SIGINT");
  });
  assert.equal(status, 130);
  assert.doesNotMatch(output, /^ran next$/m);
});

await test("SIGTERM reaches the running step and starts no other", async () => {
  const { status, output } = await interrupted(cleanup("SIGTERM"), (pid) => {
    process.kill(pid, "SIGTERM");
  });
  assert.equal(status, 143);
  assert.match(output, /^cleaned up$/m);
  assert.doesNotMatch(output, /^ran next$/m);
});
