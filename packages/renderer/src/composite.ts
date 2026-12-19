import type { Node } from "@takumi-rs/helpers";
import { renderImageType } from "./render-images.js";
import { assertTakumiSvg } from "./takumi-wrap.js";

export type CompositeCard = {
  x: number;
  y: number;
  width: number;
  height: number;
  bytes: Uint8Array;
  description?: string;
};

export type Composition = {
  width: number;
  height: number;
  background: string;
  cards: readonly CompositeCard[];
};

export function assertCanvasSize(width: number, height: number): void {
  if (
    ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 4096) ||
    width * height > 8_388_608
  )
    throw new RangeError("Unsupported image dimensions");
}

// Only accept already-rendered card bytes. No external SVG documents, URLs,
// or executable content from a data source belong in the composition.
function assertCardBytes(bytes: Uint8Array): void {
  if (renderImageType(bytes) === "image/png") return;
  if (bytes.byteLength > 2 * 1024 * 1024 || bytes[0] !== 60)
    throw new TypeError("Expected a PNG or baked SVG card");
  const svg = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  assertTakumiSvg(svg);
  if (!/^<svg\b/.test(svg) || !/<\/svg>\s*$/.test(svg))
    throw new TypeError("Expected a baked SVG card");
  for (const [tag] of svg.matchAll(/<[^>]+>/g)) {
    if (
      /^<(?:!|\?|script|style|animate|set\b)|\son\w+\s*=|\bhref\s*=\s*(?!["'](?:#|data:image\/(?:png|jpeg|webp);base64,))|url\((?!#)/i.test(
        tag,
      )
    )
      throw new TypeError("Expected a baked SVG card");
  }
}

/** Preserve the exact standalone artwork. Individual image layers isolate
 * styles and SVG fragment identifiers across repeated instances. */
export function compositeNode(input: Composition): Node {
  const { width, height, cards, background } = input;
  assertCanvasSize(width, height);
  if (cards.length < 1 || cards.length > 32)
    throw new RangeError("Expected 1 to 32 cards");
  return {
    type: "container",
    attributes: {
      title: `Dashboard with ${cards.length} ${cards.length === 1 ? "card" : "cards"}`,
    },
    style: {
      position: "relative",
      width: "100%",
      height: "100%",
      backgroundColor: background,
    },
    children: cards.map((card) => {
      assertCanvasSize(card.width, card.height);
      if (
        !Number.isInteger(card.x) ||
        !Number.isInteger(card.y) ||
        card.x < 0 ||
        card.y < 0 ||
        card.x + card.width > width ||
        card.y + card.height > height
      )
        throw new RangeError("Card outside the canvas");
      assertCardBytes(card.bytes);
      return {
        type: "image",
        src: card.bytes,
        ...(card.description
          ? { attributes: { "aria-label": card.description } }
          : {}),
        style: {
          position: "absolute",
          left: card.x,
          top: card.y,
          width: card.width,
          height: card.height,
          objectFit: "contain",
        },
      };
    }),
  };
}
