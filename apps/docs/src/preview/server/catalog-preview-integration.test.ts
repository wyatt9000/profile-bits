import { parseRssXml } from "@profile-bits/integrations";
import { afterEach, expect, it, vi } from "vitest";
import {
  ANIMATED,
  PAIRED_STILL,
} from "../../../../../scripts/smoke-action-fixtures.mts";
import { prepareRepositoryExport } from "../../codegen/readiness";
import { exportWidgetReadme } from "../../codegen/readme-mode";
import { PREVIEW_WIDGET_IDS, pluginForWidget } from "../types";
import { renderPreview } from "./render-preview";

afterEach(() => {
  vi.restoreAllMocks();
});

it.each(PREVIEW_WIDGET_IDS)(
  "renders the registered %s fixture through the docs preview server",
  async (widget) => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(
        new Error("Fixtures render without a network request"),
      );
    const preview = await renderPreview(
      {
        scope: "widget",
        plugin: pluginForWidget(widget),
        widget,
        format: "png",
        theme: "dark",
        user: "octocat",
        output_pair: false,
        options: {},
      },
      { readToken: () => "", readHttpLive: () => false },
    );
    expect(preview.provenance).toBe("fixture");
    expect(preview.files).toHaveLength(1);
    const file = preview.files[0];
    expect(file).toMatchObject({ id: widget, mime: "image/png" });
    for (const encoded of [file?.bytesBase64, file?.layoutBytesBase64]) {
      if (!encoded) throw new Error(`Missing PNG for ${widget}`);
      const png = Uint8Array.from(atob(encoded), (value) =>
        value.charCodeAt(0),
      );
      const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
      expect(header.getUint32(0)).toBe(0x89504e47);
      expect(header.getUint32(16)).toBe(480);
      expect(header.getUint32(20)).toBe(160);
    }
    expect(fetch).not.toHaveBeenCalled();
  },
  20_000,
);

it.each([
  { content: "", summary: "No feed items" },
  {
    content:
      "<item><title>News from the requested source</title><link>https://example.org/news</link></item>",
    summary: "Feed articles: News from the requested source",
  },
])(
  "renders the parsed feed and preserves live provenance: $summary",
  async ({ content, summary }) => {
    const fetchFeed = vi.fn(async () =>
      parseRssXml(`<rss version="2.0"><channel>
    <title>Source</title><link>https://example.org</link><description>News</description>
    ${content}
  </channel></rss>`),
    );
    const result = await renderPreview(
      {
        scope: "plugin",
        plugin: "rss",
        enabled: ["feed"],
        options: { feed: { url: "https://example.org/rss.xml" } },
        format: "svg",
        theme: "light",
        output_pair: false,
        user: "",
      },
      { createRssClient: () => ({ fetchFeed }), includeLayout: false },
    );
    expect(fetchFeed).toHaveBeenCalledWith("https://example.org/rss.xml");
    expect(result.provenance).toBe("live");
    expect(result.files).toHaveLength(1);
    expect(result.files[0]).toMatchObject({
      filename: "feed.svg",
      summary,
      source: "live",
    });
    expect(result.files[0]?.bytesBase64).toBeTruthy();
  },
);

it("describes the displayed language percentage, respecting the row limit", async () => {
  const preview = await renderPreview(
    {
      scope: "widget",
      plugin: "github",
      widget: "languages",
      format: "svg",
      theme: "dark",
      user: "",
      output_pair: false,
      options: { languages: { limit: 1 } },
    },
    { fixturesOnly: true, includeLayout: false },
  );
  expect(preview.files[0]?.summary).toMatch(
    /^Languages: [^;]+ \d+(?:\.\d+)?%$/,
  );
});

it.each([
  { format: "png", pair: true, animated: false, fixture: PAIRED_STILL },
  { format: "gif", pair: false, animated: true, fixture: ANIMATED },
] as const)(
  "matches the source Action smoke fixture for $format",
  async ({ format, pair, animated, fixture }) => {
    const globals = {
      user: "",
      format,
      theme: "dark",
      output_pair: pair,
    } as const;
    const exportResult = prepareRepositoryExport({
      ...globals,
      plugin: "github",
      enabled: ["demo"],
      animated,
    });
    expect(exportResult.issues).toEqual([]);
    const files = exportResult.files;
    expect(files?.outputFiles).toEqual(fixture.files);
    if (!files) throw new Error("No repository export");
    const readme = exportWidgetReadme(files.outputPlan, files.outputDir);
    for (const name of fixture.files)
      expect(readme).toContain(`./${files.outputDir}/${name}`);
    const preview = await renderPreview(
      {
        ...globals,
        user: "octocat",
        plugin: "github",
        widget: "demo",
        scope: "widget",
        options: { animated },
      },
      { fixturesOnly: true },
    );
    expect(preview.files.map(({ filename }) => filename)).toEqual(
      fixture.files,
    );
  },
);

it.each([
  { format: "apng", ext: "png", animated: true },
  { format: "webp", ext: "webp", animated: true },
  { format: "webp", ext: "webp", animated: false },
  { format: "ico", ext: "ico", animated: false },
] as const)(
  "emits real $format bytes (animated=$animated)",
  async ({ format, ext, animated }) => {
    const preview = await renderPreview(
      {
        scope: "widget",
        plugin: "github",
        widget: "demo",
        theme: "dark",
        user: "octocat",
        output_pair: false,
        format,
        options: { animated, demo: { animate: animated } },
      },
      { fixturesOnly: true, includeLayout: false },
    );
    const [file] = preview.files;
    if (!file) throw new Error("Missing baked artifact");
    expect(file).toMatchObject({
      filename: `demo.${ext}`,
      animated,
      source: "fixture",
    });
    const bytes = Buffer.from(file.bytesBase64, "base64");
    if (format === "ico") {
      expect(bytes.readUInt32LE(0)).toBe(0x00010000);
      expect([...bytes.subarray(6, 8)]).toEqual([240, 80]);
      expect(file).toMatchObject({ width: 240, height: 80 });
    } else if (format === "apng") {
      expect(file.mime).toBe("image/png");
      expect(bytes.readUInt32BE(0)).toBe(0x89504e47);
      expect(bytes.includes("acTL")).toBe(true);
    } else {
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
      expect(bytes.includes("ANIM")).toBe(animated);
    }
    if (animated)
      expect(
        Buffer.from(file.layoutBytesBase64 ?? "", "base64").readUInt32BE(0),
      ).toBe(0x89504e47);
    else expect(file.layoutBytesBase64).toBeUndefined();
  },
  20_000,
);
