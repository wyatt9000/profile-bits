import { readFileSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ActionInputsSchema,
  parseConfig,
  planDashboard,
} from "@profile-bits/core";
import {
  type GithubClient,
  type GithubWidgetPayload,
  type HttpFetch,
  parseRssXml,
} from "@profile-bits/integrations";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type RenderWidget,
  runEngine,
  type WriteWidgetFiles,
} from "./engine.ts";
import { runMain } from "./main.ts";
import { createNoopOutputPorts } from "./output.ts";
import { createRenderWidgetFromClients } from "./render.ts";
import { createFeedRenderWidget } from "./render-feed.ts";
import { createHttpRenderWidget } from "./render-http.ts";

const portfolio = readFileSync(
  new URL("../../../examples/portfolio.yml", import.meta.url),
  "utf8",
);
const inputs = ActionInputsSchema.parse({
  output_action: "none",
  github_token: "fixture",
  user: "different-owner",
});
const capabilities = {
  canPrivate: false,
  canContributions: false,
  canGist: false,
};
const workspaces: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const path of workspaces.splice(0))
    await rm(path, { recursive: true, force: true });
});

function fixtureGithub() {
  const probeCapabilities = vi.fn<GithubClient["probeCapabilities"]>(
    async () => capabilities,
  );
  const loadPayload = vi.fn<GithubClient["loadPayload"]>(
    async ({ repo, user }) =>
      ({
        user: { login: user, followers: 0 },
        repositories: [],
        repositoryIds: [],
        languages: [],
        repository: {
          fullName: repo,
          name: repo?.split("/")[1],
          stargazersCount: 0,
        },
      }) as unknown as GithubWidgetPayload,
  );
  const github: GithubClient = {
    capabilities,
    probeCapabilities,
    loadPayload,
    fetchPayload: loadPayload,
    tokenClass: "actions_installation",
  };
  return { github, probeCapabilities, loadPayload };
}

function guards() {
  const writeFiles = vi.fn<WriteWidgetFiles>((files) =>
    files.map((f) => f.path),
  );
  const output = createNoopOutputPorts();
  vi.spyOn(output, "commitWidgets");
  vi.spyOn(output, "gistWidgets");
  const assertNoDelivery = () => {
    expect(writeFiles).not.toHaveBeenCalled();
    expect(output.commitWidgets).not.toHaveBeenCalled();
    expect(output.gistWidgets).not.toHaveBeenCalled();
  };
  return { writeFiles, output, assertNoDelivery };
}

function dashboard(sources: object[], cards: object[], root: object = {}) {
  return JSON.stringify({
    version: 1,
    ...root,
    dashboard: {
      filename: "overview",
      columns: 2,
      sources,
      cards: cards.map((card, y) => ({
        id: "card-" + y,
        filename: "card-" + y,
        x: 0,
        y,
        w: 2,
        h: 1,
        ...card,
      })),
    },
  });
}

describe("dashboard generation", () => {
  it.each(["png", "svg"])(
    "renders the portfolio as ten planned %s files from three provider requests",
    async (format) => {
      const yaml = portfolio.replace("format: png", "format: " + format);
      const cwd = await mkdtemp(join(tmpdir(), "profile-bits dashboard "));
      workspaces.push(cwd);
      const { github, probeCapabilities, loadPayload } = fixtureGithub();
      const createGithubClient = vi.fn(() => github);
      let payload: Record<string, number | boolean> = {
        downloads: 0,
        builds: false,
      };
      const httpFetch = vi.fn<HttpFetch>(
        async () =>
          new Response(JSON.stringify(payload), {
            headers: { "content-type": "application/json" },
          }),
      );
      const run = () =>
        runMain({
          cwd,
          env: {},
          inputs: {
            github_token: "fixture",
            output_action: "none",
            user: "different-owner",
          },
          fs: { existsSync: () => true, readFileSync: () => yaml },
          clientFactories: { createGithubClient },
          httpFetch,
          httpLookup: async () => [{ address: "93.184.216.34", family: 4 }],
        });
      const plan = planDashboard(parseConfig({ yaml }));
      const expected = [
        ...plan.cards.flatMap((entry) => entry.files),
        ...plan.files,
      ];
      const result = await run();
      expect(result.files).toEqual(
        expected.map((file) => "profile-bits/" + file.filename),
      );
      expect(result.files).toHaveLength(10);
      expect(result.did_commit).toBe(false);
      expect(createGithubClient).toHaveBeenCalledOnce();
      expect(probeCapabilities).toHaveBeenCalledExactlyOnceWith("octocat");
      expect(
        loadPayload.mock.calls.map(([request]) => [request.user, request.repo]),
      ).toEqual([
        ["octocat", "octocat/Hello-World"],
        ["octocat", "octocat/Spoon-Knife"],
      ]);
      expect(httpFetch).toHaveBeenCalledOnce();
      const read = () =>
        Promise.all(result.files.map((file) => readFile(join(cwd, file))));
      const before = await read();
      for (const [i, { width, height }] of expected.entries()) {
        if (i % 2) expect(before[i].equals(before[i - 1])).toBe(false);
        if (format === "png") {
          expect(before[i].subarray(1, 4).toString()).toBe("PNG");
          expect([
            before[i].readUInt32BE(16),
            before[i].readUInt32BE(20),
          ]).toEqual([width, height]);
        } else {
          expect(before[i].toString()).toContain('width="' + width + '"');
          expect(before[i].toString()).toContain('height="' + height + '"');
        }
      }
      if (format === "svg") {
        expect(before[4].toString()).toMatch(/Downloads[^<]*0/);
        expect(before[6].toString()).toMatch(/Builds[^<]*false/);
        expect(before[8].toString()).toContain("octocat/Hello-World");
        expect(before[8].toString()).not.toContain("data.example");
      }
      payload = { downloads: 17 };
      await expect(run()).rejects.toThrow(/builds/);
      const after = await read();
      expect(after.every((bytes, i) => bytes.equals(before[i]))).toBe(true);
      expect(await readdir(cwd)).toEqual(["profile-bits"]);
    },
  );

  it("keeps A/B/A GitHub users and per-card themes independent while sharing snapshots", async () => {
    const { github, loadPayload, probeCapabilities } = fixtureGithub();
    const yaml = dashboard(
      [
        { id: "first", plugin: "github", user: "alpha" },
        { id: "second", plugin: "github", user: "beta" },
        { id: "alias", plugin: "github", user: "alpha" },
      ],
      [
        { source: "first", widget: "stats" },
        { source: "second", widget: "stats", theme: "light" },
        { source: "alias", widget: "stats" },
      ],
    );
    const renderWidget = vi.fn(createRenderWidgetFromClients({ github }));
    const { writeFiles } = guards();
    await runEngine(
      { inputs, yaml },
      {
        renderWidget,
        probeCapabilities: ({ inputs }) =>
          github.probeCapabilities(inputs.user),
        writeFiles,
      },
    );
    expect(probeCapabilities.mock.calls).toEqual([["alpha"], ["beta"]]);
    expect(loadPayload.mock.calls.map(([req]) => req.user)).toEqual([
      "alpha",
      "beta",
    ]);
    expect(
      renderWidget.mock.calls.map(([req]) => [
        req.instanceId,
        req.inputs.user,
        req.theme,
      ]),
    ).toEqual([
      ["card-0", "alpha", "dark"],
      ["card-1", "beta", "light"],
      ["card-2", "alpha", "dark"],
    ]);
    const [a, b, c] = writeFiles.mock.calls[0][0];
    expect(a.contents).toEqual(c.contents);
    expect(a.contents).not.toEqual(b.contents);
  });

  it("renders an explicit null but fails an absent metric before delivery", async () => {
    const yaml = dashboard(
      [
        {
          id: "metrics",
          plugin: "http",
          url: "https://data.example/metrics.json",
        },
      ],
      [
        {
          source: "metrics",
          widget: "json",
          label: "Count",
          options: { jmespath: "items[0].count" },
        },
      ],
    );
    const render = (payload: unknown) =>
      createHttpRenderWidget({ client: { fetchJson: async () => payload } });
    const { writeFiles } = guards();
    await runEngine(
      { inputs, yaml },
      { renderWidget: render({ items: [{ count: null }] }), writeFiles },
    );
    expect(
      new TextDecoder().decode(
        writeFiles.mock.calls[0][0][0].contents as Uint8Array,
      ),
    ).toMatch(/Count[^<]*null/);
    const deps = guards();
    await expect(
      runEngine(
        { inputs, yaml },
        { ...deps, renderWidget: render({ items: [{}] }) },
      ),
    ).rejects.toThrow(/card-0/);
    deps.assertNoDelivery();
  });

  it("does not schedule an implicit RSS companion or load a second dump for the pair", async () => {
    const url = "https://data.example/rss.xml";
    const yaml = dashboard(
      [{ id: "blog", plugin: "rss", url }],
      [{ source: "blog", widget: "latest" }],
      { output_pair: true },
    );
    const fetchFeed = vi.fn(async () =>
      parseRssXml(
        "<rss version='2.0'><channel><title>Latest</title></channel></rss>",
      ),
    );
    const renderWidget = vi.fn(
      createFeedRenderWidget({ client: { fetchFeed } }),
    );
    const result = await runEngine({ inputs, yaml }, { renderWidget });
    expect(result.files).toEqual([
      "profile-bits/card-0.svg",
      "profile-bits/card-0-dark.svg",
      "profile-bits/overview.svg",
      "profile-bits/overview-dark.svg",
    ]);
    expect(fetchFeed).toHaveBeenCalledExactlyOnceWith(url);
    expect(renderWidget.mock.calls.map(([req]) => req.id)).toEqual([
      "latest",
      "latest",
    ]);
  });

  it.each([
    "fail_widget",
    "skip_widget",
    "missing",
    "extra",
    "skipped",
    "wrong-id",
    "throw",
  ])(
    "rejects an incomplete last polarity (%s) before any publisher",
    async (failure) => {
      const deps = guards();
      let count = 0;
      const renderWidget: RenderWidget = ({ id, options }) => {
        const blob = {
          path: ("filename" in options ? options.filename : id) + ".png",
          contents: "synthetic",
        };
        if (++count === 8) {
          if (failure === "throw") throw new Error("private fixture");
          if (failure === "fail_widget" || failure === "skip_widget")
            return { id, outcome: failure };
          if (failure === "missing")
            return { id, outcome: "render", files: [] };
          if (failure === "extra")
            return { id, outcome: "render", files: [blob, blob] };
          if (failure === "skipped")
            return {
              id,
              outcome: "render",
              files: [blob],
              skipped: ["missing"],
            };
          return { id: "demo", outcome: "render", files: [blob] };
        }
        return { id, outcome: "render", files: [blob] };
      };
      await expect(
        runEngine(
          {
            inputs: { ...inputs, allow_skipped: true, output_action: "commit" },
            yaml: portfolio,
          },
          { ...deps, renderWidget },
        ),
      ).rejects.toThrow(/builds/);
      expect(count).toBe(8);
      deps.assertNoDelivery();
    },
  );

  it.each(["contributions", "stats"])(
    "preflights denied %s for the bound account before acquisition",
    async (widget) => {
      const yaml = dashboard(
        [{ id: "private", plugin: "github", user: "denied" }],
        [
          {
            source: "private",
            widget,
            options: widget === "stats" ? { include: ["contributions"] } : {},
          },
        ],
      );
      const deps = guards();
      const renderWidget = vi.fn<RenderWidget>();
      const probeCapabilities = vi.fn(() => capabilities);
      await expect(
        runEngine(
          { inputs, yaml },
          { ...deps, renderWidget, probeCapabilities },
        ),
      ).rejects.toThrow(/denied.*card-0/);
      expect(probeCapabilities).toHaveBeenCalledWith(
        expect.objectContaining({
          inputs: expect.objectContaining({ user: "denied" }),
        }),
      );
      expect(renderWidget).not.toHaveBeenCalled();
      deps.assertNoDelivery();
    },
  );

  it("identifies a failed probe without disclosing the upstream error", async () => {
    const deps = guards();
    const renderWidget = vi.fn<RenderWidget>();
    const probeCapabilities = () => {
      throw new Error("private fixture");
    };
    const run = runEngine(
      { inputs, yaml: portfolio },
      { ...deps, renderWidget, probeCapabilities },
    );
    await expect(run).rejects.toThrow(/hello/);
    await expect(run).rejects.not.toThrow(/private fixture/);
    expect(renderWidget).not.toHaveBeenCalled();
    deps.assertNoDelivery();
  });

  it("forbids live dashboard Gist updates and cross-origin HTTP token use before the first probe", async () => {
    const deps = guards();
    const probeCapabilities = vi.fn(() => capabilities);
    const renderWidget = vi.fn<RenderWidget>();
    await expect(
      runEngine(
        {
          inputs: {
            ...inputs,
            output_action: "gist",
            committer_gist: "abc123",
          },
          yaml: portfolio.replace("format: png", "format: svg"),
        },
        { ...deps, probeCapabilities, renderWidget },
      ),
    ).rejects.toThrow(/Dashboard publication/);
    const yaml = dashboard(
      ["a", "b"].map((id) => ({
        id,
        plugin: "http",
        url: "https://" + id + ".example/",
      })),
      ["a", "b"].map((source) => ({ source, widget: "json" })),
    );
    await expect(
      runEngine(
        { inputs: { ...inputs, http_token_env: "SECRET" }, yaml },
        { ...deps, probeCapabilities, renderWidget },
      ),
    ).rejects.toThrow(/one dashboard origin/);
    deps.assertNoDelivery();
    expect(renderWidget).not.toHaveBeenCalled();
    expect(probeCapabilities).not.toHaveBeenCalled();
  });

  it("preflights normalized standalone and flattened Gist collisions before acquisition", async () => {
    const deps = guards();
    const probeCapabilities = vi.fn(() => capabilities);
    const renderWidget = vi.fn<RenderWidget>();
    for (const output_action of ["none", "gist"] as const) {
      const yaml = [
        "version: 1",
        "plugins:",
        "  github:",
        "    widgets:",
        "      stats: { filename: profile-bits/total }",
        "      languages: { filename: " +
          (output_action === "gist" ? "two/TOTAL" : "total") +
          " }",
      ].join("\n");
      await expect(
        runEngine(
          {
            inputs: { ...inputs, output_action, committer_gist: "abc123" },
            yaml,
          },
          { ...deps, probeCapabilities, renderWidget },
        ),
      ).rejects.toThrow(/same output|conflict|output_dir/i);
    }
    expect(probeCapabilities).not.toHaveBeenCalled();
    expect(renderWidget).not.toHaveBeenCalled();
    deps.assertNoDelivery();
  });
});
