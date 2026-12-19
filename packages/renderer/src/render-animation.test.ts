import { container, image, text } from "@takumi-rs/helpers";
import { describe, expect, it, vi } from "vitest";
import { CARD_HEIGHT, CARD_WIDTH } from "./fonts.js";
import {
  ANIMATION_DURATION_MS_DEFAULT,
  ANIMATION_FORMATS,
  ANIMATION_FPS_DEFAULT,
  type AnimationFormat,
  animationContentType,
  animationExtension,
  isAnimationFormat,
  renderAnimation,
} from "./render-animation.js";

const KEYFRAMES_CSS = `@keyframes plum-pulse {
  from { opacity: 0.4; }
  to   { opacity: 1; }
}`;

const SMOKE_NODE = container({
  style: {
    width: "100%",
    height: "100%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f172a",
  },
  children: [
    container({
      style: {
        width: 32,
        height: 32,
        backgroundColor: "#38bdf8",
        animation: "plum-pulse 400ms ease-in-out infinite alternate",
      },
    }),
  ],
});

const SMOKE_OPTIONS = {
  fps: ANIMATION_FPS_DEFAULT,
  durationMs: ANIMATION_DURATION_MS_DEFAULT,
  stylesheets: [KEYFRAMES_CSS],
} as const;

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return magic.every((value, index) => bytes[index] === value);
}

function containsAscii(bytes: Uint8Array, ascii: string): boolean {
  return Buffer.from(bytes).includes(ascii);
}

function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16),
    height: view.getUint32(20),
  };
}

function isGif87aOrGif89a(bytes: Uint8Array): boolean {
  const header = Buffer.from(bytes.subarray(0, 6)).toString("ascii");
  return header === "GIF87a" || header === "GIF89a";
}

function assertMagic(format: AnimationFormat, bytes: Uint8Array): void {
  expect(bytes.byteLength).toBeGreaterThan(32);

  if (format === "gif") {
    expect(isGif87aOrGif89a(bytes)).toBe(true);
    return;
  }

  if (format === "apng") {
    expect(
      startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ).toBe(true);
    expect(pngSize(bytes)).toEqual({ width: CARD_WIDTH, height: CARD_HEIGHT });
    expect(containsAscii(bytes, "acTL")).toBe(true);
    return;
  }

  expect(Buffer.from(bytes.subarray(0, 4)).toString("ascii")).toBe("RIFF");
  expect(Buffer.from(bytes.subarray(8, 12)).toString("ascii")).toBe("WEBP");
  expect(containsAscii(bytes, "ANIM")).toBe(true);
}

describe("animation naming", () => {
  it("serves and names APNG as PNG", () => {
    expect(animationExtension("apng")).toBe("png");
    expect(animationContentType("apng")).toBe("image/png");
    expect(animationExtension("gif")).toBe("gif");
    expect(animationContentType("gif")).toBe("image/gif");
    expect(animationExtension("webp")).toBe("webp");
    expect(animationContentType("webp")).toBe("image/webp");
  });

  it("accepts only gif, apng, and animated webp", () => {
    expect(ANIMATION_FORMATS).toEqual(["gif", "apng", "webp"]);
    expect(isAnimationFormat("gif")).toBe(true);
    expect(isAnimationFormat("png")).toBe(false);
  });
});

describe("animation format smoke", () => {
  it.each(ANIMATION_FORMATS)(
    "renders deterministic %s from CSS @keyframes",
    async (format) => {
      const first = await renderAnimation(SMOKE_NODE, format, SMOKE_OPTIONS);
      const second = await renderAnimation(SMOKE_NODE, format, SMOKE_OPTIONS);

      assertMagic(format, first);
      const bytes = Buffer.from(first);
      // Each default 400 ms pulse at 5 fps must contain two encoded frames.
      if (format === "gif") {
        expect([bytes.readUInt16LE(6), bytes.readUInt16LE(8)]).toEqual([
          480, 160,
        ]);
        expect(bytes.toString("latin1").split("\x21\xf9\x04")).toHaveLength(3);
      } else if (format === "apng") {
        expect(bytes.readUInt32BE(bytes.indexOf("acTL") + 4)).toBe(2);
        expect(bytes.toString("latin1").split("fcTL")).toHaveLength(3);
      } else {
        expect(bytes.toString("ascii", 12, 16)).toBe("VP8X");
        expect([
          bytes.readUIntLE(24, 3) + 1,
          bytes.readUIntLE(27, 3) + 1,
        ]).toEqual([480, 160]);
        expect(bytes.toString("latin1").split("ANMF")).toHaveLength(3);
      }
      expect(Buffer.from(first)).toEqual(Buffer.from(second));
    },
  );

  it("rejects still formats", async () => {
    await expect(
      renderAnimation(SMOKE_NODE, "png" as AnimationFormat, SMOKE_OPTIONS),
    ).rejects.toThrow(/unsupported animation format: png/);
  });

  it("does not fetch remote image sources while encoding animation", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error());
    try {
      const card = container({
        children: [
          text("offline card"),
          image({
            src: "https://example.invalid/avatar.png",
            style: { width: 16, height: 16 },
          }),
        ],
      });
      const bytes = await renderAnimation(card, "gif");
      assertMagic("gif", bytes);
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
});
