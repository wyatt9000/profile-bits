import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseYamlConfig } from "@profile-bits/core";
import { afterEach, expect, it, vi } from "vitest";
import { runMain } from "../../../../../packages/action/src/main";
import {
  expectedOutputPaths,
  PAIRED_STILL,
  SMOKE_CONFIG_PATH,
  SMOKE_TOKEN,
  verifySmokeFiles,
} from "../../../../../scripts/smoke-action-fixtures.mts";
import { renderPreview } from "./render-preview";

afterEach(() => vi.restoreAllMocks());

it("renders the same shipped demo from the smoke YAML in the Action and fixture preview", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "profile-bits-authoring-parity-"));
  try {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Authoring parity must render offline"));
    await writeFile(join(cwd, SMOKE_CONFIG_PATH), PAIRED_STILL.config);
    const user = "octocat";
    const action = await runMain({
      cwd,
      env: { NODE_ENV: "test" },
      inputs: {
        config: SMOKE_CONFIG_PATH,
        github_token: SMOKE_TOKEN,
        output_action: "none",
        user,
      },
    });
    expect(action).toEqual({
      files: expectedOutputPaths(PAIRED_STILL),
      did_commit: false,
      skipped: [],
    });
    await verifySmokeFiles(cwd, PAIRED_STILL);

    const { format, theme, output_pair, animated, output_dir, plugins } =
      parseYamlConfig(PAIRED_STILL.config);
    const demo = plugins.github?.widgets?.demo;
    if (!demo || typeof theme !== "string") {
      throw new Error(
        "The paired smoke fixture needs a demo and a named theme",
      );
    }
    const preview = await renderPreview(
      {
        scope: "widget",
        plugin: "github",
        widget: "demo",
        user,
        format,
        theme,
        output_pair,
        options: { demo, animated },
      },
      { fixturesOnly: true, includeLayout: false },
    );
    expect(preview.provenance).toBe("fixture");
    expect(preview.files.map(({ filename }) => filename)).toEqual(
      PAIRED_STILL.files,
    );
    for (const file of preview.files) {
      const bytes = await readFile(join(cwd, output_dir, file.filename));
      expect(
        bytes.equals(Buffer.from(file.bytesBase64, "base64")),
        file.filename,
      ).toBe(true);
    }
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 20_000);
