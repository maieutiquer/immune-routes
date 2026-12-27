import { spawn } from "node:child_process";
import { once } from "node:events";
import { constants } from "node:os";
import { setTimeout } from "node:timers/promises";

/** @typedef {[command: string, ...args: string[]]} Step */

/** @type {Step[]} */
const steps = [
  ["pnpm", "run", "format:check"],
  ["pnpm", "run", "check:spelling"],
  ["pnpm", "run", "docs:check"],
  ["pnpm", "run", "db:check"],
  ["pnpm", "run", "check:scripts"],
  ["pnpm", "run", "test:scripts"],
  // Turbo cancels its other tasks after a failure unless told to continue.
  ["turbo", "run", "lint", "check-types", "test", "build", "--continue=always"],
];

/**
 * Run every step in order, even after a failure, and return the exit code.
 * @param {Step[]} steps
 */
export async function check(steps) {
  /** @type {"SIGINT" | "SIGTERM" | undefined} */
  let stopped;
  let terminate = () => {};
  // Ctrl-C reaches the whole process group. Let the running step clean up,
  // then stop. A SIGTERM usually reaches this process alone, so pass it on.
  process.on("SIGINT", () => {
    stopped = "SIGINT";
  });
  process.on("SIGTERM", () => {
    stopped = "SIGTERM";
    terminate();
  });

  const summary = [];
  let failed = 0;
  for (const [i, [command, ...args]] of steps.entries()) {
    const name = [command, ...args].join(" ");
    console.log(`\n[${i + 1}/${steps.length}] ${name}`);
    const child = spawn(command, args, { stdio: "inherit" });
    terminate = () => child.kill("SIGTERM");
    let failure = "";
    try {
      const [code, signal] = await once(child, "exit");
      if (code !== 0) failure = signal ?? `exit ${code}`;
      if (signal === "SIGINT") stopped = signal;
    } catch (error) {
      failure = String(error);
    }
    // A step can exit on Ctrl-C before Node reports the signal here.
    await setTimeout(50);
    if (stopped) {
      console.error(`\nStopped by ${stopped} during ${name}`);
      return 128 + constants.signals[stopped];
    }
    if (failure) failed++;
    summary.push(failure ? `FAILED  ${name} (${failure})` : `passed  ${name}`);
  }
  console.log(`\n${summary.join("\n")}`);
  console.log(
    failed ? `\n${failed} of ${steps.length} failed` : "\nAll passed",
  );
  return failed ? 1 : 0;
}

if (import.meta.main) process.exitCode = await check(steps);
