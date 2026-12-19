import { parseConfig } from "@profile-bits/core";
import { describe, expect, it } from "vitest";
import {
  EXPORT_FEED_SAMPLE_URL,
  type ExportWorkflowState,
} from "./export-workflow";
import { prepareRepositoryExport } from "./readiness";

const settings = {
  user: "",
  format: "svg",
  theme: "dark",
  output_pair: false,
} satisfies ExportWorkflowState;

describe("repository export readiness", () => {
  it("reports a missing repository instead of treating an omitted widget as ready", () => {
    const result = prepareRepositoryExport({
      ...settings,
      plugin: "github",
      enabled: ["repo"],
    });
    expect(result.issues).toContain(
      "Enter the GitHub repository as owner/name.",
    );
    expect(result.files?.outputPlan).toEqual([]);
  });

  it("labels an example feed and accepts a configured feed", () => {
    const state = {
      ...settings,
      plugin: "rss",
      enabled: ["feed"],
      output_pair: true,
    } as const;
    expect(prepareRepositoryExport(state).issues).not.toEqual([]);
    const result = prepareRepositoryExport({
      ...state,
      options: { feed: { url: "https://example.org/feed.xml" } },
    });
    expect(result.issues).toEqual([]);
    expect(
      result.files?.outputPlan.map(({ filename, polarity }) => [
        filename,
        polarity,
      ]),
    ).toEqual([
      ["feed.svg", "light"],
      ["feed-dark.svg", "dark"],
    ]);
  });

  it("accepts the required companion for latest-only exports with a supplied URL", () => {
    const url = "https://example.org/news.xml";
    const { files, issues } = prepareRepositoryExport({
      ...settings,
      plugin: "rss",
      enabled: ["latest"],
      latest_url: url,
    });

    expect(issues).toEqual([]);
    expect(
      parseConfig({ yaml: files?.configYml }).plugins.rss?.widgets,
    ).toEqual({
      feed: { filename: "feed", url, limit: 5, animate: false },
      latest: { filename: "latest", url, limit: 1, animate: false },
    });
    expect(
      files?.outputPlan.map(({ id, filename, polarity }) => [
        id,
        filename,
        polarity,
      ]),
    ).toEqual([
      ["feed", "feed.svg", "dark"],
      ["latest", "latest.svg", "dark"],
    ]);
  });

  it.each(["", "not a URL", "http://example.org/news.xml"])(
    "keeps latest-only export as a parseable example for %j",
    (latest_url) => {
      const { files, issues } = prepareRepositoryExport({
        ...settings,
        plugin: "rss",
        enabled: ["latest"],
        latest_url,
      });

      expect(issues).toEqual([
        expect.stringContaining("Latest article feed URL"),
      ]);
      const url = EXPORT_FEED_SAMPLE_URL;
      expect(
        parseConfig({ yaml: files?.configYml }).plugins.rss?.widgets,
      ).toEqual({
        feed: { filename: "feed", url, limit: 5, animate: false },
        latest: { filename: "latest", url, limit: 1, animate: false },
      });
    },
  );

  it("requires each source independently when both RSS widgets are selected", () => {
    const state = {
      ...settings,
      plugin: "rss",
      enabled: ["feed", "latest"],
    } as const;
    const latest_url = "https://example.org/latest.xml";
    const options = { feed: { url: "https://example.org/feed.xml" } };
    expect(prepareRepositoryExport({ ...state, latest_url }).issues).toEqual([
      expect.stringContaining("public RSS feed URL"),
    ]);
    expect(prepareRepositoryExport({ ...state, options }).issues).toEqual([
      expect.stringContaining("Latest article feed URL"),
    ]);
    expect(
      prepareRepositoryExport({ ...state, latest_url, options }).issues,
    ).toEqual([]);
  });

  it.each([
    { types: ["npm"], issue: "package name" },
    { types: ["stars"], issue: "repository" },
    { types: ["npm", "stars"], package: "react", issue: "repository" },
    { types: ["npm"], package: "invalid/package", issue: "package name" },
    { types: ["stars"], repo: "owner/repo/extra", issue: "repository" },
    { types: ["issues"], repo: "owner/..", issue: "repository" },
    { types: ["ci"], repo: "owner/repo", workflow: "..", issue: "workflow" },
  ] as const)(
    "marks incomplete chips $types as an example ($issue)",
    ({ issue, ...chips }) => {
      const result = prepareRepositoryExport({
        ...settings,
        plugin: "http",
        enabled: ["chips"],
        options: { chips },
      });
      expect(result.issues).toContainEqual(expect.stringContaining(issue));
      expect(result.files?.outputFiles).toEqual(["chips.svg"]);
    },
  );

  it("checks every chip independently against the effective widget selection", () => {
    const state = {
      ...settings,
      plugin: "http",
      enabled: ["chips"],
      options: { chips: { types: ["npm", "stars", "ci"] } },
    } as const;
    expect(prepareRepositoryExport(state).issues).toHaveLength(3);
    expect(
      prepareRepositoryExport({
        ...state,
        widgets: {
          chips: {
            ...state.options.chips,
            package: "@scope/widget",
            repo: "owner/repo",
            workflow: "checks.yml",
          },
        },
      }).issues,
    ).toEqual([]);
  });

  it.each([
    ["npm", "npm-downloads", "bad/package"],
    ["pypi", "pypi-project", "@example/pkg"],
    ["crates", "crates-crate", "a.b"],
  ] as const)(
    "flags an invalid or missing %s package",
    (plugin, widget, name) => {
      for (const value of ["", name]) {
        const result = prepareRepositoryExport({
          ...settings,
          plugin,
          enabled: [widget],
          package: value,
        });
        expect(result.issues).toContainEqual(
          expect.stringContaining("package name"),
        );
      }
    },
  );

  it("rejects an invalid GitHub account instead of silently switching to the repository owner", () => {
    const result = prepareRepositoryExport({
      ...settings,
      plugin: "github",
      enabled: ["stats"],
      user: "not_a_login",
    });
    expect(result.issues).toContainEqual(
      expect.stringContaining("GitHub user"),
    );
  });

  it("rejects colliding filenames across a selected pair and other widgets", () => {
    const result = prepareRepositoryExport({
      ...settings,
      plugin: "github",
      enabled: ["stats", "languages"],
      output_pair: true,
      options: {
        stats: { filename: "results" },
        languages: { filename: "results-dark" },
      },
    });
    expect(result.files).toBeUndefined();
    expect(result.issues).toContainEqual(
      expect.stringContaining("conflicting"),
    );
  });
});
