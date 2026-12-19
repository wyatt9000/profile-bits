import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runMain } from "../../../../packages/action/src/main";
import {
  EXPORT_ACTION_USES,
  EXPORT_OUTPUT_ACTIONS,
  type ExportOutputAction,
  exportWorkflow,
} from "./export-workflow";

// Use the workspace's actual YAML parser, owned by core.
const { parse } = createRequire(
  new URL("../../../../packages/core/package.json", import.meta.url),
)("yaml") as { parse: (source: string) => unknown };
const ID = "abcdef123456";
const readToken = "ghs_offline_read";
const writeToken = "ghp_offline_update";
const endpoint = `https://api.example.test/gists/${ID}`;
const readme = "This README belongs to the consumer.";

function workflow(action: ExportOutputAction, dryRun: boolean, id?: string) {
  const { configYml, workflowYml, outputDir, outputFiles } = exportWorkflow({
    plugin: "github",
    enabled: ["demo"],
    options: { demo: { text: "Local example" } },
    user: "octocat",
    format: "svg",
    theme: "dark",
    output_pair: true,
    output_action: action,
    dry_run: dryRun,
  });
  const doc = parse(workflowYml) as {
    permissions: Record<string, string>;
    jobs: Record<
      string,
      {
        steps: {
          uses?: string;
          with?: Record<string, unknown>;
          run?: string;
          shell?: string;
          env?: Record<string, string>;
        }[];
      }
    >;
  };
  const steps = Object.values(doc.jobs)[0].steps;
  const actionIndex = steps.findIndex(
    (step) => step.uses === EXPORT_ACTION_USES,
  );
  const inputs = steps[actionIndex]?.with;
  if (!inputs) throw new Error("Missing Action inputs");
  const updates = action === "gist" && !dryRun;
  expect(inputs.output_action).toBe(action);
  expect(inputs.dry_run).toBe(dryRun);
  const githubToken = `\${{ github.token }}`;
  expect(inputs.github_token).toBe(githubToken);
  expect(inputs.committer_token).toBe(
    updates ? `\${{ secrets.PROFILE_BITS_GIST_TOKEN }}` : githubToken,
  );
  if (updates) {
    expect(inputs.committer_gist).toBe(`\${{ vars.PROFILE_BITS_GIST_ID }}`);
    const guard = steps[actionIndex - 1];
    expect(guard.shell).toBe("bash");
    expect(guard.env?.TARGET_GIST).toBe(inputs.committer_gist);
    if (!guard.run) throw new Error("Missing Gist preflight");
    const result = spawnSync("bash", ["-e", "-c", guard.run], {
      env: { NODE_ENV: "test", TARGET_GIST: id },
    });
    expect(result.status).toBe(id === ID ? 0 : 1);
    if (id === undefined) delete inputs.committer_gist;
    else inputs.committer_gist = id;
  } else {
    expect(workflowYml).not.toContain("PROFILE_BITS_GIST_");
    expect(inputs).not.toHaveProperty("committer_gist");
  }
  const git = !dryRun && (action === "commit" || action === "pull-request");
  expect(doc.permissions).toEqual({
    contents: git ? "write" : "read",
    ...(git && action === "pull-request" ? { "pull-requests": "write" } : {}),
  });
  return {
    files: outputFiles.map((name) => `${outputDir}/${name}`),
    options: {
      inputs: {
        ...inputs,
        github_token: readToken,
        committer_token: updates ? writeToken : readToken,
      },
      env: {
        NODE_ENV: "test",
        GITHUB_API_URL: "https://api.example.test",
      } as const,
      fs: {
        existsSync: (path: string) => path === join(cwd, String(inputs.config)),
        readFileSync: () => configYml,
      },
      cwd,
    },
  };
}

let cwd: string;
beforeEach(async () => {
  cwd = await mkdtemp(join(tmpdir(), "delivery test "));
  await writeFile(join(cwd, "README.md"), readme);
  vi.spyOn(globalThis, "fetch").mockRejectedValue(
    new Error("Unexpected request"),
  );
});
afterEach(async () => {
  vi.restoreAllMocks();
  try {
    expect(await readFile(join(cwd, "README.md"), "utf8")).toBe(readme);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

describe("copied workflow delivery", () => {
  it.each(["commit", "pull-request", "none"] as const)(
    "checks the exact %s workflow permissions",
    (mode) => {
      workflow(mode, false);
    },
  );

  it("writes only local files with none", async () => {
    const { files, options } = workflow("none", false);
    expect(await runMain(options)).toEqual({
      did_commit: false,
      files,
      skipped: [],
    });
    for (const file of files) {
      expect(await readFile(join(cwd, file), "utf8")).toContain("<svg");
    }
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "  ", "../abc", "abc?query"])(
    "rejects Gist target %j before any local or remote write",
    async (id) => {
      const { options } = workflow("gist", false, id);
      await expect(runMain(options)).rejects.toThrow(/committer_gist/);
      expect(globalThis.fetch).not.toHaveBeenCalled();
      expect(await readdir(cwd)).toEqual(["README.md"]);
    },
  );

  it("writes the planned SVG pair and updates exactly the requested Gist", async () => {
    const { files, options } = workflow("gist", false, ID);
    const transport = vi
      .mocked(globalThis.fetch)
      .mockImplementation(async () => Response.json({ id: ID, files: {} }));
    const result = await runMain(options);
    expect(result).toEqual({ did_commit: false, files, skipped: [] });
    expect(
      transport.mock.calls.map(([url, init]) => [url, init?.method]),
    ).toEqual([
      [endpoint, "GET"],
      [endpoint, "PATCH"],
    ]);
    const patch = transport.mock.calls[1]?.[1];
    expect(new Headers(patch?.headers).get("Authorization")).toBe(
      `Bearer ${writeToken}`,
    );
    const contents = await Promise.all(
      files.map(async (file) => [
        file.split("/").at(-1),
        { content: await readFile(join(cwd, file), "utf8") },
      ]),
    );
    expect(JSON.parse(String(patch?.body))).toEqual({
      files: Object.fromEntries(contents),
    });
  });

  it.each(EXPORT_OUTPUT_ACTIONS)(
    "allows %s dry runs with read-only access and writes the local pair",
    async (mode) => {
      const { files, options } = workflow(mode, true);
      const result = await runMain(options);
      expect(result).toEqual({ did_commit: false, files, skipped: [] });
      expect(files).toHaveLength(2);
      for (const file of files) {
        expect(await readFile(join(cwd, file), "utf8")).toContain("<svg");
      }
      expect(globalThis.fetch).not.toHaveBeenCalled();
    },
  );
});
