import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  fileIsMotion,
  groupPreviewFiles,
  isMotionFormat,
  isZipPreviewFile,
  PreviewStage,
  type PreviewStageProps,
  prefersReducedMotion,
  REDUCED_MOTION_NOTICE,
  visiblePreviewFiles,
} from "./preview-stage";
import type { PreviewFile, PreviewResponse } from "./types";

const SVG_BYTES = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}"></svg>`,
).toString("base64");

// A complete 480×160 PNG for the presentation boundary. The producer tests
// prove that the real Takumi WASM backend supplies this field.
const LAYOUT_BYTES =
  "iVBORw0KGgoAAAANSUhEUgAAAeAAAACgCAAAAADxkOCRAAABhUlEQVR4nO3RAQkAMAzAsImaf21TcQ4lUVDoLGnzO4C3DI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOM7gOIPjDI4zOO4A/xzzhf0y75kAAAAASUVORK5CYII=";

function previewFile(overrides: Partial<PreviewFile> = {}): PreviewFile {
  return {
    id: "stats",
    mime: "image/svg+xml",
    bytesBase64: SVG_BYTES,
    filename: "stats.svg",
    layoutBytesBase64: LAYOUT_BYTES,
    animated: false,
    ...overrides,
  };
}

const PAIR_FILES: PreviewFile[] = [
  previewFile({
    id: "stats",
    filename: "stats.svg",
  }),
  previewFile({
    id: "stats-dark",
    filename: "stats-dark.svg",
  }),
];

const PAIR_RESPONSE: PreviewResponse = {
  files: PAIR_FILES,
  provenance: "fixture",
  generatedAt: "2026-08-16T00:00:00.000Z",
};

function renderStage(props: PreviewStageProps = {}): string {
  return renderToStaticMarkup(createElement(PreviewStage, props));
}

function withoutStyles(html: string): string {
  return html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, "");
}

function countSlot(html: string, slot: string): number {
  return [
    ...withoutStyles(html).matchAll(new RegExp(`data-slot="${slot}"`, "g")),
  ].length;
}

function sourceUrl(): URL {
  return new URL("./preview-stage.tsx", import.meta.url);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("card size constants", () => {
  it("locks the card at 480×160", () => {
    expect(CARD_WIDTH).toBe(480);
    expect(CARD_HEIGHT).toBe(160);
  });

  it("preserves 480×160 intrinsic dimensions and fits the available width", () => {
    const html = renderStage({ files: [previewFile()] });

    expect(html).toContain(`data-card-width="${CARD_WIDTH}"`);
    expect(html).toContain(`data-card-height="${CARD_HEIGHT}"`);
    expect(html).toContain(`width="${CARD_WIDTH}"`);
    expect(html).toContain(`height="${CARD_HEIGHT}"`);
    expect(html).toContain(`width: min(100%, ${CARD_WIDTH}px)`);
    expect(html).toContain(`aspect-ratio: ${CARD_WIDTH} / ${CARD_HEIGHT}`);
    expect(html).not.toContain('data-card-width="640"');
    expect(html).not.toContain('data-card-height="320"');
  });
});

describe("image actions", () => {
  it("places edit and download after the image and leaves share secondary", () => {
    const html = withoutStyles(
      renderStage({
        files: [previewFile({ source: "fixture" })],
        editAction: createElement("button", { type: "button" }, "Edit image"),
        inspection: false,
        showSource: false,
      }),
    );

    expect(html).toMatch(
      /<figure.*<\/figure>.*data-slot="preview-file-actions".*Edit image.*Download stats\.svg.*<summary>Share image<\/summary>/,
    );
    expect(html).not.toContain("Sample data");
  });
});

describe("pair mode", () => {
  it("renders one figure when output_pair is false", () => {
    const html = renderStage({
      files: [previewFile()],
      output_pair: false,
      tab: "readme",
    });

    expect(html).toContain('data-output-pair="false"');
    expect(countSlot(html, "preview-wasm")).toBe(1);
    expect(countSlot(html, "readme-mode-file")).toBe(1);
    expect(html).toContain("<figcaption>stats.svg");
    expect(html).not.toContain("Light ·");
    expect(html).not.toContain("Dark ·");
  });

  it("renders two figures when output_pair is true", () => {
    const html = renderStage({
      response: PAIR_RESPONSE,
      output_pair: true,
      tab: "readme",
    });

    expect(html).toContain('data-output-pair="true"');
    expect(countSlot(html, "preview-wasm")).toBe(2);
    expect(countSlot(html, "readme-mode-file")).toBe(2);
    expect(html).toContain("stats.svg");
    expect(html).toContain("stats-dark.svg");
    expect(html).not.toContain("stats-light.svg");
    expect(html).toContain("Light · stats.svg");
    expect(html).toContain("Dark · stats-dark.svg");
    expect(html).toContain('download="stats.svg"');
    expect(html).toContain('download="stats-dark.svg"');
  });

  it("keeps two widgets selectable and keeps each theme pair together", () => {
    const languages = previewFile({ id: "languages", filename: "langs.svg" });
    const languagesDark = previewFile({
      id: "languages-dark",
      filename: "langs-dark.svg",
    });
    const files = [...PAIR_FILES, languagesDark, languages];
    expect([...groupPreviewFiles(files, true)]).toEqual([
      ["stats", PAIR_FILES],
      ["languages", [languages, languagesDark]],
    ]);
    const html = renderStage({ files, output_pair: true });
    expect(html).toContain('data-slot="preview-widget-picker"');
    expect(html).toContain('<option value="languages">languages</option>');
    expect(countSlot(html, "preview-wasm")).toBe(2);
    expect(html).toContain('download="stats.svg"');
    expect(html).not.toContain('download="langs.svg"');
  });
});

describe("loading skeleton", () => {
  it("shows Skeleton figures while loading", () => {
    const html = renderStage({
      loading: true,
      output_pair: true,
      files: PAIR_FILES,
    });

    expect(html).toContain('data-loading="true"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-slot="skeleton"');
    expect(countSlot(html, "preview-skeleton")).toBe(4);
    expect(html).not.toContain('data-wasm="rendered"');
    expect(html).not.toContain(`data:${PAIR_FILES[0]?.mime};base64,`);
  });
});

describe("Layout WASM", () => {
  it("displays the PNG layout alongside unchanged baked bytes", () => {
    const html = renderStage({ files: [previewFile()] });

    expect(html).toContain('data-slot="tabs"');
    expect(html).toContain(">Layout<");
    expect(html).toContain(">README<");
    expect(html).toContain('data-wasm="rendered"');
    expect(html).toContain(`src="data:image/png;base64,${LAYOUT_BYTES}"`);
    expect(html).toContain(`src="data:image/svg+xml;base64,${SVG_BYTES}"`);
    expect(html).toContain(
      `href="data:image/svg+xml;base64,${SVG_BYTES}" download="stats.svg"`,
    );
    expect(html).not.toContain("<iframe");
  });

  it("reports an unavailable layout without labeling baked bytes as WASM", () => {
    const html = renderStage({
      files: [previewFile({ layoutBytesBase64: undefined })],
    });
    expect(html).toContain("Layout preview unavailable.");
    expect(html).not.toContain('data-wasm="rendered"');
    expect(html).toContain('download="stats.svg"');
  });
});

describe("README tab", () => {
  it("names the README pane and identifies each artifact's data source", () => {
    const html = renderStage({
      files: [previewFile({ source: "fixture", polarity: "dark" })],
      tab: "readme",
    });

    expect(html).toContain('data-readme-mode="pane"');
    expect(html).toContain('aria-labelledby="readme-mode-heading"');
    expect(html).toContain("GitHub README constraints");
    expect(html).toContain("stats.svg · Dark · Sample data");
  });
});

describe("prefers-reduced-motion", () => {
  it("reads matchMedia prefers-reduced-motion", () => {
    expect(
      prefersReducedMotion({
        matchMedia: () => ({ matches: true }) as MediaQueryList,
      }),
    ).toBe(true);
    expect(
      prefersReducedMotion({
        matchMedia: () => ({ matches: false }) as MediaQueryList,
      }),
    ).toBe(false);
    expect(prefersReducedMotion({ matchMedia: undefined })).toBe(false);
  });

  it("forces still + notice for motion formats", () => {
    const gif = previewFile({
      id: "demo",
      mime: "image/gif",
      filename: "demo.gif",
      bytesBase64: Buffer.from("GIF89a").toString("base64"),
      animated: true,
    });
    const html = renderStage({
      files: [gif],
      format: "gif",
      reducedMotion: true,
      tab: "readme",
    });

    expect(html).toContain('data-reduced-motion="true"');
    expect(html).toContain(REDUCED_MOTION_NOTICE);
    expect(html).toContain('data-slot="reduced-motion-notice"');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('src="data:image/gif;base64,');
    expect(html).toContain(`src="data:image/png;base64,${LAYOUT_BYTES}"`);
    expect(html).toContain("GitHub README constraints");
    expect(html).toContain("Animations are paused here.");
    expect(html).toContain('href="data:image/gif;base64,');
    expect(html).toContain('download="demo.gif"');
    expect(isMotionFormat("gif")).toBe(true);
    expect(fileIsMotion(gif, "svg")).toBe(true);
  });

  it("keeps a still fallback when the requested format is animated", () => {
    const still = previewFile({
      filename: "stats.png",
      mime: "image/png",
      bytesBase64: LAYOUT_BYTES,
    });
    const html = renderStage({
      files: [still],
      format: "apng",
      reducedMotion: true,
      tab: "readme",
    });
    expect(html).toContain('download="stats.png"');
    expect(countSlot(html, "readme-mode-file")).toBe(1);
    expect(fileIsMotion({ ...still, animated: true }, "png")).toBe(true);
  });

  it("does not claim a preview was paused before an animated file exists", () => {
    const empty = renderStage({
      files: [],
      reducedMotion: true,
    });
    const omitted = renderStage({
      reducedMotion: true,
    });
    const off = renderStage({
      files: [],
      reducedMotion: false,
    });

    expect(withoutStyles(empty)).not.toContain(
      'data-slot="reduced-motion-notice"',
    );
    expect(empty).not.toContain(REDUCED_MOTION_NOTICE);
    expect(withoutStyles(empty)).toContain('role="status"');
    expect(withoutStyles(omitted)).not.toContain(
      'data-slot="reduced-motion-notice"',
    );
    expect(withoutStyles(off)).not.toContain(
      'data-slot="reduced-motion-notice"',
    );
    expect(off).not.toContain(REDUCED_MOTION_NOTICE);
  });
});

describe("no zip", () => {
  it("drops zip PreviewFiles from the stage", () => {
    const archive: PreviewFile = {
      id: "bundle",
      mime: "application/zip",
      bytesBase64: Buffer.from("PK").toString("base64"),
      filename: "widgets.zip",
    };
    expect(isZipPreviewFile(archive)).toBe(true);
    expect(visiblePreviewFiles([archive, previewFile()])).toEqual([
      previewFile(),
    ]);

    const html = renderStage({
      files: [archive],
      tab: "readme",
    });
    expect(html).not.toContain("widgets.zip");
    expect(html).not.toContain("application/zip");
    expect(html).not.toContain("data:application/zip");
    expect(html).not.toContain('download="');
  });
});

describe("preview-stage source", () => {
  it("uses docs Tabs/Skeleton, locked 480×160, T312 ReadmeMode, and no zip downloader", async () => {
    const source = await readFile(sourceUrl(), "utf8");

    expect(source).toContain('"use client"');
    expect(source).toContain("export const CARD_WIDTH = 480");
    expect(source).toContain("export const CARD_HEIGHT = 160");
    expect(source).toContain('from "@/components/ui/tabs"');
    expect(source).toContain('from "@/components/ui/skeleton"');
    expect(source).toContain("ReadmeMode");
    expect(source).toContain("prefers-reduced-motion");
    expect(source).toContain("<figcaption>");
    expect(source).toContain("layoutBytesBase64");
    expect(source).not.toContain("JSZip");
    expect(source).not.toContain("widgets.zip");
    expect(source).not.toMatch(/download.*zip/i);
    expect(source).not.toContain("new Zip");
  });
});
