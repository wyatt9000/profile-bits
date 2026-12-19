import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fromJsx, renderSvg } from "@profile-bits/renderer";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { githubPreviewNode } from "../../preview.js";
import { githubDumpFromFixtures } from "../github-dump.fixture.js";
import { renderContributionsSvg } from "./render.js";
import { contributionsViewModel } from "./view-model.js";
import { ContributionsWidget, NO_CONTRIBUTION_DATA } from "./widget.js";

const dir = dirname(fileURLToPath(import.meta.url));

const SOURCE_FILES = ["widget.tsx", "view-model.ts", "render.ts"] as const;

type TakumiNode = {
  type: string;
  text?: string;
  children?: TakumiNode[];
};

function collectTexts(node: TakumiNode): string[] {
  const texts: string[] = [];
  if (typeof node.text === "string" && node.text.length > 0) {
    texts.push(node.text);
  }
  for (const child of node.children ?? []) {
    texts.push(...collectTexts(child));
  }
  return texts;
}

describe("contributions widget", () => {
  it("empty payload is an empty card, not a crash or invented 0", () => {
    expect(contributionsViewModel({}).empty).toBe(true);
    expect(NO_CONTRIBUTION_DATA).toBe("No contribution data");
  });

  it("round-trips the sparse fixture through native and docs preview without HTTP", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    vi.setSystemTime("2026-01-05T00:30:00.000Z");
    try {
      const payload = githubDumpFromFixtures();
      const preview = await githubPreviewNode({
        widget: "contributions",
        payload,
        canContributions: true,
        asOf: "2026-01-12",
      });
      vi.setSystemTime("2026-01-12T00:30:00.000Z");
      const svg = await renderContributionsSvg({
        payload,
        canContributions: true,
      });
      expect(svg).toMatch(/<svg\b/);
      expect(svg).toMatch(/width="480"/);
      expect(svg).toMatch(/height="160"/);
      expect(collectTexts(preview as TakumiNode)).toEqual(
        expect.arrayContaining([
          "octocat",
          "1.6k",
          "Streak as of 2026-01-12 UTC",
          "0 days",
          "2 days",
          "Dot = contribution",
          "● 2026-01-04",
          "● 2026-01-05",
          "2026-01-11",
        ]),
      );
      expect(await renderSvg(preview)).toBe(svg);
      expect(svg).not.toMatch(/<style\b|@keyframes|<animate\b|foreignObject/i);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      fetchSpy.mockRestore();
    }
  });

  it("renders a full 53-week calendar on the fixed canvas", async () => {
    const weeks = Array.from({ length: 53 }, (_, week) => ({
      contributionDays: Array.from({ length: 7 }, (_, weekday) => ({
        date: new Date(Date.UTC(2025, 0, 5 + week * 7 + weekday))
          .toISOString()
          .slice(0, 10),
        weekday,
        contributionCount: Number(weekday === 1),
      })),
    }));
    const svg = await renderContributionsSvg({
      canContributions: true,
      payload: {
        user: { login: "octocat" },
        calendar: { totalContributions: 53, weeks },
      },
    });
    expect(svg).toMatch(/^<svg\b[^>]*width="480"[^>]*height="160"/);
    // Takumi emits each 6px rounded cell as a path starting at its top edge,
    // 2px to the right of the cell's left edge.
    const cells = Array.from(
      svg.matchAll(/<path d="M([\d.]+) ([\d.]+)h2c[^"]*v2c/g),
      ([, x, y]) => ({ left: Number(x) - 2, top: Number(y) }),
    );
    expect(cells).toHaveLength(53 * 7);
    expect(new Set(cells.map(({ left }) => left)).size).toBe(53);
    expect(new Set(cells.map(({ top }) => top)).size).toBe(7);
    for (const { left, top } of cells) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + 6).toBeLessThanOrEqual(480);
      expect(top).toBeGreaterThanOrEqual(0);
    }
    const dots = [...svg.matchAll(/<path d="M[\d.]+ [\d.]+c[^"]*1\.5 1\.5s/g)];
    expect(dots).toHaveLength(53);
    const bottom = Math.max(...cells.map(({ top }) => top + 6));
    const lastBaseline = Math.max(
      ...Array.from(svg.matchAll(/<use\b[^>]* y="([\d.]+)"/g), ([, y]) =>
        Number(y),
      ),
    );
    expect(lastBaseline).toBeGreaterThan(bottom);
    expect(lastBaseline + 4).toBeLessThan(160);
  });

  it("renders empty copy without HTTP and does not invent 0", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const model = contributionsViewModel({});
    const node = (await fromJsx(
      createElement(ContributionsWidget, model),
    )) as TakumiNode;
    const svg = await renderContributionsSvg({ payload: {} });
    expect(svg).toMatch(/<svg\b/);
    expect(collectTexts(node)).toEqual([NO_CONTRIBUTION_DATA]);
    expect(svg).not.toContain(">0</");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("renders a dump with extra keys without HTTP", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const svg = await renderContributionsSvg({
      canContributions: true,
      payload: githubDumpFromFixtures({ extraCard: { unused: true } }),
    });
    expect(svg).toMatch(/<svg\b/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("masks supplied calendar and totals in both preview and renderer without permission", async () => {
    const payload = githubDumpFromFixtures();
    for (const canContributions of [false, undefined]) {
      const permission =
        canContributions === undefined ? {} : { canContributions };
      const preview = await githubPreviewNode({
        widget: "contributions",
        payload,
        ...permission,
      });
      expect(collectTexts(preview as TakumiNode)).toEqual([
        NO_CONTRIBUTION_DATA,
      ]);
      const svg = await renderContributionsSvg({ payload, ...permission });
      expect(svg).toContain(NO_CONTRIBUTION_DATA);
      expect(svg).not.toMatch(/1\.6k|octocat|2026-01-04/);
      expect(svg).toBe(await renderSvg(preview));
    }
  });

  it("uses Heatmap and the github dump, never HTTP or REST /languages", () => {
    for (const relative of SOURCE_FILES) {
      const text = readFileSync(join(dir, relative), "utf8");
      expect(text, relative).not.toMatch(/\bfetch\s*\(/);
      expect(text, relative).not.toContain("/repos/{owner}/{repo}/languages");
      expect(text, relative).not.toMatch(/https?:\/\/api\.github\.com/);
    }
    const widget = readFileSync(join(dir, "widget.tsx"), "utf8");
    expect(widget).toContain("Heatmap");
    expect(widget).not.toContain('from "@profile-bits/integrations"');
    expect(widget).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});
