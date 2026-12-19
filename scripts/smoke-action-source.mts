/** Run source or packed Action delivery against offline consumer fixtures. */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { probeSource } from "./smoke-action-dist.mts";
import {
  ANIMATED,
  expectedOutputPaths,
  PAIRED_STILL,
  SMOKE_CONFIG_PATH,
  SMOKE_TOKEN,
  verifyActionOutputs,
  verifySmokeFiles,
  WITH_SKIP,
} from "./smoke-action-fixtures.mts";
import { smokeDashboardDelivery } from "./smoke-dashboard-delivery.mts";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const tsx = resolve(root, "packages/cli/node_modules/tsx/dist/loader.mjs");
const action = resolve(root, "packages/action/src/main.ts");
const cli = resolve(root, "packages/cli/src/bin.ts");
const cliTsconfig = resolve(root, "packages/cli/tsconfig.runtime.json");

async function offlineNode(
  cwd: string,
  preload: string,
  argv: string[],
  extraEnv: Record<string, string>,
) {
  const report = join(cwd, "probe.json");
  const result = await exec(
    process.execPath,
    ["--require", preload, "--import", tsx, ...argv],
    {
      cwd,
      env: {
        HOME: cwd,
        TMPDIR: cwd,
        PATH: process.env.PATH,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_TERMINAL_PROMPT: "0",
        GIT_ALLOW_PROTOCOL: "file",
        TSX_TSCONFIG_PATH: cliTsconfig,
        PROFILE_BITS_SMOKE_ALLOW_TSX_IPC: "true",
        PROFILE_BITS_SMOKE_REPORT: report,
        ...extraEnv,
      },
      timeout: 60_000,
      maxBuffer: 256_000,
    },
  );
  const { attempts, githubProbes } = JSON.parse(
    await readFile(report, "utf8"),
  ) as {
    attempts: string[];
    githubProbes: number;
  };
  if (attempts.length > 0) {
    throw new Error(`unexpected network access: ${attempts.join(", ")}`);
  }
  const expectedProbes =
    extraEnv.PROFILE_BITS_SMOKE_GITHUB_PROBE === "true" ? 1 : 0;
  if (githubProbes !== expectedProbes) {
    throw new Error(
      `expected ${expectedProbes} synthetic provider probes, got ${githubProbes}`,
    );
  }
  return result;
}

async function smokeAction(temp: string, preload: string): Promise<string> {
  const cwd = join(temp, "action");
  const output = join(cwd, "github-output");
  await mkdir(cwd);
  await writeFile(join(cwd, SMOKE_CONFIG_PATH), WITH_SKIP.config);
  await writeFile(output, "");
  await offlineNode(temp, preload, [action], {
    GITHUB_ACTIONS: "true",
    GITHUB_WORKSPACE: cwd,
    GITHUB_OUTPUT: output,
    INPUT_CONFIG: SMOKE_CONFIG_PATH,
    INPUT_GITHUB_TOKEN: SMOKE_TOKEN,
    PROFILE_BITS_SMOKE_GITHUB_PROBE: "true",
    INPUT_OUTPUT_ACTION: "none",
    INPUT_ALLOW_SKIPPED: "true",
    INPUT_USER: "demo-user",
  });
  await verifyActionOutputs(output, WITH_SKIP);
  await verifySmokeFiles(cwd, WITH_SKIP);
  return "ok: source Action rendered a paired PNG while reporting a skipped contribution field";
}

async function smokeCli(temp: string, preload: string): Promise<string> {
  const cwd = join(temp, "cli");
  await mkdir(cwd);
  await writeFile(join(cwd, SMOKE_CONFIG_PATH), ANIMATED.config);
  const { stdout } = await offlineNode(
    cwd,
    preload,
    [
      cli,
      "render",
      "--config",
      SMOKE_CONFIG_PATH,
      "--user",
      "demo-user",
      "--json",
    ],
    {
      GITHUB_TOKEN: SMOKE_TOKEN,
    },
  );
  const rendered = JSON.parse(stdout) as {
    files: string[];
    did_commit: boolean;
  };
  if (
    rendered.did_commit ||
    rendered.files.join(",") !== expectedOutputPaths(ANIMATED).join(",")
  ) {
    throw new Error(
      "CLI did not report the expected animation files and default delivery mode",
    );
  }
  await verifySmokeFiles(cwd, ANIMATED);
  return "ok: source CLI emitted a multi-frame GIF with its default disk-only mode";
}

async function smokeCommit(temp: string, preload: string): Promise<string> {
  const cwd = join(temp, "consumer");
  const origin = join(temp, "origin.git");
  await mkdir(cwd);
  const git = async (...args: string[]) =>
    (
      await exec("git", args, {
        cwd,
        env: {
          HOME: cwd,
          PATH: process.env.PATH,
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_CONFIG_NOSYSTEM: "1",
        },
        timeout: 15_000,
      })
    ).stdout.trim();
  await git("init", "--bare", origin);
  await git("init", "-b", "main");
  await git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "--allow-empty",
    "-m",
    "seed",
  );
  await git("remote", "add", "origin", origin);
  await git("push", "origin", "HEAD:refs/heads/main");
  await writeFile(join(cwd, SMOKE_CONFIG_PATH), PAIRED_STILL.config);
  const argv = [
    cli,
    "render",
    "--config",
    SMOKE_CONFIG_PATH,
    "--user",
    "demo-user",
    "--output-action",
    "commit",
    "--output-condition",
    "data-changed",
    "--json",
  ];
  const render = async () => {
    const { stdout } = await offlineNode(cwd, preload, argv, {
      GITHUB_TOKEN: SMOKE_TOKEN,
    });
    return JSON.parse(stdout) as { files: string[]; did_commit: boolean };
  };
  const first = await render();
  const published = await git("ls-remote", "origin", "refs/heads/main");
  if (
    !first.did_commit ||
    first.files.join(",") !== expectedOutputPaths(PAIRED_STILL).join(",")
  ) {
    throw new Error(
      "CLI did not publish the complete paired fixture to the local bare repository",
    );
  }
  await verifySmokeFiles(cwd, PAIRED_STILL);
  if (
    (await render()).did_commit ||
    published !== (await git("ls-remote", "origin", "refs/heads/main"))
  ) {
    throw new Error(
      "an identical second CLI run changed the local bare remote",
    );
  }
  return "ok: source CLI published a paired set to a local bare repository and an identical rerun was a no-op";
}

const suppliedArgs = process.argv.slice(2);
const [mode, entry] = suppliedArgs;
if (
  suppliedArgs.length !== 0 &&
  (suppliedArgs.length !== 2 || mode !== "--packed-entry" || !entry)
) {
  throw new Error(
    "usage: smoke-action-source.mts [--packed-entry <dist/index.js>]",
  );
}
const packedEntry = entry ? await realpath(resolve(entry)) : undefined;
// Leave room for the tsx IPC socket under macOS's length-limited temp path.
const temp = await mkdtemp(join(await realpath(tmpdir()), "profile-bits-"));
try {
  if (packedEntry) {
    const digest = createHash("sha256")
      .update(await readFile(packedEntry))
      .digest("hex");
    const result = await smokeDashboardDelivery(temp, packedEntry);
    process.stdout.write(`packed entry sha256 ${digest}\n${result}\n`);
  } else {
    const preload = join(temp, "probe.cjs");
    await writeFile(preload, probeSource);
    const results = await Promise.allSettled([
      smokeAction(temp, preload),
      smokeCli(temp, preload),
      smokeCommit(temp, preload),
      smokeDashboardDelivery(temp),
    ]);
    for (const result of results) {
      if (result.status === "fulfilled")
        process.stdout.write(`${result.value}\n`);
      else {
        process.stderr.write(`${String(result.reason)}\n`);
        process.exitCode = 1;
      }
    }
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
