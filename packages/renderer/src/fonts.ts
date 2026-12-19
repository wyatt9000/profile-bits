import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath, URL as NodeUrl } from "node:url";
import type { Renderer as NativeRenderer } from "@takumi-rs/core";
import type { Renderer as WasmRenderer } from "@takumi-rs/wasm/node";
import { GEIST_FACES } from "./card-assets.js";

export { CARD_HEIGHT, CARD_WIDTH } from "./card-assets.js";

type SharedRenderer =
  | { backend: "native"; renderer: NativeRenderer }
  | { backend: "wasm"; renderer: WasmRenderer };

let rendererPromise: Promise<SharedRenderer> | undefined;
let wasmRendererPromise: Promise<WasmRenderer> | undefined;
const requireBackend = createRequire(import.meta.url);

async function createRenderer(): Promise<SharedRenderer> {
  let renderer: NativeRenderer;
  try {
    const { Renderer } = requireBackend(
      "@takumi-rs/core",
    ) as typeof import("@takumi-rs/core");
    renderer = new Renderer();
  } catch (nativeError) {
    try {
      return { backend: "wasm", renderer: await getWasmRenderer() };
    } catch (wasmError) {
      throw new AggregateError(
        [nativeError, wasmError],
        "Unable to initialize either Takumi renderer backend",
      );
    }
  }
  return { backend: "native", renderer: await registerFonts(renderer) };
}

async function createWasmRenderer(): Promise<WasmRenderer> {
  const { Renderer } = requireBackend(
    "@takumi-rs/wasm/node",
  ) as typeof import("@takumi-rs/wasm/node");
  return registerFonts(new Renderer());
}

function fontFile(file: URL | string, stem: string): URL | string {
  if (typeof file === "string") {
    // ncc emits the absolute path of each WOFF2 beside dist/index.js.
    const bundled = new NodeUrl(`./${stem}.woff2`, import.meta.url);
    if (file === fileURLToPath(bundled)) return file;
  } else if (file.protocol === "file:") {
    return file;
  }
  // Server Components can resolve the asset to a browser URL.
  return new NodeUrl(`../fonts/${stem}.woff2`, import.meta.url);
}

async function registerFonts<Renderer extends SharedRenderer["renderer"]>(
  renderer: Renderer,
): Promise<Renderer> {
  for (const face of GEIST_FACES) {
    const file = fontFile(face.file, face.stem);
    const data = await readFile(/* turbopackIgnore: true */ file);
    await renderer.registerFont({
      name: "Geist",
      data,
      weight: face.weight,
      style: "normal",
      generic: "sans-serif",
    });
  }

  return renderer;
}

function getSharedRenderer(): Promise<SharedRenderer> {
  rendererPromise ??= createRenderer().catch((error: unknown) => {
    rendererPromise = undefined;
    throw error;
  });
  return rendererPromise;
}

export function getWasmRenderer(): Promise<WasmRenderer> {
  wasmRendererPromise ??= createWasmRenderer().catch((error: unknown) => {
    wasmRendererPromise = undefined;
    throw error;
  });
  return wasmRendererPromise;
}

/** Shared renderer with vendored Geist last-resort faces registered once. */
export async function getRenderer(): Promise<SharedRenderer["renderer"]> {
  return (await getSharedRenderer()).renderer;
}

/** Reports the initialized backend used to render cards. */
export async function getRendererBackend(): Promise<SharedRenderer["backend"]> {
  return (await getSharedRenderer()).backend;
}
