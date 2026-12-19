import {
  type DashboardCard,
  firstFreeCell,
  type LayoutDocument,
  parseLayout,
  sampleSource,
  type WidgetId,
} from "@profile-bits/core";
import { pluginForWidget } from "../preview/types";

export type Example = "portfolio" | "metric";

/** An explicit refresh applies to this source, its mappings and appearance.
 * Moving or renaming a file and editing unrelated cards keep their bytes.
 * Changing a URL or a mapping always requires a new fetch gesture. */
function sourceRequest(layout: LayoutDocument, id: string) {
  const { dashboard, theme, output_pair, format } = layout;
  const cards = dashboard.cards
    .filter((card) => card.source === id)
    .map((card) =>
      JSON.stringify([
        card.id,
        card.widget,
        card.options,
        card.label,
        card.theme ?? theme,
      ]),
    )
    .sort();
  return JSON.stringify([
    dashboard.sources.find((s) => s.id === id),
    output_pair,
    format,
    cards,
  ]);
}

export function retainFetches(
  next: LayoutDocument,
  previous: LayoutDocument,
  fetches: ReadonlyMap<string, number>,
) {
  if (!fetches.size) return fetches;
  return new Map(
    [...fetches].filter(
      ([id]) =>
        next.bindings[id] === "remote" &&
        sourceRequest(next, id) === sourceRequest(previous, id),
    ),
  );
}

export function initialLayout(example: Example): LayoutDocument {
  const common = {
    version: 1,
    theme: "light",
    format: "png",
    output_dir: "profile-bits",
  } as const;
  const frame = { x: 0, y: 0, w: 2, h: 1 };
  if (example === "metric")
    return parseLayout({
      ...common,
      output_pair: false,
      bindings: { metrics: "local" },
      dashboard: {
        filename: "dashboard",
        columns: 2,
        sources: [{ id: "metrics", plugin: "http" }],
        cards: [
          {
            ...frame,
            id: "metric",
            widget: "json",
            source: "metrics",
            filename: "metric",
            label: "My metric",
            options: { jmespath: "value" },
          },
        ],
      },
    });
  return parseLayout({
    ...common,
    output_pair: true,
    bindings: { first: "sample", second: "sample", metrics: "sample" },
    dashboard: {
      filename: "portfolio",
      columns: 4,
      sources: [
        sampleSource("github", "repo", "first"),
        { id: "second", plugin: "github", repo: "octocat/Spoon-Knife" },
        sampleSource("http", "json", "metrics"),
      ],
      cards: [
        {
          ...frame,
          id: "hello",
          source: "first",
          filename: "hello",
          widget: "repo",
          options: { avatar: false },
        },
        {
          ...frame,
          x: 2,
          id: "spoon",
          source: "second",
          filename: "spoon",
          widget: "repo",
          options: { avatar: false },
        },
        {
          ...frame,
          y: 1,
          id: "downloads",
          source: "metrics",
          filename: "downloads",
          widget: "json",
          label: "Downloads",
          options: { jmespath: "downloads" },
        },
        {
          ...frame,
          x: 2,
          y: 1,
          id: "builds",
          source: "metrics",
          filename: "builds",
          widget: "json",
          label: "Builds",
          options: { jmespath: "builds" },
        },
      ],
    },
  });
}

export function changeCard(
  layout: LayoutDocument,
  id: string,
  patch: Partial<DashboardCard>,
): LayoutDocument {
  const { dashboard } = layout;
  return {
    ...layout,
    dashboard: {
      ...dashboard,
      cards: dashboard.cards.map((card) =>
        card.id === id ? { ...card, ...patch } : card,
      ),
    },
  };
}

export function prune(layout: LayoutDocument): LayoutDocument {
  const { dashboard } = layout;
  const used = new Set(dashboard.cards.map((card) => card.source));
  return {
    ...layout,
    bindings: Object.fromEntries(
      Object.entries(layout.bindings).filter(([key]) => used.has(key)),
    ),
    dashboard: {
      ...dashboard,
      sources: dashboard.sources.filter((source) => used.has(source.id)),
    },
  };
}

/** Copies have independent settings. Sharing a source is a separate, visible choice. */
export function insertCard(
  layout: LayoutDocument,
  widget: WidgetId,
  copy?: DashboardCard,
): LayoutDocument {
  const { dashboard } = layout;
  const plugin = pluginForWidget(widget);
  const { cards } = dashboard;
  const stems = new Set(cards.map((card) => card.filename.toLowerCase()));
  stems.add(dashboard.filename.toLowerCase());
  let suffix = 1;
  let id: string;
  do {
    id = widget + "-" + suffix++;
  } while (
    cards.some((card) => card.id === id) ||
    stems.has(id) ||
    dashboard.sources.some((s) => s.id === id)
  );
  const source = copy
    ? dashboard.sources.find((s) => s.id === copy.source)
    : undefined;
  const frame = firstFreeCell(
    dashboard.columns,
    cards,
    copy?.w ?? 2,
    copy?.h ?? 1,
  );
  const options =
    widget === "json"
      ? { jmespath: "value" }
      : widget === "chips"
        ? { preset: "shieldcn", types: ["stars"] }
        : {};
  const card = {
    widget,
    options,
    ...copy,
    ...frame,
    id,
    filename: id,
    source: id,
  };
  return parseLayout({
    ...layout,
    bindings: {
      ...layout.bindings,
      [id]: source ? layout.bindings[source.id] : "sample",
    },
    dashboard: {
      ...dashboard,
      cards: [...cards, card],
      sources: [
        ...dashboard.sources,
        source ? { ...source, id } : sampleSource(plugin, widget, id),
      ],
    },
  });
}

export function reorder(
  layout: LayoutDocument,
  id: string,
  offset: number,
): LayoutDocument {
  const cards = layout.dashboard.cards.slice();
  const index = cards.findIndex((c) => c.id === id);
  if (index < 0 || index + offset < 0 || index + offset >= cards.length)
    return layout;
  const [item] = cards.splice(index, 1);
  cards.splice(index + offset, 0, item);
  return { ...layout, dashboard: { ...layout.dashboard, cards } };
}
