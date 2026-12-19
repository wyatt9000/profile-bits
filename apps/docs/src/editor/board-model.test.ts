import { parseLayout, planLayout } from "@profile-bits/core";
import { expect, it } from "vitest";
import { PREVIEW_WIDGET_IDS } from "../preview/types";
import {
  changeCard,
  initialLayout,
  insertCard,
  prune,
  reorder,
  retainFetches,
} from "./board-model";

it("retains a move and a truly independent clone without changing any other request", () => {
  const doc = initialLayout("portfolio");
  const first = doc.dashboard.cards[0];
  const copy = insertCard(doc, "repo", first);
  const clone = copy.dashboard.cards.at(-1);
  if (!clone) throw new Error("Missing clone");
  expect(clone.source).not.toBe(first.source);
  const source = copy.dashboard.sources.at(-1);
  if (!source) throw new Error("Missing independent source");
  source.repo = "fixture/second";
  const edited = changeCard(copy, clone.id, { theme: "dark" });
  expect(planLayout(edited).cards.slice(0, 4)).toEqual(planLayout(doc).cards);
  const reordered = reorder(edited, clone.id, -1);
  expect(parseLayout(reordered).dashboard.cards[3]).toEqual({
    ...clone,
    theme: "dark",
  });
  expect(reordered.dashboard.cards[3].y).toBe(2);
  const changed = changeCard(reordered, clone.id, { source: first.source });
  expect(prune(changed).dashboard.sources).toHaveLength(3);
});

it.each(PREVIEW_WIDGET_IDS)(
  "adds the registered %s sample to a real mixed board",
  (widget) => {
    const doc = insertCard(initialLayout("portfolio"), widget);
    const copy = parseLayout(JSON.parse(JSON.stringify(doc)));
    const plan = planLayout(copy);
    expect(plan.cards.at(-1)?.card.widget).toBe(widget);
    expect(plan.cards.at(-1)?.files).toHaveLength(2);
    expect(plan.cards).toHaveLength(5);
  },
);

it("opens a single disconnected metric with an editable field role", () => {
  const doc = initialLayout("metric");
  expect(doc.bindings.metrics).toBe("local");
  expect(planLayout(doc).files[0]).toMatchObject({ width: 480, height: 160 });
  expect(doc.dashboard.sources[0]).not.toHaveProperty("url");
});

it("requires a fresh fetch only for the source whose inputs changed", () => {
  const board = initialLayout("portfolio");
  board.bindings.metrics = "remote";
  const auth = new Map([["metrics", 2]]);
  const moved = changeCard(board, "downloads", { x: 2, filename: "views" });
  expect(retainFetches(reorder(moved, "builds", -1), board, auth)).toEqual(
    auth,
  );
  expect(
    retainFetches(changeCard(board, "hello", { theme: "dark" }), board, auth),
  ).toEqual(auth);
  const reconnected = structuredClone(board);
  reconnected.dashboard.sources[2].url =
    "https://other.example.org/metrics.json";
  expect(retainFetches(reconnected, board, auth).size).toBe(0);
  expect(
    retainFetches(
      changeCard(board, "downloads", { options: { jmespath: "visits" } }),
      board,
      auth,
    ).size,
  ).toBe(0);
  expect(
    retainFetches(
      { ...board, bindings: { ...board.bindings, metrics: "local" } },
      board,
      auth,
    ).size,
  ).toBe(0);
});
