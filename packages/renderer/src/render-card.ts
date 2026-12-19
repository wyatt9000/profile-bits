import type { Node } from "@takumi-rs/helpers";
import { assertTakumiTree } from "./assert-tree.js";
import { type Composition, compositeNode } from "./composite.js";
import { getRenderer } from "./fonts.js";
import { render, type StillFormat } from "./render.js";
import {
  type AnimationFormat,
  type AnimationOptions,
  animationContentType,
  animationExtension,
  renderAnimation,
} from "./render-animation.js";
import { renderSvg } from "./render-svg.js";
import { describeSvg } from "./svg-description.js";
import { assertTakumiSvg, withTakumi } from "./takumi-wrap.js";

export type CardFormat = "svg" | StillFormat | AnimationFormat;
export type CardRenderOptions = AnimationOptions & { animated?: boolean };

const STILL_MIME = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
} as const satisfies Record<StillFormat, string>;

/** Compose an already encoded set without re-running any provider or widget. */
export async function renderComposite(
  input: Composition & { format: "svg" | "png" },
): Promise<Uint8Array> {
  const { width, height, format } = input;
  if (format !== "svg" && format !== "png")
    throw new TypeError("Composites require still SVG or PNG output");
  const node = compositeNode(input);
  return withTakumi(async () => {
    assertTakumiTree(node);
    const renderer = await getRenderer();
    if (format === "png")
      return renderer.render(node, { width, height, format });
    const baked = await renderer.renderSvg(node, { width, height });
    assertTakumiSvg(baked);
    return new TextEncoder().encode(describeSvg(baked, node));
  });
}

/** Encodes a widget card and pairs it with the corresponding file metadata. */
export async function renderCard(
  node: Node,
  format: CardFormat,
  options: CardRenderOptions = {},
) {
  if (format === "svg") {
    return {
      contents: await renderSvg(node, options),
      extension: "svg" as const,
      mime: "image/svg+xml" as const,
    };
  }
  if (
    format === "gif" ||
    format === "apng" ||
    (format === "webp" && options.animated)
  ) {
    return {
      contents: await renderAnimation(node, format, options),
      extension: animationExtension(format),
      mime: animationContentType(format),
    };
  }
  return {
    contents: await render(node, format, options),
    extension: format,
    mime: STILL_MIME[format],
  };
}
