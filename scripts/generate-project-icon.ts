import { Buffer } from "node:buffer";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getWasmRenderer } from "../packages/renderer/src/fonts.ts";
import type { Node } from "../packages/renderer/src/index.ts";
import { DARK_THEME } from "../packages/renderer/src/themes.ts";

const PUBLIC_DIR = fileURLToPath(
  new URL("../apps/docs/public/", import.meta.url),
);
const MASTER_PATH = "brand/profile-bits.svg";
const { bg, card, border, text, muted } = DARK_THEME;

function mark(src: Uint8Array, size: number): Node {
  return { type: "image", src, style: { width: size, height: size } };
}

function touchIcon(src: Uint8Array): Node {
  return {
    type: "container",
    style: {
      width: "100%",
      height: "100%",
      backgroundColor: bg,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    },
    children: [mark(src, 132)],
  };
}

function socialPreview(src: Uint8Array): Node {
  return {
    type: "container",
    style: {
      width: "100%",
      height: "100%",
      backgroundColor: bg,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    },
    children: [
      {
        type: "container",
        style: {
          width: 1104,
          height: 534,
          borderRadius: 32,
          border: `1px solid ${border}`,
          backgroundColor: card,
          backgroundImage: `radial-gradient(ellipse at 50% 38%, #242d48, ${card} 68%)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          fontFamily: "Geist",
        },
        // Center the mark and copy so a square preview crop keeps all three.
        children: [
          mark(src, 164),
          {
            type: "text",
            text: "Profile Bits",
            style: { color: text, fontSize: 76, fontWeight: 700 },
          },
          {
            type: "text",
            text: "Turn data into images",
            style: { color: muted, fontSize: 34, fontWeight: 500 },
          },
        ],
      },
    ],
  };
}

function faviconIco(png16: Buffer, png32: Buffer): Buffer {
  const frames = [
    [16, png16],
    [32, png32],
  ] as const;
  const directory = Buffer.alloc(6 + 16 * frames.length);
  directory.writeUInt16LE(1, 2); // ICONDIR type: icon
  directory.writeUInt16LE(frames.length, 4);
  let offset = directory.length;
  for (const [index, [size, png]] of frames.entries()) {
    const entry = 6 + 16 * index;
    directory[entry] = size;
    directory[entry + 1] = size;
    directory.writeUInt16LE(1, entry + 4); // color planes
    directory.writeUInt16LE(32, entry + 6); // bits per pixel
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }
  return Buffer.concat([directory, png16, png32]);
}

async function renderAssets(
  master: Buffer,
): Promise<ReadonlyMap<string, Buffer>> {
  const renderer = await getWasmRenderer();
  const png = async (node: Node, width: number, height = width) =>
    Buffer.from(await renderer.render(node, { width, height, format: "png" }));

  const png16 = await png(mark(master, 16), 16);
  const png32 = await png(mark(master, 32), 32);
  const social = await png(socialPreview(master), 1200, 630);
  if (social.length >= 1_000_000) {
    throw new Error(
      `Social preview must be under 1 MB (got ${social.length} bytes)`,
    );
  }

  return new Map([
    ["brand/profile-bits-16.png", png16],
    ["brand/profile-bits-32.png", png32],
    ["brand/profile-bits-256.png", await png(mark(master, 256), 256)],
    ["favicon.ico", faviconIco(png16, png32)],
    ["apple-touch-icon.png", await png(touchIcon(master), 180)],
    ["brand/social-preview.png", social],
  ]);
}

async function readIfPresent(path: string): Promise<Buffer | undefined> {
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export async function main(
  args: string[],
  publicDir = PUBLIC_DIR,
): Promise<void> {
  const check = args.length === 1 && args[0] === "--check";
  if (args.length > 0 && !check) {
    throw new Error("Usage: pnpm run generate-project-icon [--check]");
  }

  const master = await readIfPresent(join(publicDir, MASTER_PATH));
  if (master === undefined) {
    throw new Error(`Missing icon master: apps/docs/public/${MASTER_PATH}`);
  }
  const assets = await renderAssets(master);

  if (!check) {
    for (const [path, bytes] of assets) {
      await writeFile(join(publicDir, path), bytes);
    }
    return;
  }

  const drift: string[] = [];
  for (const [path, bytes] of assets) {
    const current = await readIfPresent(join(publicDir, path));
    if (current === undefined) drift.push(`missing: ${path}`);
    else if (!current.equals(bytes)) drift.push(`stale: ${path}`);
  }
  if (drift.length > 0) {
    throw new Error(
      `${drift.join("\n")}\nRun pnpm run generate-project-icon to refresh.`,
    );
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const args = process.argv.slice(2);
  try {
    await main(args);
    console.log(
      args[0] === "--check"
        ? "Project icon assets are up to date."
        : "Generated project icon assets in apps/docs/public.",
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
