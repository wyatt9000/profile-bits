import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { parse } from "yaml";
import {
  arrangeCard,
  firstFreeCell,
  layoutYaml,
  parseLayout,
  parseYamlConfig,
  planDashboard,
  planLayout,
} from "./index.js";

const sample = () =>
  parseLayout({
    ...parse(
      readFileSync(
        new URL("../../../examples/portfolio.yml", import.meta.url),
        "utf8",
      ),
    ),
    bindings: { first: "sample", second: "sample", metrics: "sample" },
  });

it("swaps, expands and repacks without changing reading order or earlier state", () => {
  const doc = sample();
  const moved = arrangeCard(doc.dashboard, "hello", { x: 2 });
  expect(moved.cards.map((c) => c.x)).toEqual([2, 0, 0, 2]);
  const resized = arrangeCard(moved, "hello", { x: 0, w: 4, h: 2 });
  const reopened = parseLayout({ ...doc, dashboard: resized });
  expect(reopened.dashboard.cards.map((c) => c.id)).toEqual(
    doc.dashboard.cards.map((c) => c.id),
  );
  expect(reopened.dashboard.cards.map((c) => c.y)).toEqual([0, 2, 2, 3]);
  expect(doc).toEqual(sample());
  expect(() => arrangeCard(moved, "hello", { x: -1 })).toThrow();
  expect(() => firstFreeCell(4, [{ x: 0, y: 0, w: 4, h: 24 }], 1, 1)).toThrow();
});

it("reopens sample and disconnected data without silently scheduling an example URL", () => {
  const doc = sample();
  expect(() => layoutYaml(doc)).toThrow(/Reconnect/);
  doc.bindings.metrics = "local";
  expect(() => planLayout(doc)).toThrow(/disconnected/);
  delete doc.dashboard.sources[2].url;
  const reopened = parseLayout(JSON.parse(JSON.stringify(doc)));
  expect(reopened.bindings.metrics).toBe("local");
  expect(planLayout(reopened).files[0].filename).toBe("portfolio.png");
  expect(() => layoutYaml(reopened)).toThrow();
  expect(() => parseLayout({ ...doc, localData: { private: true } })).toThrow();
  expect(() =>
    parseLayout({ ...doc, bindings: { ...doc.bindings, other: "sample" } }),
  ).toThrow();
  expect(() =>
    parseLayout({ ...doc, bindings: { ...doc.bindings, first: "local" } }),
  ).toThrow();
});
it("rebuilds identical frames and paths from YAML with no editor bindings", () => {
  const doc = sample();
  doc.bindings = { first: "remote", second: "remote", metrics: "remote" };
  expect(() => layoutYaml(doc)).toThrow(/example URL/);
  doc.dashboard.sources[2].url = "https://metrics.example.org/data.json";
  const yaml = layoutYaml(doc);
  expect(yaml).not.toMatch(/plugins|bindings/);
  expect(planDashboard(parseYamlConfig(yaml))).toEqual(planLayout(doc));
});
