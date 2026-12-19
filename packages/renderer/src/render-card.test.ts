import { text } from "@takumi-rs/helpers";
import { describe, expect, it } from "vitest";
import { renderCard } from "./render-card.js";

const card = text("profile-bits");

describe("renderCard", () => {
  it.each([
    ["svg", "svg", "image/svg+xml"],
    ["png", "png", "image/png"],
    ["jpeg", "jpeg", "image/jpeg"],
    ["ico", "ico", "image/x-icon"],
    ["webp", "webp", "image/webp"],
    ["gif", "gif", "image/gif"],
    ["apng", "png", "image/png"],
  ] as const)("labels the %s artifact", async (format, extension, mime) => {
    const encoded = await renderCard(card, format);
    expect(encoded).toMatchObject({ extension, mime });
    expect(encoded.contents.length).toBeGreaterThan(32);
  });

  it("keeps SVG baked when animation is enabled", async () => {
    const svg = await renderCard(card, "svg", { animated: true });
    expect(svg.extension).toBe("svg");
    expect(svg.mime).toBe("image/svg+xml");
    expect(svg.contents).toMatch(/^<svg\b/);
  });

  it("uses PNG metadata and an animation header for APNG", async () => {
    const apng = await renderCard(card, "apng");
    expect(apng.extension).toBe("png");
    expect(apng.mime).toBe("image/png");
    expect(Buffer.from(apng.contents).includes("acTL")).toBe(true);
  });

  it("uses the requested WebP motion setting", async () => {
    const still = await renderCard(card, "webp");
    const animated = await renderCard(card, "webp", { animated: true });
    for (const output of [still, animated]) {
      expect(output.extension).toBe("webp");
      expect(output.mime).toBe("image/webp");
      expect(Buffer.from(output.contents).toString("ascii", 8, 12)).toBe(
        "WEBP",
      );
    }
    expect(Buffer.from(still.contents).includes("ANIM")).toBe(false);
    expect(Buffer.from(animated.contents).includes("ANIM")).toBe(true);
  });
});
