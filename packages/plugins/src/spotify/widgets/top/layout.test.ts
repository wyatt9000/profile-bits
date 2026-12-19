import { render, renderSvg, renderWasmLayout } from "@profile-bits/renderer";
import { expect, it } from "vitest";
import { buildTopCard } from "./render.js";

it.each(["light", "dark"] as const)(
  "keeps the fifth track visible and reports overflow in %s",
  async (theme) => {
    const card = (last: string) =>
      buildTopCard({
        theme,
        options: { limit: 8 },
        payload: {
          top_tracks: {
            items: Array.from({ length: 8 }, (_, i) => ({
              name: i === 4 ? last : `${i + 1} ${"Wide title ".repeat(10)}`,
              artists: "Artist name ".repeat(7),
              album: { images: [{ url: "https://album.example/image.png" }] },
            })),
          },
        },
      });
    const first = await card("Last one");
    const other = await card("Fifth");
    const svg = await renderSvg(first);
    expect(svg).toMatch(/<desc>Spotify top tracks \+3 more.*#5 · Last one/);
    const ys = [...svg.matchAll(/<use [^>]+ y="([-\d.]+)"/g)].map((m) =>
      Number(m[1]),
    );
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(16);
    expect(Math.max(...ys)).toBeLessThan(156);
    expect(
      Buffer.from(await render(first, "png")).equals(
        await render(other, "png"),
      ),
    ).toBe(false);
    expect(
      Buffer.from(await renderWasmLayout(first)).equals(
        await renderWasmLayout(other),
      ),
    ).toBe(false);
  },
);
