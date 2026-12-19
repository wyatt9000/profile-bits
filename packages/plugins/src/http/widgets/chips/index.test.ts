import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CHIPS_OPTION_DEFAULTS, type ChipsOptions } from "@profile-bits/core";
import {
  chipFixture,
  createHttpClient,
  expandChipsRequest,
  type HttpFetch,
  type HttpLookup,
  normalizeBadgeJson,
} from "@profile-bits/integrations";
import { DARK_THEME, fromJsx } from "@profile-bits/renderer";
import { readableInk } from "@profile-bits/themes";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  ChipsWidget,
  ChipsWidgetError,
  NO_CHIPS_DATA,
  readChipsBadges,
  renderChipsFromClient,
  renderChipsFromPayloads,
  renderChipsSvg,
} from "./index.js";

const PUBLIC_V4 = "93.184.216.34";

const CHIPS_OPTIONS = {
  ...CHIPS_OPTION_DEFAULTS,
  preset: "shieldcn",
  types: ["npm", "stars"],
  package: "react",
  repo: "vercel/next.js",
} satisfies ChipsOptions;

type TakumiNode = {
  type: string;
  text?: string;
  style?: Record<string, unknown>;
  children?: TakumiNode[];
};

function findNode(
  node: TakumiNode,
  predicate: (candidate: TakumiNode) => boolean,
): TakumiNode | undefined {
  if (predicate(node)) {
    return node;
  }
  for (const child of node.children ?? []) {
    const found = findNode(child, predicate);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

function assertBakedStillSvg(svg: string): void {
  expect(svg).toMatch(/<svg\b[^>]*\bwidth="480"/);
  expect(svg).toMatch(/<svg\b[^>]*\bheight="160"/);
  expect(svg).toMatch(/<svg\b[^>]*\bviewBox="0 0 480 160"/);
  expect(svg).not.toMatch(/<text[\s>]/i);
  expect(svg).not.toMatch(/<style[\s>]/i);
  expect(svg).not.toContain("@keyframes");
  expect(svg).not.toMatch(/<(animate|animateTransform|animateMotion|set)\b/i);
  expect(svg).not.toMatch(/<foreignObject[\s>]/i);
}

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

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function chipsUrl(type: ChipsOptions["types"][number]): string {
  return expandChipsRequest({
    preset: CHIPS_OPTIONS.preset,
    type,
    user: "vercel",
    repo: CHIPS_OPTIONS.repo,
    packageName: CHIPS_OPTIONS.package,
  }).url.href;
}

describe("chips widget", () => {
  it("reads raw badge JSON via normalize and leaves dump link/value", () => {
    const dump = {
      label: "npm",
      value: "19.0.0",
      link: "https://example.com",
    };
    const cached = { ...dump };
    const badges = readChipsBadges([dump]);
    expect(badges).toEqual([{ label: "npm", message: "19.0.0" }]);
    expect(badges[0]).not.toHaveProperty("color");
    expect(badges[0]).not.toHaveProperty("link");
    expect(badges[0]).not.toHaveProperty("value");
    expect(dump).toEqual(cached);
    expect(dump).toMatchObject({
      value: "19.0.0",
      link: "https://example.com",
    });
  });

  it("maps shields name/value dump to label/message/color for the template", () => {
    const dump = chipFixture("shields", "npm");
    expect(dump).toMatchObject({
      name: "npm",
      value: "v19.1.1",
      label: "npm",
      message: "v19.1.1",
      color: "blue",
    });
    expect(readChipsBadges([dump])).toEqual([
      { label: "npm", message: "v19.1.1", color: "blue" },
    ]);
    expect(dump).toMatchObject({ name: "npm", value: "v19.1.1" });
  });

  it("renders fixture payloads without fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const payloads = [
      chipFixture("shieldcn", "npm"),
      chipFixture("shields", "stars"),
    ];
    const fromPayloads = await renderChipsFromPayloads({ payloads });
    const fromSvg = await renderChipsSvg({
      badges: payloads.map((payload) => normalizeBadgeJson(payload)),
    });
    assertBakedStillSvg(fromPayloads);
    assertBakedStillSvg(fromSvg);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("uses readableInk on Chip message halves", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const lightFill = "#ffff00";
    const node = (await fromJsx(
      createElement(ChipsWidget, {
        theme: "dark",
        badges: [
          { label: "npm", message: "ok" },
          { label: "ci", message: "passing", color: lightFill },
        ],
      }),
    )) as TakumiNode;
    const accentHalf = findNode(node, (candidate) => candidate.text === "ok");
    const lightHalf = findNode(
      node,
      (candidate) => candidate.text === "passing",
    );
    expect(accentHalf?.style).toMatchObject({
      color: readableInk(DARK_THEME.accent),
      backgroundColor: DARK_THEME.accent,
    });
    expect(accentHalf?.style?.color).not.toBe("#ffffff");
    expect(lightHalf?.style).toMatchObject({
      color: readableInk(lightFill),
      backgroundColor: lightFill,
    });
    expect(lightHalf?.style?.color).toBe("#000000");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("renders No data for empty badges", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const node = (await fromJsx(
      createElement(ChipsWidget, { badges: [] }),
    )) as TakumiNode;
    expect(collectTexts(node)).toContain(NO_CHIPS_DATA);
    const svg = await renderChipsSvg({ badges: [] });
    assertBakedStillSvg(svg);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("fails the widget on missing message", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    await expect(
      renderChipsFromPayloads({ payloads: [{ label: "x" }] }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof ChipsWidgetError && error.outcome === "fail_widget",
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("fails the entire widget when one type 404s", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const npmUrl = chipsUrl("npm");
    const starsUrl = chipsUrl("stars");
    const fetch = vi.fn<HttpFetch>(async (url) => {
      if (url === starsUrl) {
        return jsonResponse({ error: true }, 404);
      }
      if (url === npmUrl) {
        return jsonResponse(chipFixture("shieldcn", "npm"));
      }
      throw new Error(`unexpected url ${url}`);
    });
    const lookup = vi.fn<HttpLookup>(async () => [
      { address: PUBLIC_V4, family: 4 },
    ]);
    const client = createHttpClient({ fetch, lookup });
    await expect(
      renderChipsFromClient(client, CHIPS_OPTIONS, { user: "vercel" }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof ChipsWidgetError && error.outcome === "fail_widget",
    );
    expect(fetch).toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("renders distinct light and dark SVGs from ctx.theme", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const npmUrl = chipsUrl("npm");
    const starsUrl = chipsUrl("stars");
    const fetch = vi.fn<HttpFetch>(async (url) => {
      if (url === npmUrl) {
        return jsonResponse(chipFixture("shieldcn", "npm"));
      }
      if (url === starsUrl) {
        return jsonResponse(chipFixture("shieldcn", "stars"));
      }
      throw new Error(`unexpected url ${url}`);
    });
    const lookup = vi.fn<HttpLookup>(async () => [
      { address: PUBLIC_V4, family: 4 },
    ]);
    const client = createHttpClient({ fetch, lookup });
    const light = await renderChipsFromClient(client, CHIPS_OPTIONS, {
      user: "vercel",
      theme: "light",
    });
    const dark = await renderChipsFromClient(client, CHIPS_OPTIONS, {
      user: "vercel",
      theme: "dark",
    });
    assertBakedStillSvg(light);
    assertBakedStillSvg(dark);
    expect(light).not.toEqual(dark);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("ignores dump link as chrome and uses label/message/accent", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const dump = chipFixture("shieldcn", "npm");
    expect(dump).toMatchObject({
      value: "19.1.1",
      link: "https://www.npmjs.com/package/react",
    });
    const node = (await fromJsx(
      createElement(ChipsWidget, {
        theme: "dark",
        badges: readChipsBadges([dump]),
      }),
    )) as TakumiNode;
    const texts = collectTexts(node);
    expect(texts).toContain("npm");
    expect(texts).toContain("19.1.1");
    expect(texts.join(" ")).not.toContain("https://");
    const messageHalf = findNode(
      node,
      (candidate) => candidate.text === "19.1.1",
    );
    expect(messageHalf?.style).toMatchObject({
      color: readableInk(DARK_THEME.accent),
      backgroundColor: DARK_THEME.accent,
    });
    expect(dump.link).toBe("https://www.npmjs.com/package/react");
    expect(dump.value).toBe("19.1.1");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("keeps the template on label/message/color without fetch or Stat", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const widgetSource = readFileSync(join(here, "widget.tsx"), "utf8");
    const indexSource = readFileSync(join(here, "index.ts"), "utf8");
    expect(widgetSource).toContain("label={badge.label}");
    expect(widgetSource).toContain("message={badge.message}");
    expect(widgetSource).toContain("badge.color");
    expect(widgetSource).not.toContain("badge.link");
    expect(widgetSource).not.toContain("badge.href");
    expect(widgetSource).not.toContain("badge.value");
    expect(widgetSource).not.toContain("badge.name");
    expect(widgetSource).not.toContain("Stat");
    expect(widgetSource).not.toMatch(/\bfetch\b/);
    expect(indexSource).toContain("normalizeBadgeJson");
    expect(indexSource).toContain("readChipsBadges");
    expect(indexSource).not.toMatch(/plugin_[a-z]+_[a-z]+_/);
    expect(indexSource).not.toMatch(/\bplaywright\b/i);
  });
});
