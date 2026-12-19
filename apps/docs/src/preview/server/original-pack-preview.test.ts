import type { WidgetId } from "@profile-bits/core";
import {
  cardDescription,
  type Node,
  renderWasmLayout,
} from "@profile-bits/renderer";
import { contrastRatio } from "@profile-bits/themes";
import { afterEach, expect, it, vi } from "vitest";
import { originalPackPreviewNode } from "./original-pack-preview";

const FIXTURE_CASES = [
  ["editors", "VS Code"],
  ["projects", "profile-bits"],
  ["os", "Mac"],
  ["langs", "TypeScript"],
  ["latest", "Atom Item 1"],
  ["now-playing", "Mr. Brightside"],
  ["top", "Blinding Lights"],
  ["solved", "123"],
  ["heatmap", "LeetCode · 8 submissions"],
  ["ratings", "2740"],
  ["game", "hikaru vs opponent"],
  ["player", "Octo"],
  ["recent", "Half-Life"],
] as const satisfies readonly (readonly [WidgetId, string])[];

afterEach(() => vi.restoreAllMocks());

function cardText(node: Node): string {
  if (node.type === "text") return node.text;
  return node.type === "container"
    ? (node.children ?? []).map(cardText).join(" ")
    : "";
}

function activeMarks(node: Node): number[] {
  if (node.type !== "container") return [];
  const fill = node.style?.backgroundColor;
  const mark = node.children?.[0]?.style;
  if (
    typeof fill === "string" &&
    typeof mark?.backgroundColor === "string" &&
    mark.width === 5 &&
    mark.height === 5 &&
    mark.borderRadius === 2.5
  ) {
    return [contrastRatio(mark.backgroundColor, fill)];
  }
  return (node.children ?? []).flatMap(activeMarks);
}

it.each(["light", "dark"] as const)(
  "shows three active days with non-color marks in %s",
  async (theme) => {
    const node = await originalPackPreviewNode("heatmap", theme);
    if (!node) throw new Error("Missing heatmap");
    expect(cardDescription(node)).toContain(
      "2023-11-14 – 2023-11-18 · Dot = day with submissions",
    );
    const contrasts = activeMarks(node);
    expect(contrasts).toHaveLength(3);
    expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(3);
  },
);

it.each(FIXTURE_CASES)(
  "renders %s fixture content as a 480×160 PNG with no network",
  async (widget, content) => {
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Fixture previews must render offline"));
    const node = await originalPackPreviewNode(widget, "dark");
    if (node === undefined) throw new Error(`Missing preview for ${widget}`);

    expect(cardText(node)).toContain(content);
    const png = await renderWasmLayout(node);
    const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(header.getUint32(0)).toBe(0x89504e47);
    expect(header.getUint32(4)).toBe(0x0d0a1a0a);
    expect(header.getUint32(12)).toBe(0x49484452);
    expect(header.getUint32(16)).toBe(480);
    expect(header.getUint32(20)).toBe(160);
    expect(fetch).not.toHaveBeenCalled();
  },
);

it("renders identical PNG bytes for repeated RSS fixture requests", async () => {
  const first = await originalPackPreviewNode("latest", "light");
  const second = await originalPackPreviewNode("latest", "light");
  if (first === undefined || second === undefined) {
    throw new Error("Missing latest fixture");
  }
  expect(await renderWasmLayout(first)).toEqual(await renderWasmLayout(second));
});

it.each(["demo", "stats", "hn-karma"] as const)(
  "leaves %s to its own preview route",
  async (widget) => {
    expect(await originalPackPreviewNode(widget)).toBeUndefined();
  },
);
