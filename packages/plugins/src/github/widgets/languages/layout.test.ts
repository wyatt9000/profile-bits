import { type Node, render, renderWasmLayout } from "@profile-bits/renderer";
import { expect, it } from "vitest";
import { buildLanguagesCard } from "./render.js";

async function card(
  theme: "light" | "dark",
  count: number,
  changed = 0,
  limit = count,
) {
  const languages = Array.from({ length: count }, (_, i) => ({
    name: changed === i + 1 ? "Changed" : `Lang ${i + 1}`,
    bytes: 100 - i,
  }));
  return (
    await buildLanguagesCard({
      theme,
      payload: { languages },
      options: { limit, min_pct: 0 },
    })
  ).node;
}

for (const [backend, png] of [
  ["default", (node: Node) => render(node, "png")],
  ["WASM", renderWasmLayout],
] as const) {
  for (const theme of ["light", "dark"] as const) {
    it.each([8, 16])(
      `${backend} ${theme} PNG changes for every visible language position of %i`,
      async (count) => {
        const node = await card(theme, count);
        const baseline = Buffer.from(await png(node));
        const changed = [];
        for (let position = 1; position <= count; position++) {
          if (!baseline.equals(await png(await card(theme, count, position)))) {
            changed.push(position);
          }
        }
        expect(changed).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
        if (count === 16) {
          expect(JSON.stringify(node)).toContain("+8 more");
          // A different selection limit changes only the count, never the weights.
          expect(
            baseline.equals(await png(await card(theme, count, 0, 15))),
          ).toBe(false);
        }
      },
      30_000,
    );
  }
}
