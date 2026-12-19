import { BIT_EXPORTS } from "@profile-bits/bits/names";
import {
  FIRST_PARTY_PLUGIN_IDS,
  FIRST_PARTY_WIDGET_IDS,
  type PluginIdentity,
  planLayout,
  sampleSource,
  WIDGET_INTEGRATIONS,
  widgetOutputFile,
} from "@profile-bits/core";
import { renderComposite, resolveWidgetTheme } from "@profile-bits/renderer";
import {
  contrastRatio,
  paletteContrastReport,
  readableInk,
} from "@profile-bits/themes";
import { expect, it, vi } from "vitest";
import { BIT_SAMPLE_IDS } from "../../generate/bit-samples";
import {
  PREVIEW_BIT_IDS,
  type PreviewFile,
  type PreviewPluginId,
  type PreviewWidgetId,
  widgetsForPlugin,
} from "../types";
import { renderPreview } from "./render-preview";

const host = {
  fixturesOnly: true,
  now: () => new Date("2026-01-11T00:00:00Z"),
};
const shared = {
  options: {},
  theme: "dark",
  output_pair: true,
  user: "octocat",
} as const;

it("agrees with the actual packs, widget schemas, integration unions and bit exports", async () => {
  const found: string[] = [];
  for (const plugin of FIRST_PARTY_PLUGIN_IDS) {
    // Import pack implementations independently of the docs' schema projection.
    const pack = (
      await import(`../../../../../packages/plugins/src/${plugin}/plugin.ts`)
    )[`${plugin}Plugin`] as PluginIdentity & { bitsUsed: readonly string[] };
    const widgets = widgetsForPlugin(plugin);
    expect(pack.id).toEqual(plugin);
    expect(pack.widgets.toSorted()).toEqual(widgets.toSorted());
    expect(pack.integrations.toSorted()).toEqual(
      [...new Set(widgets.flatMap((id) => WIDGET_INTEGRATIONS[id]))].sort(),
    );
    expect(BIT_EXPORTS).toEqual(expect.arrayContaining([...pack.bitsUsed]));
    found.push(...pack.widgets);
  }
  expect(found.sort()).toEqual(FIRST_PARTY_WIDGET_IDS.toSorted());
  expect(PREVIEW_BIT_IDS).toEqual(BIT_EXPORTS);
  expect(BIT_SAMPLE_IDS).toEqual(BIT_EXPORTS);
});

function assertPng(bytes: Buffer, width = 480, height = 160) {
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
    width,
    height,
  ]);
}

function assertArtwork(file: PreviewFile) {
  expect(file).toMatchObject({
    source: "fixture",
    width: 480,
    height: 160,
    animated: false,
  });
  expect(file.summary).toMatch(/\S/);
  const svg = Buffer.from(file.bytesBase64, "base64").toString();
  expect(svg).toContain('viewBox="0 0 480 160"');
  expect(svg).toMatch(/<title>[^<]+<\/title><desc>[^<]+<\/desc>/);
  expect(svg).not.toMatch(
    /Image card|█|<text\b|<foreignObject|<script|href="https?:/i,
  );
  // The theme supplies one background rect. Metadata alone must never pass.
  expect(
    svg.match(/<(?:rect|path|circle|use|image)\b/g)?.length ?? 0,
  ).toBeGreaterThan(1);
  const outside = [...svg.matchAll(/<use [^>]* x="([-\d.]+)" y="([-\d.]+)"/g)]
    .map(([, x, y]) => [Number(x), Number(y)])
    .filter(([x, y]) => x < 0 || x >= 480 || y <= 0 || y >= 160);
  expect(outside, file.filename).toEqual([]);
  assertPng(Buffer.from(file.layoutBytesBase64 ?? "", "base64"));
  return svg;
}

function mixedPlan(
  plugin: PreviewPluginId,
  widget: PreviewWidgetId,
  format: "png" | "svg",
) {
  const other =
    plugin === "github"
      ? sampleSource("rss", "feed", "secondary")
      : sampleSource("github", "stats", "secondary");
  const frame = { y: 0, w: 2, h: 1 };
  return planLayout({
    version: 1,
    format,
    theme: "dark",
    output_pair: true,
    output_dir: "profile-bits",
    bindings: { primary: "sample", secondary: "sample" },
    dashboard: {
      filename: "board",
      columns: 4,
      sources: [sampleSource(plugin, widget, "primary"), other],
      cards: [
        {
          id: "one",
          source: "primary",
          filename: "one",
          widget,
          ...frame,
          x: 0,
          options:
            widget === "chips" ? { preset: "shieldcn", types: ["stars"] } : {},
        },
        {
          id: "two",
          source: "secondary",
          filename: "two",
          widget: plugin === "github" ? "feed" : "stats",
          ...frame,
          x: 2,
        },
      ],
    },
  });
}

it.each(["svg", "png"] as const)(
  "renders every registered %s standalone and beside another pack, offline",
  async (format) => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Fixture requested the network"));
    try {
      const cards = new Map<PreviewWidgetId, PreviewFile[]>();
      for (const plugin of FIRST_PARTY_PLUGIN_IDS) {
        const widgets = widgetsForPlugin(plugin);
        const result = await renderPreview(
          { ...shared, scope: "plugin", plugin, enabled: widgets, format },
          { ...host, includeLayout: format === "svg" },
        );
        expect(result.provenance).toBe("fixture");
        expect(result.files).toHaveLength(widgets.length * 2);
        for (const widget of widgets) {
          const pair = result.files.filter((f) => f.widget === widget);
          expect(pair.map((f) => f.polarity).sort()).toEqual(["dark", "light"]);
          for (const file of pair) {
            expect(file.filename).toBe(
              widgetOutputFile({
                widget,
                format,
                outputPair: true,
                polarity: file.polarity ?? "dark",
              }).filename,
            );
            if (format === "svg") {
              const svg = assertArtwork(file);
              if (widget === "top-repos")
                expect(svg).toMatch(/Spoon-Knife.*10k stars.*Hello-World/);
              if (widget === "top")
                expect(svg).toContain("#5 · Uprising · Muse");
              if (widget === "coding")
                expect(svg).toMatch(
                  /WakaTime.*3 hrs 25 mins.*TypeScript.*VS Code/,
                );
              if (widget === "heatmap") expect(svg).toContain("8 submissions");
            } else {
              assertPng(Buffer.from(file.bytesBase64, "base64"));
              expect(file.summary).toMatch(/\S/);
            }
          }
          cards.set(widget, pair);
        }
      }
      for (const plugin of FIRST_PARTY_PLUGIN_IDS) {
        for (const widget of widgetsForPlugin(plugin)) {
          const plan = mixedPlan(plugin, widget, format);
          for (const member of plan.members) {
            const layers = plan.cards.map(({ rect, card }) => {
              const file = cards
                .get(card.widget)
                ?.find((f) => f.polarity === member.polarity);
              if (!file)
                throw new Error(`Missing ${card.widget} ${member.polarity}`);
              return {
                ...rect,
                bytes: Buffer.from(file.bytesBase64, "base64"),
                description: file.summary,
              };
            });
            const output = Buffer.from(
              await renderComposite({
                format,
                width: plan.width,
                height: plan.height,
                background: resolveWidgetTheme(member.theme).bg,
                cards: layers,
              }),
            );
            if (format === "svg") {
              const svg = output.toString();
              expect(svg).toContain('viewBox="0 0 968 160"');
              for (const layer of layers)
                expect(
                  svg.includes(layer.bytes.toString("base64")),
                  widget,
                ).toBe(true);
            } else assertPng(output, 968, 160);
          }
        }
      }
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  },
  60_000,
);

it("shows ink and descriptions for the entire paired gallery, including offline images", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("Gallery requested the network"));
  try {
    for (const bit of BIT_EXPORTS) {
      const result = await renderPreview(
        { ...shared, scope: "bit", bit, format: "svg" },
        { ...host, includeLayout: true },
      );
      expect(result.files.map((file) => file.polarity).sort()).toEqual([
        "dark",
        "light",
      ]);
      for (const file of result.files) {
        const svg = assertArtwork(file);
        expect(svg).toContain(`<title>${bit} sample</title>`);
        if (["Avatar", "AvatarStack", "Image", "Figure"].includes(bit))
          expect(svg.match(/<image\b/g)).toHaveLength(
            bit === "AvatarStack" ? 2 : 1,
          );
        if (bit === "Spacer")
          expect(svg).toContain("<desc>Above · Below</desc>");
      }
    }
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
}, 60_000);

it.each(["light", "dark"] as const)(
  "maintains at least 4.5:1 text contrast on both %s surfaces",
  (theme) => {
    const palette = resolveWidgetTheme(theme);
    for (const entry of paletteContrastReport(palette).slice(0, 6))
      expect(entry.ratio).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(readableInk(palette.accent), palette.accent),
    ).toBeGreaterThanOrEqual(4.5);
  },
);
