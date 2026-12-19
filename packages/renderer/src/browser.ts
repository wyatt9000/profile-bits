import init, { type Node, Renderer } from "@takumi-rs/wasm";
import wasmUrl from "@takumi-rs/wasm/wasm-url";
import { assertTakumiTree } from "./assert-tree.js";
import { CARD_HEIGHT, CARD_WIDTH, GEIST_FACES } from "./card-assets.js";
import { assertCanvasSize } from "./composite.js";
import { describeSvg } from "./svg-description.js";
import { assertTakumiSvg, withTakumi } from "./takumi-wrap.js";

export type BrowserRenderRequest = {
  node: Node;
  format: "png" | "svg";
  width?: number;
  height?: number;
  stylesheets?: string[];
};

async function staticBytes(asset: URL): Promise<ArrayBuffer> {
  const response = await fetch(asset, {
    mode: "same-origin",
    // Signed-in preview hosts also protect their packaged fonts and WASM.
    credentials: "same-origin",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Cannot load the local renderer");
  return response.arrayBuffer();
}

function assertLocalImages(node: Node): void {
  if (node.type === "image" && typeof node.src === "string")
    throw new TypeError("Local rendering requires prepared image bytes");
  if (node.type === "container") {
    for (const child of node.children ?? []) assertLocalImages(child);
  }
}

/** Initialize once per worker. Only the packaged font and WASM URLs are read.
 * No request can supply asset locations or initiate a network fallback. */
export async function createBrowserRenderer() {
  const [module, fonts] = await Promise.all([
    staticBytes(wasmUrl),
    Promise.all(GEIST_FACES.map((face) => staticBytes(face.file))),
  ]);
  const { memory } = await init({ module_or_path: module });
  const renderer = new Renderer();
  for (const [i, { weight }] of GEIST_FACES.entries()) {
    await renderer.registerFont({
      name: "Geist",
      data: fonts[i],
      weight,
      style: "normal",
      generic: "sans-serif",
    });
  }
  return {
    get memoryBytes(): number {
      return memory.buffer.byteLength;
    },
    render(request: BrowserRenderRequest): Promise<Uint8Array<ArrayBuffer>> {
      return withTakumi(async () => {
        const {
          node,
          width = CARD_WIDTH,
          height = CARD_HEIGHT,
          format,
          stylesheets,
        } = request;
        assertCanvasSize(width, height);
        assertTakumiTree(node);
        assertLocalImages(node);
        const options = { width, height, stylesheets };
        if (format === "png")
          return renderer.render(node, { ...options, format });
        if (format !== "svg") throw new TypeError("Unsupported local format");
        const svg = describeSvg(await renderer.renderSvg(node, options), node);
        assertTakumiSvg(svg);
        return new TextEncoder().encode(svg);
      });
    },
  };
}
