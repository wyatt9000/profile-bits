import { expect, it } from "vitest";
import { type Composition, compositeNode } from "./composite.js";
import { getRenderer, getWasmRenderer } from "./fonts.js";
import {
  container,
  DARK_THEME,
  LIGHT_THEME,
  renderCard,
  renderComposite,
  text,
} from "./index.js";
import { render } from "./render.js";
import { renderSvg } from "./render-svg.js";

const frame = { width: 480, height: 160 };
const extent = { x: 0, y: 0, width: 240, height: 80 };

it("embeds the supplied PNG and baked SVG bytes in order on both backends", async () => {
  const card = { type: "text", text: "A & B" } as const;
  const png = await render(card, "png");
  const svg = new TextEncoder().encode(await renderSvg(card));
  const layout = compositeNode({
    ...frame,
    background: "#123456",
    cards: [
      { ...extent, x: 240, bytes: png, description: "First & last" },
      { ...extent, y: 80, bytes: svg, description: "Pinned projects" },
    ],
  });
  expect(await renderSvg(layout)).toContain(
    "<desc>First &amp; last · Pinned projects</desc>",
  );
  for (const backend of [await getRenderer(), await getWasmRenderer()]) {
    const result = await backend.renderSvg(layout, frame);
    const images = [...result.matchAll(/<image\b[^>]+>/g)].map(([tag]) => tag);
    expect(images).toHaveLength(2);
    expect(images[0]).toContain('x="240" y="0" width="240" height="80"');
    expect(images[0]).toContain(Buffer.from(png).toString("base64"));
    expect(images[1]).toContain('x="0" y="80" width="240" height="80"');
    expect(images[1]).toContain(Buffer.from(svg).toString("base64"));
  }
});

it("rejects invalid dimensions, overflow and externally referenced imagery", () => {
  const input: Composition = {
    ...frame,
    background: "#abcdef",
    cards: [{ ...extent, bytes: new Uint8Array() }],
  };
  for (const width of [0, 0.25, NaN, 4097]) {
    expect(() => compositeNode({ ...input, width })).toThrow(RangeError);
  }
  expect(() => compositeNode({ ...input, width: 3000, height: 3000 })).toThrow(
    RangeError,
  );
  expect(() => compositeNode({ ...input, cards: [] })).toThrow(RangeError);
  expect(() =>
    compositeNode({ ...input, cards: Array(33).fill(input.cards[0]) }),
  ).toThrow(RangeError);
  expect(() => compositeNode({ ...input, width: 239 })).toThrow(RangeError);
  for (const markup of [
    "<script/>",
    "<style/>",
    "<animateTransform/>",
    '<use href="https://example.invalid/image.svg" />',
    '<image onload="alert(0)" />',
    '<rect fill="url(https://example.invalid/paint)" />',
  ]) {
    const bytes = new TextEncoder().encode(`<svg>${markup}</svg>`);
    expect(() =>
      compositeNode({ ...input, cards: [{ ...extent, bytes }] }),
    ).toThrow(/baked SVG/);
  }
});

it.each([LIGHT_THEME, DARK_THEME])(
  "keeps paired backgrounds and conflicting selectors isolated on $bg",
  async (palette) => {
    const tile = container({
      className: "tile",
      style: { width: "100%", height: "100%" },
      children: [text("Same glyphs")],
    });
    const cards = await Promise.all(
      ["#123456", "#fedcba"].map(async (color, index) => {
        const stylesheets = [`.tile { background-color: ${color}; }`];
        const current = await renderCard(tile, "svg", { stylesheets });
        expect(current.contents).toContain(`fill="${color}"`);
        return {
          x: index * 488,
          y: 0,
          width: 480,
          height: 320,
          bytes: Buffer.from(current.contents),
          description: index ? "Projects by stars" : "Pinned & selected",
        };
      }),
    );
    const input = { width: 968, height: 320, background: palette.bg, cards };
    const svg = await renderComposite({ ...input, format: "svg" });
    const decoded = new TextDecoder().decode(svg);
    expect(decoded).toContain('viewBox="0 0 968 320"');
    expect(decoded).toContain(
      "<title>Dashboard with 2 cards</title><desc>Pinned &amp; selected · Projects by stars</desc>",
    );
    // Takumi shortens six-digit white to the equivalent CSS shorthand.
    expect(decoded.replace('fill="#fff"', 'fill="#ffffff"')).toContain(
      `fill="${palette.bg}"`,
    );
    expect(decoded).not.toMatch(
      /<(style|animate\w*|foreignObject|script|set)\b/i,
    );
    for (const [i, card] of cards.entries()) {
      expect(decoded).toContain(
        `x="${i * 488}" y="80" width="480" height="160"`,
      );
      expect(decoded).toContain(card.bytes.toString("base64"));
    }
    expect(await renderComposite({ ...input, format: "svg" })).toEqual(svg);
    const png = await renderComposite({ ...input, format: "png" });
    const bytes = Buffer.from(png);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
      968, 320,
    ]);
    expect(await renderComposite({ ...input, format: "png" })).toEqual(png);
  },
);

it.each(["apng", "gif", "webp", "ico", "jpeg"] as const)(
  "refuses %s as a composite format or source",
  async (format) => {
    const content = await renderCard(text("Metric"), format, {
      animated: true,
    });
    const input = {
      ...frame,
      background: "#abc",
      cards: [{ ...extent, bytes: Buffer.from(content.contents) }],
    };
    await expect(
      renderComposite({ ...input, format: format as "png" }),
    ).rejects.toThrow(/still SVG or PNG/);
    await expect(renderComposite({ ...input, format: "png" })).rejects.toThrow(
      /PNG or baked SVG/,
    );
  },
);
