import type { Node } from "@takumi-rs/helpers";
import { assertTakumiTree } from "./assert-tree.js";
import { CARD_HEIGHT, CARD_WIDTH, getRenderer } from "./fonts.js";
import {
  type RenderAssetOptions,
  takumiRenderAssets,
} from "./render-images.js";
import { describeSvg } from "./svg-description.js";
import { assertTakumiSvg, withTakumi } from "./takumi-wrap.js";

/** Baked still SVG at 480×160 (outlined glyphs/geometry, no CSS/SMIL runtime). */
export async function renderSvg(
  node: Node,
  options: RenderAssetOptions = {},
): Promise<string> {
  return withTakumi(async () => {
    assertTakumiTree(node);
    const renderer = await getRenderer();
    const baked = await renderer.renderSvg(node, {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      ...takumiRenderAssets(options),
    });
    const svg = describeSvg(baked, node);
    assertTakumiSvg(svg);
    return svg;
  });
}
