import { createRequire } from "node:module";
import {
  type DashboardCard,
  parseConfig,
  parseLayout,
  planDashboard,
  planLayout,
  THIN_ACTION_INPUT_NAMES,
} from "@profile-bits/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  EXPORT_ACTION_USES,
  EXPORT_CONFIG_PATH,
} from "../codegen/export-workflow";
import { prepareRepositoryExport } from "../codegen/readiness";
import { exportWidgetReadme } from "../codegen/readme-mode";
import { BoardFiles } from "./board-files";
import { initialLayout } from "./board-model";
import { prepareBoardSetup } from "./board-setup";

const { parse } = createRequire(
  new URL("../../../../packages/core/package.json", import.meta.url),
)("yaml") as {
  parse: (yaml: string) => {
    permissions: Record<string, string>;
    jobs: {
      "profile-bits": {
        steps: { uses: string; with: Record<string, unknown> }[];
      };
    };
  };
};

function connected() {
  const layout = initialLayout("portfolio");
  layout.bindings = { first: "remote", second: "remote", metrics: "remote" };
  layout.dashboard.sources[2].url = "https://data.public.org/metrics.json";
  return layout;
}

describe("board repository setup", () => {
  it.each(["stats", "languages", "contributions"] as const)(
    "keeps the %s account credential separate from repository writes",
    (widget) => {
      const options =
        widget === "contributions" ? {} : { include_private: true };
      const card = {
        source: "owner",
        id: "access",
        filename: "access",
        widget,
        options,
        x: 0,
        y: 0,
        w: 2,
        h: 1,
      };
      const layout = parseLayout({
        ...initialLayout("metric"),
        bindings: { owner: "remote" },
        dashboard: {
          columns: 2,
          filename: "board",
          sources: [{ id: "owner", plugin: "github", user: "octocat" }],
          cards: [card],
        },
      });
      const board = prepareBoardSetup(layout);
      const standalone = prepareRepositoryExport({
        plugin: "github",
        enabled: [widget],
        user: "octocat",
        format: "png",
        theme: "dark",
        output_pair: false,
        options: { [widget]: options },
      });
      for (const setup of [board, standalone]) {
        expect(setup.issues).toEqual([]);
        if (!setup.files) throw new Error("Missing repository setup");
        const { configYml, workflowYml } = setup.files;
        expect(configYml).not.toMatch(/token|secrets\./);
        expect(workflowYml).toContain(
          "read token for the selected GitHub account",
        );
        const step = parse(workflowYml).jobs["profile-bits"].steps[1];
        expect(step.with.github_token).toBe(
          `\${{ secrets.PROFILE_BITS_GITHUB_TOKEN }}`,
        );
        expect(step.with.committer_token).toBe(`\${{ github.token }}`);
      }
      layout.dashboard.sources.push({
        id: "other",
        plugin: "github",
        user: "unrelated",
      });
      layout.bindings.other = "remote";
      layout.dashboard.cards.push({
        ...layout.dashboard.cards[0],
        id: "two",
        filename: "two",
        source: "other",
        y: 1,
      });
      const blocked = prepareBoardSetup(layout);
      expect(blocked.files).toBeUndefined();
      expect(blocked.issues.join(" ")).toMatch(/one GitHub account/);
    },
  );

  it("rejects standalone output collisions after directory prefixing and Gist flattening", () => {
    for (const output_action of ["gist", "none"] as const) {
      const result = prepareRepositoryExport({
        enabled: ["stats", "languages"],
        format: "svg",
        theme: "dark",
        output_pair: false,
        output_action,
        user: "octocat",
        options: {
          stats: { filename: "profile-bits/total" },
          languages: {
            filename: output_action === "gist" ? "other/TOTAL" : "total",
          },
        },
      });
      expect(result.files).toBeUndefined();
      expect(result.issues.join(" ")).toMatch(/conflicting/);
    }
  });
  it("blocks sample and local-only layouts, invalid paths and broken fields", () => {
    for (const layout of [
      initialLayout("portfolio"),
      initialLayout("metric"),
    ]) {
      const result = prepareBoardSetup(layout);
      expect(result.issues[0]).toMatch(/Reconnect/);
      expect(result.files).toBeUndefined();
    }
    const bad = connected();
    bad.dashboard.cards[2].options = { jmespath: "missing[" };
    expect(prepareBoardSetup(bad).files).toBeUndefined();
    bad.dashboard.cards[2].filename = bad.dashboard.filename;
    expect(prepareBoardSetup(bad)).not.toHaveProperty("files");
    const unsafe = connected();
    unsafe.dashboard.sources[2].url =
      "https://data.public.org/metrics?api_key=sample";
    expect(prepareBoardSetup(unsafe)).not.toHaveProperty("files");
  });

  it("round-trips repeated instances, names, polarity, and paths into the copied files", () => {
    const layout = connected();
    layout.output_dir = "assets/my cards";
    layout.dashboard.cards[0].filename = "projects/one";
    layout.dashboard.cards[2].label = 'Count <&"';
    const { files, issues } = prepareBoardSetup(layout);
    expect(issues).toEqual([]);
    if (!files) throw new Error("missing files");
    const config = parseConfig({ yaml: files.configYml });
    expect(config.dashboard).toEqual(layout.dashboard);
    expect(planDashboard(config)).toEqual(planLayout(layout));
    expect(files.paths).toHaveLength(10);
    expect(files.configYml).not.toMatch(
      /bindings|github_token|committer_token|plugins:/,
    );
    const workflow = parse(files.workflowYml);
    expect(workflow.permissions.contents).toBe("write");
    const [checkout, action] = workflow.jobs["profile-bits"].steps;
    expect(checkout.uses).toMatch(/^actions\/checkout@[a-f0-9]{40}$/);
    expect(checkout.with["persist-credentials"]).toBe(false);
    expect(action.uses).toBe(EXPORT_ACTION_USES);
    expect(action.with.config).toBe(EXPORT_CONFIG_PATH);
    expect(action.with.output_action).toBe("commit");
    expect(action.with).not.toHaveProperty("user");
    for (const key of Object.keys(action.with))
      expect(THIN_ACTION_INPUT_NAMES).toContain(key);
    expect(files.workflowYml).toContain("Before enabling the workflow");
    expect(files.workflowYml).not.toContain("schedule:");
    for (const path of files.paths) {
      const encoded = path.split("/").map(encodeURIComponent).join("/");
      expect(files.cardsMd + files.readmeMd).toContain("./" + encoded);
    }
    expect(files.readmeMd).toContain('width="968"');
    expect(files.cardsMd.match(/<picture>/g)).toHaveLength(4);
    expect(files.readmeMd).toContain("Count &lt;&amp;&quot;");
    expect(files.cardsMd).toContain("octocat/Spoon-Knife");
    expect(files.readmeMd).not.toContain("data.public.org");
    expect(files.secrets).toEqual([]);
  });

  it("retains numeric and punctuated identities and only adds selected secret references", () => {
    const sources = [
      { id: "chess", plugin: "chess", user: "my_player" },
      { id: "steam", plugin: "steam", user: "76561198000000001" },
      { id: "spotify", plugin: "spotify" },
      { id: "coding", plugin: "wakatime" },
      { id: "package", plugin: "npm", package: "@scope/project" },
      { id: "blog", plugin: "rss", url: "https://public.org/feed.xml" },
    ];
    const widgets = [
      "ratings",
      "recent",
      "top",
      "coding",
      "npm-downloads",
      "latest",
    ];
    const cards = sources.map(({ id }, y) => ({
      id,
      widget: widgets[y],
      filename: id,
      source: id,
      x: 0,
      y,
      w: 2,
      h: 1,
    }));
    const layout = parseLayout({
      ...initialLayout("metric"),
      dashboard: { filename: "all", columns: 2, sources, cards },
      bindings: Object.fromEntries(sources.map((s) => [s.id, "remote"])),
    });
    const { files, issues } = prepareBoardSetup(layout, {
      output_action: "pull-request",
      workflow_trigger: "daily",
      dry_run: true,
    });
    expect(issues).toEqual([]);
    if (!files) throw new Error("missing files");
    const plan = planDashboard(parseConfig({ yaml: files.configYml }));
    expect(plan.cards.map((c) => c.source)).toEqual(sources);
    expect(plan.cards[5].config.plugins.rss?.widgets.feed.url).toBe(
      sources[5].url,
    );
    expect(files.paths).toHaveLength(7);
    expect(files.paths).not.toContain("profile-bits/feed.png");
    expect(files.secrets.sort()).toEqual([
      "SPOTIFY_CLIENT_ID",
      "SPOTIFY_CLIENT_SECRET",
      "SPOTIFY_TOKEN",
      "STEAM_TOKEN",
      "WAKATIME_TOKEN",
    ]);
    expect(parse(files.workflowYml).permissions).toEqual({ contents: "read" });
    expect(files.workflowYml).toContain("schedule:");
    expect(files.workflowYml).not.toMatch(
      /my_player|76561198000000001|public.org/,
    );
  });

  it.each(["pinned", "stars"] as const)(
    "describes the %s ranking in standalone and dashboard alternatives",
    (source) => {
      const standalone = prepareRepositoryExport({
        user: "example",
        format: "svg",
        theme: "dark",
        output_pair: true,
        enabled: ["top-repos"],
        options: { "top-repos": { source } },
      });
      if (!standalone.files) throw new Error("missing standalone output");
      const markdown = exportWidgetReadme(
        standalone.files.outputPlan,
        standalone.files.outputDir,
      );
      const card: DashboardCard = {
        id: "ranking",
        widget: "top-repos",
        source: "account",
        filename: "projects",
        x: 0,
        y: 0,
        w: 2,
        h: 1,
        options: { source },
      };
      const board = prepareBoardSetup(
        parseLayout({
          ...initialLayout("metric"),
          bindings: { account: "remote" },
          dashboard: {
            filename: "all",
            columns: 2,
            sources: [{ id: "account", plugin: "github", user: "example" }],
            cards: [card],
          },
        }),
      );
      for (const text of [
        markdown,
        board.files?.readmeMd,
        board.files?.cardsMd,
      ]) {
        expect(text).toMatch(
          source === "pinned"
            ? /Pinned GitHub repositories/
            : /Top GitHub repositories by stars/,
        );
        expect(text).not.toMatch(source === "pinned" ? /by stars/ : /Pinned/);
      }
    },
  );

  it("keeps file operations available in image mode and offers complete exports only for connected sources", () => {
    const render = (layout = initialLayout("metric"), repository = false) =>
      renderToStaticMarkup(
        createElement(BoardFiles, { layout, repository, onOpen: vi.fn() }),
      );
    const image = render();
    for (const label of ["Save layout", "Open layout", "Share template"])
      expect(image).toContain(label);
    expect(image).not.toContain("Copy workflow");
    expect(render(initialLayout("metric"), true)).toContain(
      "Replace local data",
    );
    const repo = render(connected(), true);
    expect(repo).toContain("Before enabling the workflow");
    for (const label of ["config", "workflow", "README"]) {
      expect(repo).toContain("Copy " + label);
      expect(repo).toContain("Download " + label);
    }
  });
});
