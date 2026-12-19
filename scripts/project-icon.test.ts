import { Buffer } from "node:buffer";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  unlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { getWasmRenderer } from "../packages/renderer/src/fonts.ts";
import { main } from "./generate-project-icon.ts";

const MASTER = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect x="4" y="4" width="24" height="24" fill="#5368e6"/>
</svg>`;
const MARK = 0x5368e6ff;
const DARK_BG = 0x0d1117ff;
const tempDirs: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true })),
  );
});

async function fixture(withMaster = true): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "profile-bits-icon-"));
  tempDirs.push(dir);
  if (withMaster) {
    await mkdir(join(dir, "brand"));
    await writeFile(join(dir, "brand/profile-bits.svg"), MASTER);
  }
  return dir;
}

function expectPng(png: Buffer, width: number, height: number): void {
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.toString("ascii", 12, 16)).toBe("IHDR");
  expect(png.readUInt32BE(16)).toBe(width);
  expect(png.readUInt32BE(20)).toBe(height);
}

async function decodePng(png: Buffer, width: number, height: number) {
  expectPng(png, width, height);
  // Decode at 1:1 onto a transparent canvas using the existing WASM renderer.
  const renderer = await getWasmRenderer();
  const rgba = Buffer.from(
    await renderer.render(
      { type: "image", src: png, style: { width, height } },
      { width, height, format: "raw" },
    ),
  );
  expect(rgba.length).toBe(width * height * 4);
  return rgba;
}

function colorBounds(pixels: Buffer, width: number, color: number) {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = -1;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = -1;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels.readUInt32BE(offset) !== color) continue;
    const x = (offset / 4) % width;
    const y = Math.floor(offset / 4 / width);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  expect(maxX).toBeGreaterThanOrEqual(minX);
  expect(maxY).toBeGreaterThanOrEqual(minY);
  return { minX, minY, maxX, maxY };
}

it("renders transparent PNGs from the master and embeds exactly two PNGs in the ICO", async () => {
  const dir = await fixture();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("offline"));
  await main([], dir);
  expect(fetch).not.toHaveBeenCalled();
  expect(await readFile(join(dir, "brand/profile-bits.svg"), "utf8")).toBe(
    MASTER,
  );

  const ico = await readFile(join(dir, "favicon.ico"));
  expect([...ico.subarray(0, 6)]).toEqual([0, 0, 1, 0, 2, 0]);
  let nextOffset = 38;
  for (const [index, size] of [16, 32, 256].entries()) {
    const png = await readFile(join(dir, `brand/profile-bits-${size}.png`));
    const raw = await decodePng(png, size, size);
    expect(raw.readUInt32BE(0)).toBe(0);
    expect(raw.readUInt32BE((size * (size / 2) + size / 2) * 4)).toBe(MARK);

    if (size === 256) continue;
    const entry = 6 + index * 16;
    expect([...ico.subarray(entry, entry + 8)]).toEqual([
      size,
      size,
      0,
      0,
      1,
      0,
      32,
      0,
    ]);
    const length = ico.readUInt32LE(entry + 8);
    const offset = ico.readUInt32LE(entry + 12);
    expect(offset).toBe(nextOffset);
    expect(length).toBe(png.length);
    const payload = ico.subarray(offset, offset + length);
    expectPng(payload, size, size);
    expect(payload.equals(png)).toBe(true);
    nextOffset += length;
  }
  expect(nextOffset).toBe(ico.length);
});

it("pads the opaque touch icon and keeps the share card subject in the square crop", async () => {
  const dir = await fixture();
  await main([], dir);

  const apple = await decodePng(
    await readFile(join(dir, "apple-touch-icon.png")),
    180,
    180,
  );
  expect(apple.every((byte, index) => index % 4 !== 3 || byte === 255)).toBe(
    true,
  );
  for (const corner of [0, 179, 179 * 180, 180 * 180 - 1]) {
    expect(apple.readUInt32BE(corner * 4)).toBe(DARK_BG);
  }
  const padding = 24;
  for (let y = 0; y < 180; y++) {
    for (let x = 0; x < 180; x++) {
      if (
        x >= padding &&
        x < 180 - padding &&
        y >= padding &&
        y < 180 - padding
      )
        continue;
      if (apple.readUInt32BE((y * 180 + x) * 4) !== DARK_BG) {
        throw new Error(
          `Non-background pixel inside touch icon padding at ${x},${y}`,
        );
      }
    }
  }
  expect(apple.readUInt32BE((90 * 180 + 90) * 4)).toBe(MARK);

  const social = await readFile(join(dir, "brand/social-preview.png"));
  expect(social.length).toBeLessThan(1_000_000);
  const raw = await decodePng(social, 1200, 630);
  const mark = colorBounds(raw, 1200, MARK);
  const title = colorBounds(raw, 1200, 0xe6edf3ff);
  const subtitle = colorBounds(raw, 1200, 0x8b949eff);
  expect(mark.maxY).toBeLessThan(title.minY);
  expect(title.maxY).toBeLessThan(subtitle.minY);
  for (const { minX, maxX } of [mark, title, subtitle]) {
    expect(minX).toBeGreaterThanOrEqual((1200 - 630) / 2);
    expect(maxX).toBeLessThan((1200 + 630) / 2);
  }
});

it("rerenders byte-identically and reports stale and missing files without writing", async () => {
  const dir = await fixture();
  await main([], dir);
  const stalePath = join(dir, "favicon.ico");
  const missingPath = join(dir, "brand/profile-bits-32.png");
  // An old mtime detects writes even when the bytes would be identical.
  const old = new Date("2000-01-01T00:00:00Z");
  await utimes(stalePath, old, old);
  await expect(main(["--check"], dir)).resolves.toBeUndefined();
  expect((await stat(stalePath)).mtimeMs).toBe(old.valueOf());

  const stale = await readFile(stalePath);
  stale[0] = 1;
  await writeFile(stalePath, stale);
  await utimes(stalePath, old, old);
  await unlink(missingPath);
  await expect(main(["--check"], dir)).rejects.toThrow(
    /missing: brand\/profile-bits-32\.png\nstale: favicon\.ico\nRun pnpm run generate-project-icon/,
  );
  expect((await readFile(stalePath)).equals(stale)).toBe(true);
  expect((await stat(stalePath)).mtimeMs).toBe(old.valueOf());
  await expect(readFile(missingPath)).rejects.toMatchObject({ code: "ENOENT" });
});

it("does not create outputs for an invalid invocation or a missing master", async () => {
  const dir = await fixture(false);
  await expect(main(["--check", "--write"], dir)).rejects.toThrow("Usage:");
  await expect(main(["--check"], dir)).rejects.toThrow("Missing icon master:");
  expect(await readdir(dir)).toEqual([]);
});
