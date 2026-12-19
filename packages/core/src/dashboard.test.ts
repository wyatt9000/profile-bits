import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import {
  configDocument,
  type Dashboard,
  parseConfig,
  planDashboard,
} from "./index.js";

const yaml = readFileSync(
  new URL("../../../examples/portfolio.yml", import.meta.url),
  "utf8",
);
function document() {
  return parse(yaml) as {
    version: 1;
    dashboard: Dashboard;
    output_dir: string;
    format: string;
    output_pair: boolean;
    animated?: boolean;
    theme: string;
  };
}
function resolve(value: unknown) {
  return planDashboard(parseConfig({ yaml: stringify(value) }));
}
describe("four-card portfolio", () => {
  it("gives standalone adapters and downloads the same default for an empty filename", () => {
    const config = parseConfig({
      yaml: stringify({
        version: 1,
        plugins: {
          github: { widgets: { stats: { filename: "" } } },
          wakatime: { widgets: { coding: { filename: "  " } } },
        },
      }),
    });
    expect(config.plugins.github?.widgets?.stats?.filename).toBe("stats");
    expect(config.plugins.wakatime?.widgets?.coding?.filename).toBe("wakatime");
  });
  it("round-trips the editable source graph and one canonical output set", () => {
    const config = parseConfig({ yaml });
    const plan = planDashboard(config);
    expect(resolve(configDocument(config))).toEqual(plan);
    expect(plan).toMatchObject({ width: 968, height: 328, format: "png" });
    expect(plan.files.map((f) => f.filename)).toEqual([
      "portfolio.png",
      "portfolio-dark.png",
    ]);
    expect(plan.cards.map((c) => [c.card.id, c.rect.x, c.rect.y])).toEqual([
      ["hello", 0, 0],
      ["spoon", 488, 0],
      ["downloads", 0, 168],
      ["builds", 488, 168],
    ]);
    const [a, b, c, d] = plan.cards;
    expect(a.config.plugins.github?.widgets?.repo?.repo).toBe(
      "octocat/Hello-World",
    );
    expect(b.config.plugins.github?.widgets?.repo?.repo).toBe(
      "octocat/Spoon-Knife",
    );
    expect(c.source).toBe(d.source);
    expect(c.config.plugins.http?.widgets?.json?.jmespath).toBe("downloads");
    expect(d.config.plugins.http?.widgets?.json?.jmespath).toBe("builds");
    expect(d.files.map((f) => f.filename)).toEqual([
      "builds.png",
      "builds-dark.png",
    ]);
    expect(d.files[0]).toMatchObject({ width: 480, height: 160 });
    expect(d.config.dashboard).toBeUndefined();
  });
  it("moves independently of reading order, overrides a theme, resets and edits a shared source", () => {
    const doc = document();
    const [a, b, c, d] = doc.dashboard.cards;
    [a.x, b.x] = [b.x, a.x];
    c.theme = "dark";
    d.filename = "metrics/final.v1";
    const original = resolve(doc);
    expect(original.cards[0].card.id).toBe("hello");
    expect(original.cards[0].rect.x).toBe(488);
    expect(original.cards.map((i) => i.config.theme)).toEqual([
      "light",
      "light",
      "dark",
      "light",
    ]);
    doc.dashboard.sources[2].url = "https://data.example/new";
    delete c.theme;
    const edited = resolve(doc);
    expect(edited.cards.slice(0, 2)).toEqual(original.cards.slice(0, 2));
    expect(
      edited.cards
        .slice(2)
        .map((i) => i.config.plugins.http?.widgets?.json?.url),
    ).toEqual(["https://data.example/new", "https://data.example/new"]);
    expect(edited.cards[2].config.theme).toBe("light");
    expect(edited.cards[3].files[1].filename).toBe("metrics/final.v1-dark.png");
    expect(original.cards[2].source.url).toBe(
      "https://data.example/metrics.json",
    );
  });
  it("allows an explicit GitHub user and a repeated demo with different stems", () => {
    const doc = document();
    doc.dashboard.sources = [
      { id: "demo", plugin: "github" },
      { id: "account", plugin: "github", user: "hub-user" },
    ];
    doc.dashboard.cards = doc.dashboard.cards
      .slice(0, 3)
      .map(({ label: _, ...card }, i) => ({
        ...card,
        options: {},
        widget: i === 2 ? "stats" : "demo",
        source: i === 2 ? "account" : "demo",
      }));
    const { cards } = resolve(doc);
    expect(cards.map((c) => c.files[0].filename)).toEqual([
      "hello.png",
      "spoon.png",
      "downloads.png",
    ]);
    expect(cards[2].source.user).toBe("hub-user");
  });
  it("resolves only the requested feed instance", () => {
    const doc = document();
    doc.dashboard.sources = [
      { id: "news", plugin: "rss", url: "https://news.example/feed.xml" },
    ];
    doc.dashboard.cards = [
      {
        ...doc.dashboard.cards[0],
        source: "news",
        widget: "latest",
        options: {},
      },
    ];
    const plan = resolve(doc);
    expect(plan.cards).toHaveLength(1);
    expect(plan.cards[0].config.plugins.rss?.widgets.latest?.url).toBe(
      "https://news.example/feed.xml",
    );
  });
  it.each([
    ["duplicate instance", { id: "spoon" }],
    ["missing source", { source: "unknown" }],
    ["wrong plugin", { widget: "feed" }],
    ["overlap", { x: 2 }],
    ["outside", { w: 6 }],
    ["fraction", { y: 0.5 }],
    ["negative", { x: -1 }],
    ["excessive height", { h: 5000 }],
    ["case and pair", { filename: "SpOOn-DArK" }],
    ["composite", { filename: "portfolio" }],
    ["directory", { filename: "portfolio.png/sub" }],
    ["unknown option", { options: { silent: true } }],
    ["shadowed binding", { options: { repo: "hidden/target" } }],
    ["motion", { options: { animate: true } }],
    ["traversal", { filename: "safe/../escape" }],
    ["metadata", { filename: ".git/config" }],
    ["reserved", { filename: "aux" }],
    ["README", { filename: "Readme.md/data" }],
    ["absolute", { filename: "/file" }],
    ["double separator", { filename: "dir//file" }],
    ["Windows path", { filename: "C:\\file" }],
    ["embedded root", { filename: "profile-bits/test" }],
  ] as const)("rejects %s before acquisition", (_, edit) => {
    const doc = document();
    Object.assign(doc.dashboard.cards[0], edit);
    expect(() => resolve(doc)).toThrow();
  });
  it("rejects ambiguous top-level maps, aliases, credentialled URLs, unbounded canvases and motion overrides", () => {
    const doc = document();
    expect(() => resolve({ ...doc, plugins: {} })).toThrow(
      /dashboard or plugins/,
    );
    expect(() => parseConfig({ yaml, format: "gif" })).toThrow(/still/);
    expect(() => parseConfig({ yaml, animated: true })).toThrow(/still/);
    expect(() => resolve({ ...doc, output_dir: ".." })).toThrow();
    doc.dashboard.columns = 16;
    doc.dashboard.cards[3].y = 23;
    expect(() => resolve(doc)).toThrow(/canvas/);
    doc.dashboard.sources[2].url = "https://identity@data.example/metrics.json";
    expect(() => resolve(doc)).toThrow(/HTTPS/);
    expect(() =>
      parseConfig({
        yaml: yaml.replace(
          "id: metrics, plugin: http",
          "id: metrics, source: metrics, plugin: http",
        ),
      }),
    ).toThrow(/source/);
    expect(() =>
      parseConfig({
        yaml: yaml.replace(
          "id: metrics, plugin: http",
          "id: second, plugin: http",
        ),
      }),
    ).toThrow(/Duplicate/);
  });
});
