import {
  ACTION_CONFIG_PATH_DEFAULT,
  CodingOptionsSchema,
  DemoOptionsSchema,
  FeedOptionsSchema,
  GithubWidgetsConfigSchema,
  HttpWidgetsConfigSchema,
  LanguagesOptionsSchema,
  PluginsConfigSchema,
  RssWidgetsConfigSchema,
  StatsOptionsSchema,
  THIN_ACTION_INPUT_NAMES,
  WakatimeWidgetsConfigSchema,
} from "@profile-bits/core";
import { NAMED_THEME_IDS } from "@profile-bits/themes";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/llms.txt/route";
import {
  githubWidgetIdsFromSchemas,
  pluginIdsFromSchemas,
  pluginWidgetEntriesFromSchemas,
  renderLlmsTxt,
} from "@/src/llms/llms-txt";

describe("llms.txt stub from schemas", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lists github widgets from widget option schemas, not a parallel table", () => {
    const fromSchema = githubWidgetIdsFromSchemas();

    expect(Object.keys(GithubWidgetsConfigSchema.shape)).toEqual(fromSchema);
    expect(fromSchema).toEqual([
      "demo",
      "stats",
      "languages",
      "repo",
      "top-repos",
      "contributions",
    ]);

    const txt = renderLlmsTxt();
    expect(txt).toContain("### `github`");
    for (const id of fromSchema) {
      expect(txt).toContain(`- \`${id}\``);
    }
  });

  it("names plugins and widgets from option schemas", () => {
    const plugins = pluginIdsFromSchemas();
    const entries = pluginWidgetEntriesFromSchemas();

    expect(Object.keys(PluginsConfigSchema.shape)).toEqual(plugins);
    expect(plugins).toEqual([
      "github",
      "wakatime",
      "rss",
      "http",
      "spotify",
      "leetcode",
      "chess",
      "steam",
      "hackernews",
      "codewars",
      "lobsters",
      "crates",
      "reddit",
      "npm",
      "pypi",
      "bluesky",
      "devto",
      "codeforces",
    ]);
    expect(renderLlmsTxt()).toContain("`github`");

    const wakatime = entries.find((entry) => entry.plugin === "wakatime");
    expect(wakatime?.widgets).toEqual(
      Object.keys(WakatimeWidgetsConfigSchema.shape),
    );
    expect(wakatime?.widgets).toEqual([
      "coding",
      "editors",
      "projects",
      "os",
      "langs",
    ]);
    expect(renderLlmsTxt()).toContain("### `wakatime`");
    for (const id of wakatime?.widgets ?? []) {
      expect(renderLlmsTxt()).toContain(`- \`${id}\``);
    }

    const rss = entries.find((entry) => entry.plugin === "rss");
    expect(rss?.widgets).toEqual(Object.keys(RssWidgetsConfigSchema.shape));
    expect(rss?.widgets).toEqual(["feed", "latest"]);
    expect(renderLlmsTxt()).toContain("### `rss`");
    for (const id of rss?.widgets ?? []) {
      expect(renderLlmsTxt()).toContain(`- \`${id}\``);
    }

    const http = entries.find((entry) => entry.plugin === "http");
    expect(http?.widgets).toEqual(Object.keys(HttpWidgetsConfigSchema.shape));
    expect(http?.widgets).toEqual(["json", "chips"]);
    expect(renderLlmsTxt()).toContain("### `http`");
    for (const id of http?.widgets ?? []) {
      expect(renderLlmsTxt()).toContain(`- \`${id}\``);
    }

    const npm = entries.find((entry) => entry.plugin === "npm");
    expect(npm?.widgets).toEqual(["npm-downloads", "npm-package"]);
    expect(renderLlmsTxt()).toContain("### `npm`");
  });

  it("states yaml SSOT, thin action, and no flattened inputs", () => {
    const txt = renderLlmsTxt();

    expect(txt).toContain(ACTION_CONFIG_PATH_DEFAULT);
    expect(txt).toContain("additionalProperties: false");
    expect(txt).toContain("action.yml");
    expect(txt).toContain("thin");
    expect(txt).toContain("`user`");
    expect(txt).toContain("`github_token`");
    expect(txt).toContain("`committer_token`");
    expect(txt).toContain("`config`");
    expect(txt).toContain("`output_action`");
    expect(txt).toContain("`dry_run`");
    expect(txt).toContain("`plugin_github`");
    for (const name of THIN_ACTION_INPUT_NAMES) {
      expect(txt).toContain(`\`${name}\``);
    }
    expect(txt).not.toContain("plugin_github_stats_include");
  });

  it("distinguishes Action delivery, local CLI, editor modes, catalog, gist, and customization", () => {
    const txt = renderLlmsTxt();

    expect(txt).toContain("Turn data into images you can reuse.");
    expect(txt).toContain("published, packaged release before enabling");
    expect(txt).toContain("Action defaults to `commit`");
    expect(txt).toContain("Local JSON values stay in the open tab");
    expect(txt).toContain("dashboard uses still PNG or SVG");
    expect(txt).toContain("`just render`");
    expect(txt).toContain("`profile-bits render`");
    expect(txt).toContain("runs the same engine");
    expect(txt).toContain("Image mode downloads a rendered card or dashboard");
    expect(txt).toContain("Repository setup exports workflow YAML");
    expect(txt).toContain("[Repository setup guide](");
    expect(txt).toContain("`/generate/catalog`");
    expect(txt).toContain("lists registered packs and widgets");
    expect(txt).toContain("optional `output_action`");
    expect(txt).toContain("Configure first-party widgets in repository YAML");
  });

  it.each([
    [undefined, undefined, ""],
    ["https://profile-bits.example", undefined, "https://profile-bits.example"],
    ["https://profile-bits.example", "1", ""],
  ])(
    "links to dashboard starters with origin %s and preview exclusion %s",
    (origin, noindex, prefix) => {
      vi.stubEnv("PROFILE_BITS_DOCS_ORIGIN", origin);
      vi.stubEnv("PROFILE_BITS_DOCS_NOINDEX", noindex);
      const txt = renderLlmsTxt();
      expect(txt).toContain(
        `[Repository setup guide](${prefix}/docs/playground)`,
      );
      expect(txt).toContain(
        `[Portfolio dashboard](${prefix}/generate/github?dashboard=portfolio)`,
      );
      expect(txt).toContain(
        `[Local JSON metric](${prefix}/generate/http/json?dashboard=metric)`,
      );
    },
  );

  it("is a stub, not a full widget option schema dump", () => {
    const txt = renderLlmsTxt();
    const optionKeys = [
      ...Object.keys(DemoOptionsSchema.shape),
      ...Object.keys(StatsOptionsSchema.shape),
      ...Object.keys(LanguagesOptionsSchema.shape),
      ...Object.keys(CodingOptionsSchema.shape),
      ...Object.keys(FeedOptionsSchema.shape),
    ];

    expect(txt).not.toContain("hide_rank");
    expect(txt).not.toContain("include_archived");
    expect(txt).not.toContain("include_private");
    expect(txt).not.toContain("min_pct");
    expect(txt).not.toContain("subtitle");
    expect(txt).not.toContain("api_domain");
    expect(optionKeys.length).toBeGreaterThan(0);
  });

  it("names named catalog theme, custom yaml object, and generate picker", () => {
    const txt = renderLlmsTxt();

    expect(txt).toContain("named catalog");
    expect(txt).toContain(
      "theme: { custom: { bg, card, text, muted, accent, border, pair? } }",
    );
    expect(txt).toContain("theme.custom");
    expect(txt).toContain("family-grouped picker");
    expect(txt).toMatch(
      /\[Playground guide\]\([^)]*\/docs\/generator\) — customize and download a card/,
    );
    expect(txt).toContain("`theme: custom` as an Action input fails");
  });

  it("does not dump catalog flavor ids", () => {
    const txt = renderLlmsTxt();
    const dumped = NAMED_THEME_IDS.filter((id) => {
      if (id === "dark") {
        return false;
      }
      return txt.includes(`\`${id}\``);
    });

    expect(dumped).toEqual([]);
    expect(txt).not.toContain("47");
  });

  it("does not treat POST /api/preview as an embed API or invite live fetches", () => {
    const txt = renderLlmsTxt();

    expect(txt).toContain("POST /api/preview");
    expect(txt).toContain("layout and time-axis previews");
    expect(txt).toContain("GitHub previews use fixtures by default");
    expect(txt).toContain("public-only data");
    expect(txt).toContain("same-origin docs UI");
    expect(txt).not.toMatch(
      /POST \/api\/preview is (?:a |an )?(?:stable |public )?embed/i,
    );
  });

  it("serves the schema text from the plain-text route", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(await response.text()).toBe(renderLlmsTxt());
  });
});
