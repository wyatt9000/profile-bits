import { createRequire } from "node:module";
import {
  ActionInputsSchema,
  type PluginId,
  type WidgetId,
} from "@profile-bits/core";
import {
  chipFixture,
  type GithubPayloadInput,
} from "@profile-bits/integrations";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type RenderWidget,
  runEngine,
} from "../../../../packages/action/src/engine";
import { createChessRenderWidget } from "../../../../packages/action/src/packs/chess";
import { createLeetcodeRenderWidget } from "../../../../packages/action/src/packs/leetcode";
import {
  CATALOG_PACKS,
  createCatalogRenderWidget,
} from "../../../../packages/action/src/packs/register";
import { createSteamRenderWidget } from "../../../../packages/action/src/packs/steam";
import { createGithubRenderWidget } from "../../../../packages/action/src/render-github";
import { createHttpRenderWidget } from "../../../../packages/action/src/render-http";
import { emptyGithubCrawl } from "../../../../packages/integrations/src/github/payload";
import {
  EXPORT_ACTION_USES,
  type ExportWorkflowState,
} from "./export-workflow";
import { prepareRepositoryExport } from "./readiness";

const { parse } = createRequire(
  new URL("../../../../packages/core/package.json", import.meta.url),
)("yaml") as { parse: (source: string) => unknown };

const settings = {
  user: "",
  format: "svg",
  theme: "dark",
  output_pair: false,
  output_action: "none",
} as const;

async function renderExport(
  state: ExportWorkflowState & { enabled: readonly WidgetId[] },
  renderWidget: RenderWidget,
) {
  const { files, issues } = prepareRepositoryExport(state);
  expect(issues).toEqual([]);
  if (!files) throw new Error("Missing repository setup");
  const workflow = parse(files.workflowYml) as {
    jobs: Record<
      string,
      { steps: { uses: string; with?: Record<string, unknown> }[] }
    >;
  };
  const withValues = Object.values(workflow.jobs)[0].steps.find(
    ({ uses }) => uses === EXPORT_ACTION_USES,
  )?.with;
  expect(withValues?.output_action).toBe("none");
  const inputs = ActionInputsSchema.parse({
    user: "different-owner",
    ...withValues,
    github_token: "offline-test",
    committer_token: "offline-test",
    ...(withValues?.steam_token ? { steam_token: "offline-steam" } : {}),
  });
  const { files: actual } = await runEngine(
    { inputs, yaml: files.configYml },
    { renderWidget, writeFiles: (blobs) => blobs.map(({ path }) => path) },
  );
  expect(actual).toEqual(
    files.outputFiles.map((name) => `${files.outputDir}/${name}`),
  );
}

const accounts = [
  ["hackernews", "hn-karma", "sample_id"],
  ["lobsters", "lobsters-karma", "short-name"],
  ["codeforces", "codeforces-rating", "c.ode_1"],
  ["devto", "devto-articles", "author_name"],
  ["bluesky", "bsky-profile", "example.bsky.social"],
  ["codewars", "codewars-honor", "000123"],
  ["reddit", "reddit-karma", "reader_name"],
  ["chess", "ratings", "my_player"],
  ["leetcode", "solved", "a_user"],
  ["steam", "player", "76561197960287930"],
] as const satisfies readonly [PluginId, WidgetId, string][];

describe("generated setup reaches the selected account", () => {
  beforeEach(() => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new Error("Unexpected request"),
    );
  });
  afterEach(() => {
    const fetch = globalThis.fetch;
    vi.restoreAllMocks();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(accounts)(
    "requires a valid %s account even when the workflow has an owner",
    (plugin, widget, _example) => {
      for (const user of ["", "a/b", "ghp_synthetic"]) {
        const { files, issues } = prepareRepositoryExport({
          ...settings,
          plugin,
          enabled: [widget],
          user,
        });
        expect(issues).toContainEqual(
          expect.stringContaining("provider account"),
        );
        expect(files?.configYml).not.toContain("ghp_synthetic");
      }
    },
  );

  it.each(accounts)(
    "renders the configured %s user with an injected client",
    async (plugin, widget, user) => {
      const state = { ...settings, plugin, enabled: [widget], user };
      const seen: string[] = [];
      const client = {
        fetchDump: async (identity: string) => {
          seen.push(identity);
          return {};
        },
      };
      let render: RenderWidget;
      if (plugin === "chess") {
        render = createChessRenderWidget({
          load: async (identity) => {
            seen.push(identity);
            return {
              source: "chesscom",
              dump: {
                player: {},
                stats: {},
                current: {},
                archives: {},
                recent: {},
              },
            };
          },
        });
      } else if (plugin === "steam") {
        render = createSteamRenderWidget({ client });
      } else if (plugin === "leetcode") {
        render = createLeetcodeRenderWidget({ client });
      } else {
        const pack = CATALOG_PACKS.find(({ id }) => id === plugin);
        if (!pack) throw new Error(`Missing pack ${plugin}`);
        vi.spyOn(pack, "createClient").mockReturnValue(client);
        render = createCatalogRenderWidget();
      }
      await renderExport(state, render);
      const other =
        plugin === "bluesky" ? "another.bsky.social" : "another_user";
      await renderExport({ ...state, user: other }, render);
      expect(seen).toEqual([user, other]);
    },
  );

  it.each([
    ["npm", "npm-package", "@scope/widget"],
    ["crates", "crates-crate", "read_me"],
    ["pypi", "pypi-project", "project.name"],
  ] as const)("keeps the selected %s package", async (plugin, widget, name) => {
    const pack = CATALOG_PACKS.find(({ id }) => id === plugin);
    if (!pack) throw new Error(`Missing pack ${plugin}`);
    const fetchDump = vi.fn(async (_name: string) => ({}));
    vi.spyOn(pack, "createClient").mockReturnValue({ fetchDump });
    await renderExport(
      { ...settings, plugin, enabled: [widget], package: name },
      createCatalogRenderWidget(),
    );
    expect(fetchDump.mock.calls.map(([identity]) => identity)).toEqual([name]);
  });

  it("keeps numeric GitHub logins as strings in workflow YAML", async () => {
    const capabilities = {
      canPrivate: false,
      canContributions: false,
      canGist: false,
    };
    const loadPayload = vi.fn(async ({ user }: GithubPayloadInput) => ({
      ...emptyGithubCrawl(user),
      languages: [],
    }));
    await renderExport(
      { ...settings, plugin: "github", enabled: ["stats"], user: "00123" },
      createGithubRenderWidget({
        client: {
          tokenClass: "actions_installation",
          capabilities,
          probeCapabilities: async () => capabilities,
          loadPayload,
          fetchPayload: loadPayload,
        },
      }),
    );
    expect(loadPayload.mock.calls.map(([{ user }]) => user)).toEqual(["00123"]);
  });

  it("requests each emitted chip with its own scoped package or workflow user", async () => {
    const seen: string[] = [];
    const render = createHttpRenderWidget({
      client: {
        fetchJson: async ({ url }) => {
          seen.push(url);
          return chipFixture(
            "shieldcn",
            url.includes("/npm/") ? "npm" : "stars",
          );
        },
      },
    });
    await renderExport(
      {
        ...settings,
        plugin: "http",
        enabled: ["chips"],
        user: "chip-owner",
        options: {
          chips: {
            types: ["npm", "stars"],
            package: "@scope/widget",
            repo: "project",
          },
        },
      },
      render,
    );
    expect(seen).toEqual([
      "https://shieldcn.dev/npm/@scope/widget.json",
      "https://shieldcn.dev/github/stars/chip-owner/project.json",
    ]);
  });
});
