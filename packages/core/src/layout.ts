import { stringify } from "yaml";
import { configDocument } from "./config.js";
import { planDashboard } from "./dashboard.js";
import {
  ConfigSchema,
  type Dashboard,
  type DashboardCard,
  type DashboardSource,
  type LayoutDocument,
  LayoutDocumentSchema,
  type PluginId,
  type WidgetId,
} from "./types.js";

type Cell = Pick<DashboardCard, "x" | "y" | "w" | "h">;
function overlaps(a: Cell, b: Cell) {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

/** Place displaced cards in reading order. Never mutate the saved document. */
export function firstFreeCell(
  columns: number,
  cards: readonly Cell[],
  w: number,
  h: number,
) {
  if (
    ![columns, w, h].every(Number.isInteger) ||
    columns > 16 ||
    w < 1 ||
    h < 1
  )
    throw new Error("Invalid grid size");
  for (let y = 0; y + h <= 24; y++) {
    for (let x = 0; x + w <= columns; x++) {
      const frame = { x, y, w, h };
      if (cards.every((c) => !overlaps(c, frame))) return frame;
    }
  }
  throw new Error("No space left. Reduce the size or remove a card.");
}

/** Shared motion for drag, step buttons and keyboard. Array order remains explicit. */
export function arrangeCard(
  board: Dashboard,
  id: string,
  change: Partial<Cell>,
): Dashboard {
  const old = board.cards.find((c) => c.id === id);
  if (!old) throw new Error("Unknown card");
  const next = { ...old, ...change };
  if (
    ![next.x, next.y, next.w, next.h].every(Number.isInteger) ||
    next.x < 0 ||
    next.y < 0 ||
    next.x + next.w > board.columns ||
    next.y + next.h > 24 ||
    next.w < 1 ||
    next.h < 1
  )
    throw new Error("Card outside grid");
  const fixed: Cell[] = [
    next,
    ...board.cards.filter((c) => c !== old && !overlaps(c, next)),
  ];
  const cards = board.cards.map((card) => {
    if (card === old) return next;
    if (!overlaps(card, next)) return card;
    const swap = { ...card, x: old.x, y: old.y };
    const frame =
      swap.x + swap.w <= board.columns &&
      swap.y + swap.h <= 24 &&
      fixed.every((c) => !overlaps(c, swap))
        ? swap
        : firstFreeCell(board.columns, fixed, card.w, card.h);
    fixed.push(frame);
    return { ...card, ...frame };
  });
  return { ...board, cards };
}

/** Reserved origins are placeholders only. Sample bindings never authorize acquisition. */
export function sampleSource(
  plugin: PluginId,
  widget: WidgetId,
  id: string,
): DashboardSource {
  const base = { plugin, id };
  if (widget === "demo" || plugin === "spotify" || plugin === "wakatime")
    return base;
  if (plugin === "github")
    return widget === "repo"
      ? { ...base, repo: "octocat/Hello-World" }
      : { ...base, user: "octocat" };
  if (widget === "chips")
    return { ...base, repo: "octocat/Hello-World", package: "typescript" };
  if (plugin === "rss" || widget === "json")
    return {
      ...base,
      url:
        plugin === "rss"
          ? "https://data.example/feed.xml"
          : "https://data.example/metrics.json",
    };
  if (["npm", "crates", "pypi"].includes(plugin))
    return {
      ...base,
      package:
        plugin === "crates"
          ? "serde"
          : plugin === "pypi"
            ? "requests"
            : "typescript",
    };
  return {
    ...base,
    user:
      plugin === "steam"
        ? "76561198000000000"
        : plugin === "bluesky"
          ? "example.bsky.social"
          : "sample",
  };
}

function layoutConfig(document: LayoutDocument) {
  const { bindings, dashboard, ...settings } = document;
  const ids = new Set(dashboard.sources.map((s) => s.id));
  if (Object.keys(bindings).some((id) => !ids.has(id)))
    throw new Error("Binding has no matching source");
  const sources = dashboard.sources.map((source) => {
    const binding = bindings[source.id];
    const cards = dashboard.cards.filter((c) => c.source === source.id);
    if (!binding || !cards.length)
      throw new Error("Missing binding or unused source " + source.id);
    if (binding !== "local") return source;
    if (
      source.plugin !== "http" ||
      cards.some((c) => c.widget !== "json") ||
      source.url
    )
      throw new Error("Local data needs a disconnected JSON source");
    // Satisfy the widget schema for offline layout planning. Never export this URL.
    return sampleSource("http", "json", source.id);
  });
  return ConfigSchema.parse({
    ...settings,
    plugins: {},
    dashboard: { ...dashboard, sources },
  });
}

/** Parsing never authorizes a fetch. Opening a file starts with an empty data session. */
export function parseLayout(value: unknown): LayoutDocument {
  const document = LayoutDocumentSchema.parse(value);
  planDashboard(layoutConfig(document));
  return document;
}

export function planLayout(document: LayoutDocument) {
  return planDashboard(layoutConfig(LayoutDocumentSchema.parse(document)));
}

/** A repeatable configuration carries no editor state or imported values. */
export function layoutYaml(document: LayoutDocument): string {
  const valid = parseLayout(document);
  for (const source of valid.dashboard.sources) {
    const cards = valid.dashboard.cards.filter((c) => c.source === source.id);
    if (cards.every((c) => c.widget === "demo")) continue;
    if (valid.bindings[source.id] !== "remote")
      throw new Error("Reconnect " + source.id + " to a repeatable source");
    if (source.url && /(?:^|\.)example\.?$/i.test(new URL(source.url).hostname))
      throw new Error("Replace the example URL for " + source.id);
  }
  return stringify(configDocument(layoutConfig(valid)));
}
