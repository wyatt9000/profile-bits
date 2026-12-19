import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DARK_THEME, fromJsx, LIGHT_THEME } from "@profile-bits/renderer";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { Rating, type RatingProps, ratingFilled } from "./Rating.js";
import { Theme } from "./Theme.js";

type TakumiNode = {
  type: string;
  text?: string;
  style?: Record<string, unknown>;
  children?: TakumiNode[];
};

const SOURCE = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "Rating.tsx"),
  "utf8",
);

const RATING_MARK = "\u25cf";
const RATING_EMPTY = "\u25ca";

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

function ratingProps(value: number, max?: number): RatingProps {
  if (max === undefined) {
    return { value };
  }
  return { value, max };
}

async function renderRating(
  value: number,
  max?: number,
  theme: "dark" | "light" = "dark",
): Promise<TakumiNode> {
  return renderRatingProps(ratingProps(value, max), theme);
}

async function renderRatingProps(
  props: RatingProps,
  theme: "dark" | "light" = "dark",
): Promise<TakumiNode> {
  return (await fromJsx(
    createElement(Theme, { theme }, createElement(Rating, props)),
  )) as TakumiNode;
}

describe("Rating", () => {
  it("rounds to the nearest filled star and clamps the public outOf helper", () => {
    expect(ratingFilled(3.6)).toBe(4);
    expect(ratingFilled(2.5, 5.5)).toBe(3);
    expect(ratingFilled(2.5, 1)).toBe(1);
    expect(ratingFilled(2.5, 0)).toBe(0);
    expect(ratingFilled(-1, 5)).toBe(0);
    expect(ratingFilled(Number.NaN, 5)).toBe(0);
    expect(ratingFilled(5, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("distinguishes filled and empty slots without relying on color", async () => {
    const node = await renderRatingProps({ value: 3.6, outOf: 5 });
    expect(collectTexts(node)).toEqual([
      RATING_MARK,
      RATING_MARK,
      RATING_MARK,
      RATING_MARK,
      RATING_EMPTY,
    ]);
    const filled = findNode(node, (item) => item.text === RATING_MARK);
    const empty = findNode(
      node,
      (item) =>
        item.text === RATING_EMPTY && item.style?.color === DARK_THEME.muted,
    );
    expect(filled?.style?.color).toBe(DARK_THEME.accent);
    expect(empty).toBeDefined();
  });

  it("keeps the existing max scale when both scale props are present", async () => {
    const node = await renderRatingProps({ value: 2.9, max: 3, outOf: 5 });
    expect(collectTexts(node)).toEqual([RATING_MARK.repeat(2), RATING_EMPTY]);
  });

  it("fromJsx repeats marks from 0 to max without document", async () => {
    expect(globalThis.document).toBeUndefined();
    const node = await renderRating(3);

    expect(node.type === "container" || node.type === "text").toBe(true);
    expect(collectTexts(node)).toEqual(
      expect.arrayContaining([RATING_MARK.repeat(3), RATING_EMPTY.repeat(2)]),
    );
    const filled = findNode(
      node,
      (candidate) => candidate.text === RATING_MARK.repeat(3),
    );
    const empty = findNode(
      node,
      (candidate) => candidate.text === RATING_EMPTY.repeat(2),
    );
    expect(filled?.style).toMatchObject({
      color: DARK_THEME.accent,
      fontFamily: DARK_THEME.font,
      fontSize: 12,
      fontWeight: 600,
      lineHeight: 1,
    });
    expect(empty?.style?.color).toBe(DARK_THEME.muted);
    expect(filled?.style?.boxShadow).toBeUndefined();
  });

  it("clamps the repeated count to the 0..max range", async () => {
    expect(collectTexts(await renderRating(0))).toEqual(
      expect.arrayContaining([RATING_EMPTY.repeat(5)]),
    );
    expect(collectTexts(await renderRating(0))).not.toContain(RATING_MARK);
    expect(collectTexts(await renderRating(5))).toContain(
      RATING_MARK.repeat(5),
    );
    expect(collectTexts(await renderRating(5))).not.toContain(RATING_EMPTY);
    expect(collectTexts(await renderRating(9, 5))).toContain(
      RATING_MARK.repeat(5),
    );
    expect(collectTexts(await renderRating(3.9, 5))).toContain(
      RATING_MARK.repeat(3),
    );
    expect(collectTexts(await renderRating(-2, 4))).toContain(
      RATING_EMPTY.repeat(4),
    );
    expect(collectTexts(await renderRating(2, 0))).toContain("\u2014");
  });

  it("reads mark ink from light theme context", async () => {
    expect(globalThis.document).toBeUndefined();
    const node = await renderRating(1, 1, "light");
    const filled = findNode(
      node,
      (candidate) => candidate.text === RATING_MARK,
    );
    expect(filled?.style?.color).toBe(LIGHT_THEME.accent);
    expect(filled?.style?.fontFamily).toBe(LIGHT_THEME.font);
  });

  it("stays Takumi-safe: div and span, no react-dom, document, or HTTP", () => {
    expect(SOURCE).toContain("export function Rating");
    expect(SOURCE).toContain("useBitTheme");
    expect(SOURCE).toContain("<div");
    expect(SOURCE).toContain("<span");
    expect(SOURCE).toContain("tw=");
    expect(SOURCE).toContain("style={{");
    expect(SOURCE).not.toContain("react-dom");
    expect(SOURCE).not.toContain("useEffect");
    expect(SOURCE).not.toContain("createPortal");
    expect(SOURCE).not.toContain("document");
    expect(SOURCE).not.toContain("480");
    expect(SOURCE).not.toMatch(/\bfetch\b/);
    expect(SOURCE).not.toMatch(/<canvas|<svg|<table/i);
    expect(SOURCE).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    expect(SOURCE).not.toMatch(/(?:^|[^!=<>])=\s*undefined\b/);
  });
});
