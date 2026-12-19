import { fromJsx, renderSvg } from "@profile-bits/renderer";
import { createElement } from "react";
import { expect, it } from "vitest";
import { TopReposWidget } from "./github/widgets/top-repos/widget.js";
import { CodingWidget } from "./wakatime/widgets/coding/widget.js";

function checkBounds(svg: string) {
  const origins = [...svg.matchAll(/<use [^>]* x="([-\d.]+)" y="([-\d.]+)"/g)];
  expect(origins.length).toBeGreaterThan(40);
  expect(
    origins.filter(
      ([, x, y]) =>
        Number(x) < 10 || Number(x) > 470 || Number(y) < 14 || Number(y) > 155,
    ),
  ).toEqual([]);
}
it("fits eight ranked repositories with unabridged alternatives and an overflow count", async () => {
  const items = Array.from({ length: 16 }, (_, i) => ({
    title: `No. ${i + 1} ${"W".repeat(60)}`,
    meta: "10k stars",
  }));
  const svg = await renderSvg(
    await fromJsx(createElement(TopReposWidget, { items })),
  );
  checkBounds(svg);
  expect(svg).toContain("+8 more");
  expect(svg).toContain(items[7]?.title);
  expect(svg).not.toContain("No. 9 ");
});
it("shows all four WakaTime sections, totals, window and counts in a dense selection", async () => {
  const keys = ["languages", "editors", "projects", "os"] as const;
  const rows = Array.from({ length: 16 }, (_, i) => ({
    name: `${i + 1} ${"W".repeat(60)}`,
    totalSeconds: 5000,
  }));
  const svg = await renderSvg(
    await fromJsx(
      createElement(CodingWidget, {
        model: {
          totalText: "10 hrs",
          empty: false,
          windowLabel: "Last 7 Days · Aug 19, 2026 – Aug 26, 2026",
          totals: [
            { label: "avg", seconds: 10 },
            { label: "best", seconds: 9999 },
          ],
          series: [1, 0, 3, 1],
          slices: keys.map((key) => ({ key, rows })),
        },
      }),
    ),
  );
  checkBounds(svg);
  expect(svg.match(/\+15 more/g)).toHaveLength(4);
  expect(svg).toMatch(
    /WakaTime.*10 hrs.*Last 7 Days.*avg.*best.*Languages.*Editors.*Projects.*OS/,
  );
});
