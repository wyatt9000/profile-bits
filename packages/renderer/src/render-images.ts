import type { Node } from "@takumi-rs/helpers";

const MAX_IMAGES = 8;
const MAX_IMAGE_SIDE = 1024;
const PREPARATION_TIMEOUT_MS = 4_000;
export const MAX_RENDER_IMAGE_BYTES = 256 * 1024;

export type PreparedRenderImage = Readonly<{ src: string; data: Uint8Array }>;
export type RenderImageLoader = (
  url: URL,
  signal: AbortSignal,
) => Promise<Uint8Array | undefined>;
export type RenderAssetOptions = {
  images?: readonly PreparedRenderImage[];
  signal?: AbortSignal;
  stylesheets?: readonly string[];
};

/** Collect explicit image nodes only. The renderer itself never retrieves URLs. */
export async function prepareRenderImages(
  node: Node,
  load: RenderImageLoader,
  signal?: AbortSignal,
): Promise<readonly PreparedRenderImage[]> {
  signal?.throwIfAborted();
  const sources = imageNodeSources(node);
  if (sources.size === 0) {
    return [];
  }
  const deadline = AbortSignal.timeout(PREPARATION_TIMEOUT_MS);
  const combined =
    signal === undefined ? deadline : AbortSignal.any([signal, deadline]);
  const prepared: PreparedRenderImage[] = [];
  for (const [src, url] of sources) {
    if (deadline.aborted) {
      break;
    }
    try {
      const data = await loadBeforeAbort(load, url, combined);
      signal?.throwIfAborted();
      if (
        !deadline.aborted &&
        data !== undefined &&
        renderImageType(data) !== undefined
      ) {
        prepared.push({ src, data });
      }
    } catch {
      signal?.throwIfAborted();
    }
  }
  return prepared;
}

async function loadBeforeAbort(
  load: RenderImageLoader,
  url: URL,
  signal: AbortSignal,
): Promise<Uint8Array | undefined> {
  signal.throwIfAborted();
  const aborted = Promise.withResolvers<never>();
  const onAbort = () => aborted.reject(signal.reason);
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    return await Promise.race([
      aborted.promise,
      Promise.resolve().then(() => {
        signal.throwIfAborted();
        return load(url, signal);
      }),
    ]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

function imageNodeSources(node: Node): Map<string, URL> {
  const found = new Map<string, URL>();
  const pending = [node];
  while (pending.length > 0 && found.size < MAX_IMAGES) {
    const current = pending.pop();
    if (current?.type === "container") {
      for (const child of current.children?.toReversed() ?? []) {
        pending.push(child);
      }
    } else if (current?.type === "image" && typeof current.src === "string") {
      const url = URL.parse(current.src);
      if (
        url?.protocol === "https:" &&
        url.username === "" &&
        url.password === "" &&
        url.port === "" &&
        url.hash === ""
      ) {
        found.set(current.src, url);
      }
    }
  }
  return found;
}

export function takumiRenderAssets(options: RenderAssetOptions) {
  options.signal?.throwIfAborted();
  return {
    ...(options.signal === undefined ? {} : { signal: options.signal }),
    ...(options.stylesheets === undefined
      ? {}
      : { stylesheets: [...options.stylesheets] }),
    images:
      options.images
        ?.slice(0, MAX_IMAGES)
        .filter(({ data }) => renderImageType(data) !== undefined)
        .map(({ src, data }) => ({ src, data, cache: "none" as const })) ?? [],
  };
}

type RasterInfo = {
  type: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
};

/** Inspect static raster headers before handing downloaded bytes to Takumi. */
export function renderImageType(
  bytes: Uint8Array,
): RasterInfo["type"] | undefined {
  if (bytes.byteLength < 24 || bytes.byteLength > MAX_RENDER_IMAGE_BYTES) {
    return undefined;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const format = pngInfo(view) ?? jpegInfo(view) ?? webpInfo(view);
  if (
    format === undefined ||
    format.width < 1 ||
    format.height < 1 ||
    format.width > MAX_IMAGE_SIDE ||
    format.height > MAX_IMAGE_SIDE
  ) {
    return undefined;
  }
  return format.type;
}

function pngInfo(view: DataView): RasterInfo | undefined {
  if (
    view.byteLength < 33 ||
    view.getUint32(0) !== 0x89504e47 ||
    view.getUint32(4) !== 0x0d0a1a0a ||
    view.getUint32(8) !== 13 ||
    view.getUint32(12) !== 0x49484452
  ) {
    return undefined;
  }
  for (let offset = 33; offset + 12 <= view.byteLength; ) {
    const next = offset + 12 + view.getUint32(offset);
    if (next > view.byteLength) {
      return undefined;
    }
    switch (view.getUint32(offset + 4)) {
      case 0x6163544c: // acTL introduces animation before IDAT.
        return undefined;
      case 0x49444154:
        return {
          type: "image/png",
          width: view.getUint32(16),
          height: view.getUint32(20),
        };
    }
    offset = next;
  }
  return undefined;
}

function jpegInfo(view: DataView): RasterInfo | undefined {
  if (view.getUint16(0) !== 0xffd8) {
    return undefined;
  }
  let offset = 2;
  while (offset + 4 <= view.byteLength && view.getUint8(offset) === 0xff) {
    const marker = view.getUint8(offset + 1);
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      break;
    }
    const size = view.getUint16(offset + 2);
    if (size < 2 || offset + 2 + size > view.byteLength) {
      return undefined;
    }
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    ) {
      return size < 8
        ? undefined
        : {
            type: "image/jpeg",
            width: view.getUint16(offset + 7),
            height: view.getUint16(offset + 5),
          };
    }
    offset += size + 2;
  }
  return undefined;
}

function webpInfo(view: DataView): RasterInfo | undefined {
  if (
    view.byteLength < 30 ||
    view.getUint32(0) !== 0x52494646 ||
    view.getUint32(8) !== 0x57454250 ||
    view.getUint32(4, true) + 8 !== view.byteLength
  ) {
    return undefined;
  }
  const chunkSize = view.getUint32(16, true);
  if (chunkSize > view.byteLength - 20) {
    return undefined;
  }
  switch (view.getUint32(12)) {
    case 0x56503858: // VP8X extended header
      return chunkSize === 10 && (view.getUint8(20) & 0x02) === 0
        ? {
            type: "image/webp",
            width: (view.getUint32(24, true) & 0xffffff) + 1,
            height: (view.getUint32(26, true) >>> 8) + 1,
          }
        : undefined;
    case 0x5650384c: {
      // VP8L lossless header
      if (chunkSize < 5 || view.getUint8(20) !== 0x2f) {
        return undefined;
      }
      const packed = view.getUint32(21, true);
      return {
        type: "image/webp",
        width: (packed & 0x3fff) + 1,
        height: ((packed >>> 14) & 0x3fff) + 1,
      };
    }
    case 0x56503820: // VP8 lossy frame header
      return chunkSize >= 10 &&
        view.getUint16(23) === 0x9d01 &&
        view.getUint8(25) === 0x2a
        ? {
            type: "image/webp",
            width: view.getUint16(26, true) & 0x3fff,
            height: view.getUint16(28, true) & 0x3fff,
          }
        : undefined;
  }
  return undefined;
}
