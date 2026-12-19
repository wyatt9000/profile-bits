import { describe, expect, it } from "vitest";
import { THIN_ACTION_INPUT_NAMES } from "../../../../packages/core/src/codegen/action-yml.ts";
import {
  assertNoFlattenedActionInputs,
  findFlattenedActionInputs,
  isFlattenedActionInputName,
} from "../../../../packages/core/src/codegen/flatten.ts";
import { parseConfig } from "../../../../packages/core/src/parse-config.ts";
import { FIRST_PARTY_PLUGIN_IDS } from "../../../../packages/core/src/types.ts";
import {
  PREVIEW_TOKEN_QUERY_KEYS,
  type PreviewOptions,
} from "../preview/types";
import {
  EXPORT_ACTION_USES,
  EXPORT_CONFIG_PATH,
  EXPORT_FEED_SAMPLE_URL,
  EXPORT_JSON_SAMPLE_URL,
  EXPORT_THIN_WITH_KEYS,
  type ExportWorkflowState,
  exportWorkflow,
} from "./export-workflow";

const DEFAULT_STATE: ExportWorkflowState = {
  user: "octocat",
  format: "svg",
  theme: "dark",
  output_pair: false,
};

const YAML_OPTIONS: PreviewOptions = {
  demo: {
    text: "profile-bits",
    subtitle: "github pack",
    animate: true,
  },
  stats: {
    filename: "stats",
    include: ["followers", "repos", "stars"],
    hide_rank: true,
    avatar: true,
    animate: false,
    include_private: false,
    include_forks: false,
    include_archived: false,
  },
  languages: {
    filename: "languages",
    limit: 8,
    min_pct: 1,
    exclude: ["HTML"],
    animate: false,
    include_private: false,
    include_forks: false,
    include_archived: false,
  },
};

const TOKEN_LITERALS = [
  "ghp_secretleaktoken",
  "gho_secretleaktoken",
  "github_pat_secretleaktoken",
];

function tokenBag(state: ExportWorkflowState): ExportWorkflowState {
  return {
    ...state,
    github_token: "ghp_secretleaktoken",
    committer_token: "ghs_secretleaktoken",
    token: "secret-token",
    pat: "pat_secret",
    access_token: "access_secret",
    authorization: "Bearer secret",
    gist_token: "gist_secret",
    http_token_env: "HTTP_TOKEN",
    http_token: "http_secret",
    zip: "widgets.zip",
  } as ExportWorkflowState;
}

function workflowWithKeys(yml: string): string[] {
  // Checkout also has a with block. Inspect only the consumer Action.
  const lines =
    yml.split(`- uses: ${EXPORT_ACTION_USES}`).at(-1)?.split("\n") ?? [];
  const keys: string[] = [];
  let inWith = false;
  let withIndent = -1;
  for (const line of lines) {
    if (!inWith) {
      const start = line.match(/^(\s*)with:\s*$/);
      if (start) {
        inWith = true;
        withIndent = start[1].length;
      }
      continue;
    }
    const key = line.match(/^(\s*)([A-Za-z0-9_]+):/);
    if (!key) {
      if (line.trim() === "") {
        continue;
      }
      break;
    }
    const indent = key[1].length;
    if (indent <= withIndent) {
      break;
    }
    if (indent === withIndent + 2) {
      keys.push(key[2]);
    }
  }
  return keys;
}

describe("exportWorkflow", () => {
  it.each(FIRST_PARTY_PLUGIN_IDS)(
    "emits a valid default config and matching file names for %s",
    (plugin) => {
      const { configYml, outputFiles } = exportWorkflow({
        ...DEFAULT_STATE,
        format: "apng",
        output_pair: true,
        plugin,
      });
      const config = parseConfig({ yaml: configYml });
      expect(Object.keys(config.plugins)).toEqual([plugin]);
      const widgets = Object.values(config.plugins[plugin]?.widgets ?? {});
      expect(widgets.length).toBeGreaterThan(0);
      expect(outputFiles).toHaveLength(widgets.length * 2);
      expect(outputFiles.every((name) => name.endsWith(".png"))).toBe(true);
    },
  );

  it("emits explicit additional widget selections with the provider credential", () => {
    const { workflowYml, configYml, outputFiles } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "spotify",
      enabled: ["top", "stats", "top"],
    });
    expect(parseConfig({ yaml: configYml }).plugins.spotify?.widgets).toEqual({
      top: expect.objectContaining({ filename: expect.any(String) }),
    });
    expect(outputFiles).toHaveLength(1);
    expect(workflowYml).toContain(
      `spotify_token: \${{ secrets.SPOTIFY_TOKEN }}`,
    );
    expect(workflowYml).toContain(
      "        env:\n" +
        `          SPOTIFY_CLIENT_ID: \${{ secrets.SPOTIFY_CLIENT_ID }}\n` +
        `          SPOTIFY_CLIENT_SECRET: \${{ secrets.SPOTIFY_CLIENT_SECRET }}\n`,
    );
    expect(workflowYml).not.toContain("WAKATIME_TOKEN");
  });

  it("exports curated projects and uses the configured widget over preview options", () => {
    const { configYml, outputFiles } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "github",
      enabled: ["top-repos"],
      options: { "top-repos": { source: "stars" } },
      widgets: { "top-repos": { source: "pinned" } },
    });
    expect(parseConfig({ yaml: configYml }).plugins.github?.widgets).toEqual({
      "top-repos": expect.objectContaining({ source: "pinned" }),
    });
    expect(outputFiles).toEqual(["top-repos.svg"]);
  });

  it("emits the selected package as the registry identity", () => {
    const { configYml, outputFiles } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "npm",
      package: "@scope/my-package",
      enabled: ["npm-package"],
    });
    expect(parseConfig({ yaml: configYml }).plugins.npm).toMatchObject({
      package: "@scope/my-package",
      widgets: { "npm-package": { filename: "npm-package" } },
    });
    expect(outputFiles).toEqual(["npm-package.svg"]);
  });

  it("emits schedule + workflow_dispatch, not bare on: push", () => {
    const { workflowYml } = exportWorkflow(DEFAULT_STATE);

    expect(workflowYml).toMatch(/^\s*schedule:/m);
    expect(workflowYml).toMatch(/workflow_dispatch:/);
    expect(workflowYml).toMatch(/cron:/);
    expect(workflowYml).not.toMatch(/^on:\s*push\s*$/m);
    expect(workflowYml).not.toMatch(/on:\s*\n\s*push:/);
    expect(workflowYml).toContain(`uses: ${EXPORT_ACTION_USES}`);
    expect(EXPORT_ACTION_USES).toBe("wyatt9000/profile-bits@v1");
    expect(EXPORT_ACTION_USES).not.toContain("@main");
  });

  it("can emit a manual-only workflow without changing widget configuration", () => {
    const daily = exportWorkflow(DEFAULT_STATE);
    const manual = exportWorkflow({
      ...DEFAULT_STATE,
      workflow_trigger: "manual",
    });

    expect(manual.workflowYml).toContain("on:\n  workflow_dispatch:\n");
    expect(manual.workflowYml).not.toMatch(/schedule:|cron:/);
    expect(manual.configYml).toBe(daily.configYml);
    expect(manual.outputPlan).toEqual(daily.outputPlan);
  });

  it("keeps other packs free of Spotify credential references", () => {
    expect(exportWorkflow(DEFAULT_STATE).workflowYml).not.toContain("SPOTIFY_");
  });

  it("uses only thin with: keys", () => {
    const { workflowYml } = exportWorkflow({
      ...DEFAULT_STATE,
      format: "png",
      theme: "light",
      dry_run: true,
      output_action: "commit",
    });
    const keys = workflowWithKeys(workflowYml);

    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(THIN_ACTION_INPUT_NAMES).toContain(key);
      expect(EXPORT_THIN_WITH_KEYS).toContain(key);
      expect(isFlattenedActionInputName(key)).toBe(false);
    }
    expect(keys).toContain("user");
    expect(keys).toContain("github_token");
    expect(keys).toContain("committer_token");
    expect(keys).toContain("config");
    expect(keys).toContain("output_action");
    expect(keys).toContain("dry_run");
    expect(keys).toContain("format");
    expect(keys).toContain("theme");
    expect(workflowYml).toContain(`config: ${EXPORT_CONFIG_PATH}`);
  });

  it.each([
    ["commit", false, "write", false],
    ["pull-request", false, "write", true],
    ["none", false, "read", false],
    ["gist", false, "read", false],
    ["pull-request", true, "read", false],
    ["gist", true, "read", false],
  ] as const)(
    "uses permissions for mode %s with dry_run=%s",
    (outputAction, dryRun, contents, writesPrs) => {
      const { workflowYml } = exportWorkflow({
        ...DEFAULT_STATE,
        output_action: outputAction,
        dry_run: dryRun,
      });
      expect(workflowYml).toContain(`output_action: ${outputAction}`);
      expect(workflowYml).toContain(`permissions:\n  contents: ${contents}\n`);
      expect(workflowYml.includes("pull-requests: write")).toBe(writesPrs);
      const writesGist = outputAction === "gist" && !dryRun;
      expect(workflowYml.includes("vars.PROFILE_BITS_GIST_ID")).toBe(
        writesGist,
      );
      expect(workflowYml.includes("secrets.PROFILE_BITS_GIST_TOKEN")).toBe(
        writesGist,
      );
    },
  );

  it("renders without publication when a selected Gist uses a non-SVG format", () => {
    const { workflowYml, configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      format: "gif",
      output_action: "gist",
    });

    expect(workflowYml).toContain("output_action: none");
    expect(workflowYml).toContain("permissions:\n  contents: read\n");
    expect(workflowYml).not.toContain("PROFILE_BITS_GIST_");
    expect(configYml).toContain("format: gif");
  });

  it("does not emit flattened plugin_<plugin>_<widget>_<option> names", () => {
    const { workflowYml, configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      options: YAML_OPTIONS,
      enabled: ["demo", "stats", "languages"],
    });
    const combined = `${workflowYml}\n${configYml}`;

    expect(combined).not.toContain("plugin_github_stats_include");
    expect(combined).not.toContain("plugin_github_widgets");
    expect(combined).not.toContain("plugin_github_filename_");
    expect(findFlattenedActionInputs(workflowYml)).toEqual([]);
    expect(findFlattenedActionInputs(configYml)).toEqual([]);
    expect(() => assertNoFlattenedActionInputs(workflowYml)).not.toThrow();
    expect(() => assertNoFlattenedActionInputs(configYml)).not.toThrow();
  });

  it("puts stats include in config yaml, not as an Action input", () => {
    const { workflowYml, configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      widgets: {
        stats: { include: ["followers", "stars", "contributions"] },
      },
      enabled: ["stats"],
    });

    expect(configYml).toMatch(/include: \[followers, stars, contributions\]/);
    expect(workflowYml).not.toContain("plugin_github_stats_include");
    expect(workflowWithKeys(workflowYml)).not.toContain(
      "plugin_github_stats_include",
    );
  });

  it("round-trips configYml through parseConfig (pack defaults)", () => {
    const { configYml } = exportWorkflow(DEFAULT_STATE);
    const config = parseConfig({ yaml: configYml });

    expect(config.version).toBe(1);
    expect(config.format).toBe("svg");
    expect(config.theme).toBe("dark");
    expect(config.output_pair).toBe(false);
    expect(config.animated).toBe(false);
    expect(config.timezone).toBe("UTC");
    expect(config.output_dir).toBe("profile-bits");
    expect(config.plugins.github?.widgets?.demo).toBeUndefined();
    expect(config.plugins.github?.widgets?.repo).toBeUndefined();
    expect(config.plugins.github?.widgets?.stats).toMatchObject({
      filename: "stats",
      include: ["followers", "repos", "stars"],
    });
    expect(config.plugins.github?.widgets?.languages).toMatchObject({
      filename: "languages",
      limit: 8,
    });
  });

  it("round-trips enabled demo/stats/languages options", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      format: "png",
      theme: "light",
      output_pair: true,
      animated: true,
      timezone: "America/New_York",
      output_dir: "bits",
      enabled: ["demo", "stats", "languages"],
      options: YAML_OPTIONS,
    });
    const config = parseConfig({ yaml: configYml });

    expect(config.format).toBe("png");
    expect(config.theme).toBe("light");
    expect(config.output_pair).toBe(true);
    expect(config.animated).toBe(true);
    expect(config.timezone).toBe("America/New_York");
    expect(config.output_dir).toBe("bits");
    expect(config.plugins.github?.widgets?.demo).toMatchObject({
      text: "profile-bits",
      subtitle: "github pack",
      animate: true,
    });
    expect(config.plugins.github?.widgets?.stats?.include).toEqual([
      "followers",
      "repos",
      "stars",
    ]);
    expect(config.plugins.github?.widgets?.languages?.exclude).toEqual([
      "HTML",
    ]);
  });

  it("emits github repo yaml from widgets.repo without flattened inputs", () => {
    const { workflowYml, configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      widgets: {
        repo: {
          filename: "repo",
          repo: "wyatt9000/profile-bits",
          include: ["stars", "forks", "issues", "license"],
          avatar: true,
          animate: false,
        },
      },
      enabled: ["repo"],
    });
    const config = parseConfig({ yaml: configYml });

    expect(configYml).toMatch(/repo:\s*$/m);
    expect(configYml).toContain("repo: wyatt9000/profile-bits");
    expect(configYml).toMatch(/include: \[stars, forks, issues, license\]/);
    expect(config.plugins.github?.widgets?.repo).toMatchObject({
      filename: "repo",
      repo: "wyatt9000/profile-bits",
      include: ["stars", "forks", "issues", "license"],
      avatar: true,
      animate: false,
    });
    expect(config.plugins.github?.widgets?.stats).toBeUndefined();
    expect(config.plugins.github?.widgets?.languages).toBeUndefined();
    expect(workflowYml).not.toContain("plugin_github_repo_");
    expect(findFlattenedActionInputs(workflowYml)).toEqual([]);
    expect(findFlattenedActionInputs(configYml)).toEqual([]);
  });

  it("emits github repo yaml from options.repo", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      options: {
        repo: {
          repo: "wyatt9000/profile-bits",
          include: ["stars", "license"],
        },
      },
    });
    const config = parseConfig({ yaml: configYml });

    expect(config.plugins.github?.widgets?.repo).toMatchObject({
      filename: "repo",
      repo: "wyatt9000/profile-bits",
      include: ["stars", "license"],
      avatar: true,
      animate: false,
    });
    expect(config.plugins.github?.widgets?.stats).toBeUndefined();
  });

  it("does not emit repo without owner/name", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      enabled: ["repo"],
      widgets: { repo: { filename: "repo" } },
    });
    const config = parseConfig({ yaml: configYml });

    expect(configYml).toMatch(/plugins: \{\}\s*$/m);
    expect(config.plugins.github).toBeUndefined();
  });

  it("emits pair for custom + output_pair and parseConfig succeeds", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      theme: {
        custom: {
          bg: "catppuccin-mocha.bg",
          card: "catppuccin-mocha.card",
          text: "catppuccin-mocha.text",
          muted: "catppuccin-mocha.muted",
          accent: "catppuccin-mocha.accent",
          border: "catppuccin-mocha.border",
          pair: "catppuccin-latte",
        },
      },
      output_pair: true,
    });
    expect(configYml).toMatch(/pair:\s*catppuccin-latte/);
    const config = parseConfig({ yaml: configYml });
    expect(config.output_pair).toBe(true);
    expect(config.theme).toMatchObject({
      custom: { pair: "catppuccin-latte" },
    });
  });

  it("emits only enabled widgets", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      enabled: ["demo"],
      widgets: { demo: { text: "hello" } },
    });
    const config = parseConfig({ yaml: configYml });

    expect(config.plugins.github?.widgets?.demo?.text).toBe("hello");
    expect(config.plugins.github?.widgets?.stats).toBeUndefined();
    expect(config.plugins.github?.widgets?.languages).toBeUndefined();
  });

  it("emits empty plugins when every widget is disabled", () => {
    const { configYml, workflowYml } = exportWorkflow({
      ...DEFAULT_STATE,
      enabled: [],
    });
    const config = parseConfig({ yaml: configYml });

    expect(configYml).toMatch(/plugins: \{\}\s*$/m);
    expect(config.plugins.github).toBeUndefined();
    expect(workflowYml).not.toContain("plugin_github_stats_include");
  });

  it("never emits visitor tokens, zip, or extra plugins", () => {
    const { workflowYml, configYml } = exportWorkflow(
      tokenBag({
        ...DEFAULT_STATE,
        enabled: ["stats", "languages"],
        options: YAML_OPTIONS,
      }),
    );
    const combined = `${workflowYml}\n${configYml}`;

    for (const literal of TOKEN_LITERALS) {
      expect(combined).not.toContain(literal);
    }
    expect(combined).not.toMatch(/\bghp_/);
    expect(combined).not.toMatch(/\bgho_/);
    expect(combined).not.toMatch(/\bghs_/);
    expect(combined).not.toContain("github_pat_");
    expect(combined).not.toContain("secret-token");
    expect(combined).not.toContain("pat_secret");
    expect(combined).not.toContain("access_secret");
    expect(combined).not.toContain("Bearer secret");
    expect(combined).not.toContain("gist_secret");
    expect(combined).not.toContain("widgets.zip");
    expect(configYml).not.toContain("gitlab");
    expect(configYml).toContain("github:");
    expect(workflowYml).toContain(`\${{ github.token }}`);
    expect(workflowYml).not.toContain("secrets.VISITOR");
    for (const key of PREVIEW_TOKEN_QUERY_KEYS) {
      expect(configYml).not.toMatch(new RegExp(`^\\s*${key}:`, "m"));
    }
  });

  it("defaults empty user to the repository owner expression", () => {
    const { workflowYml } = exportWorkflow({ ...DEFAULT_STATE, user: "  " });
    expect(workflowYml).toContain(`user: \${{ github.repository_owner }}`);
  });
});

describe("exportWorkflow four-pack rails", () => {
  it("emits plugins.wakatime.widgets.coding from pack defaults", () => {
    const { workflowYml, configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "wakatime",
    });
    const config = parseConfig({ yaml: configYml });

    expect(configYml).toMatch(
      /^plugins:\n {2}wakatime:\n {4}widgets:\n {6}coding:/m,
    );
    expect(config.plugins.wakatime?.widgets?.coding).toMatchObject({
      filename: "wakatime",
      range: "last_7_days",
      include: ["languages", "editors"],
      limit: 8,
      api_domain: "wakatime.com",
    });
    expect(config.plugins.github).toBeUndefined();
    expect(config.plugins.rss).toBeUndefined();
    expect(config.plugins.http).toBeUndefined();
    expect(workflowYml).not.toContain("plugin_wakatime");
    expect(workflowYml).toContain(
      `wakatime_token: \${{ secrets.WAKATIME_TOKEN }}`,
    );
    expect(workflowWithKeys(workflowYml)).toContain("wakatime_token");
    expect(findFlattenedActionInputs(workflowYml)).toEqual([]);
    expect(findFlattenedActionInputs(configYml)).toEqual([]);
  });

  it("omits the WakaTime secret reference when no WakaTime widget is selected", () => {
    const { configYml, workflowYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "wakatime",
      enabled: [],
    });
    expect(parseConfig({ yaml: configYml }).plugins.wakatime).toBeUndefined();
    expect(workflowYml).not.toContain("WAKATIME_TOKEN");
  });

  it("emits plugins.rss.widgets.feed with a sample https url", () => {
    const { configYml, workflowYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "rss",
    });
    const config = parseConfig({ yaml: configYml });

    expect(configYml).toContain("rss:");
    expect(configYml).toContain(EXPORT_FEED_SAMPLE_URL);
    expect(config.plugins.rss?.widgets?.feed).toMatchObject({
      filename: "feed",
      url: EXPORT_FEED_SAMPLE_URL,
      limit: 5,
    });
    expect(config.plugins.github).toBeUndefined();
    expect(workflowYml).not.toContain("plugin_rss");
    expect(findFlattenedActionInputs(configYml)).toEqual([]);
  });

  it("emits the required companion feed from the latest URL, not unselected feed options", () => {
    const url = "https://example.org/articles.xml?limit=10&category=news";
    const { configYml, outputFiles, outputPlan } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "rss",
      enabled: ["latest"],
      latest_url: ` ${url} `,
      options: {
        feed: { filename: "unused", url: "https://example.org/unused.xml" },
      },
      output_pair: true,
    });

    expect(parseConfig({ yaml: configYml }).plugins.rss?.widgets).toEqual({
      feed: { filename: "feed", url, limit: 5, animate: false },
      latest: { filename: "latest", url, limit: 1, animate: false },
    });
    expect(outputFiles).toEqual([
      "feed.svg",
      "feed-dark.svg",
      "latest.svg",
      "latest-dark.svg",
    ]);
    expect(
      outputPlan.map(({ id, filename, polarity }) => [id, filename, polarity]),
    ).toEqual([
      ["feed", "feed.svg", "light"],
      ["feed", "feed-dark.svg", "dark"],
      ["latest", "latest.svg", "light"],
      ["latest", "latest-dark.svg", "dark"],
    ]);
  });

  it("preserves a selected feed's settings and uses the latest URL independently", () => {
    const feed = {
      filename: "articles",
      url: "https://example.org/feed.xml",
      limit: 3,
      animate: true,
    };
    const latestUrl = "https://example.org/latest.xml";
    const { configYml, outputFiles } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "rss",
      enabled: ["latest", "feed"],
      options: { feed },
      latest_url: latestUrl,
    });

    expect(parseConfig({ yaml: configYml }).plugins.rss?.widgets).toEqual({
      feed,
      latest: { filename: "latest", url: latestUrl, limit: 1, animate: false },
    });
    expect(outputFiles).toEqual(["articles.svg", "latest.svg"]);
  });

  it("emits plugins.http.widgets.chips from pack defaults", () => {
    const { configYml, workflowYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "http",
    });
    const config = parseConfig({ yaml: configYml });

    expect(configYml).toMatch(
      /^plugins:\n {2}http:\n {4}widgets:\n {6}chips:/m,
    );
    expect(config.plugins.http?.widgets?.chips).toMatchObject({
      filename: "chips",
      preset: "shieldcn",
      types: ["npm"],
    });
    expect(config.plugins.http?.widgets?.json).toBeUndefined();
    expect(config.plugins.github).toBeUndefined();
    expect(workflowYml).not.toContain("plugin_http");
    expect(workflowYml).not.toContain("http_token");
    expect(findFlattenedActionInputs(configYml)).toEqual([]);
  });

  it("emits plugins.http json and chips when both are enabled", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "http",
      enabled: ["json", "chips"],
      widgets: {
        json: { url: EXPORT_JSON_SAMPLE_URL, jmespath: "items" },
        chips: {
          preset: "shields",
          types: ["stars", "license"],
          repo: "wyatt9000/profile-bits",
        },
      },
    });
    const config = parseConfig({ yaml: configYml });

    expect(config.plugins.http?.widgets?.json).toMatchObject({
      url: EXPORT_JSON_SAMPLE_URL,
      jmespath: "items",
    });
    expect(config.plugins.http?.widgets?.chips).toMatchObject({
      preset: "shields",
      types: ["stars", "license"],
      repo: "wyatt9000/profile-bits",
    });
    expect(configYml).not.toContain("plugin_http_chips_preset");
    expect(configYml).not.toContain("Authorization");
    expect(configYml).not.toContain("headers:");
  });

  it("ignores widgets that do not belong to the selected pack", () => {
    const { configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "wakatime",
      enabled: ["demo", "coding", "chips"],
      widgets: {
        demo: { text: "nope" },
        coding: { range: "last_30_days" },
        chips: { preset: "shieldcn", types: ["npm"] },
      },
    });
    const config = parseConfig({ yaml: configYml });

    expect(config.plugins.wakatime?.widgets?.coding?.range).toBe(
      "last_30_days",
    );
    expect(config.plugins.github).toBeUndefined();
    expect(config.plugins.http).toBeUndefined();
    expect(configYml).not.toContain("demo:");
    expect(configYml).not.toContain("chips:");
  });

  it("does not emit flattened plugin_<plugin>_<widget>_<option> names for new packs", () => {
    const { workflowYml, configYml } = exportWorkflow({
      ...DEFAULT_STATE,
      plugin: "http",
      enabled: ["chips"],
      options: { chips: { preset: "shieldcn", types: ["npm"] } },
    });
    const combined = `${workflowYml}\n${configYml}`;

    expect(combined).not.toContain("plugin_http_chips_preset");
    expect(combined).not.toContain("plugin_wakatime_coding_include");
    expect(combined).not.toContain("plugin_rss_feed_url");
    expect(findFlattenedActionInputs(workflowYml)).toEqual([]);
    expect(findFlattenedActionInputs(configYml)).toEqual([]);
    expect(() => assertNoFlattenedActionInputs(combined)).not.toThrow();
  });
});
