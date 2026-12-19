import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { probeSource } from "../../../scripts/smoke-action-dist.mts";
import {
  expectedOutputPaths,
  PAIRED_STILL,
  SMOKE_TOKEN,
  verifySmokeFiles,
} from "../../../scripts/smoke-action-fixtures.mts";

it("keeps JSON pipeable when a CLI inside Actions recovers from a provider warning", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "image consumer "));
  const cli = fileURLToPath(new URL("../", import.meta.url));
  try {
    const preload = join(cwd, "offline.cjs");
    const report = join(cwd, "probe.json");
    const output = join(cwd, "workflow-output");
    const config = "my cards.yml";
    await writeFile(preload, probeSource);
    await writeFile(output, "keep\n");
    await writeFile(
      join(cwd, config),
      `${PAIRED_STILL.config}  http:
    widgets:
      chips:
        preset: shieldcn
        types: [npm]
`,
    );
    const { stdout, stderr } = await promisify(execFile)(
      process.execPath,
      [
        "--require",
        preload,
        "--import",
        join(cli, "node_modules/tsx/dist/loader.mjs"),
        join(cli, "src/bin.ts"),
        "render",
        "--",
        "--config",
        config,
        "--json",
        "--no-input",
        "--quiet",
      ],
      {
        cwd,
        env: {
          HOME: cwd,
          PATH: process.env.PATH,
          GITHUB_ACTIONS: "true",
          GITHUB_OUTPUT: output,
          GITHUB_TOKEN: SMOKE_TOKEN,
          PROFILE_BITS_SMOKE_REPORT: report,
          PROFILE_BITS_SMOKE_ALLOW_TSX_IPC: "true",
          TSX_TSCONFIG_PATH: join(cli, "tsconfig.runtime.json"),
        },
        timeout: 25_000,
      },
    );
    expect(JSON.parse(stdout)).toEqual({
      files: expectedOutputPaths(PAIRED_STILL),
      skipped: [],
      did_commit: false,
    });
    expect(stderr).toContain("http chips fail_widget code=missing_package");
    expect(stderr).not.toContain(SMOKE_TOKEN);
    expect(await readFile(output, "utf8")).toBe("keep\n");
    expect(JSON.parse(await readFile(report, "utf8")).attempts).toEqual([]);
    await verifySmokeFiles(cwd, PAIRED_STILL);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 30_000);
