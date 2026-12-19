import {
  type DashboardFile,
  type LayoutDocument,
  type PlannedCard,
  planLayout,
  type ThemeMember,
  themeMembersFor,
} from "@profile-bits/core";
import { compositeNode } from "@profile-bits/renderer/composite";
import { resolveTheme, THEME_REGISTRY } from "@profile-bits/themes";
import { jsonTemplate } from "../../../../packages/plugins/src/http/widgets/json/template";
import { pickOptions, pickPublicHttpsUrl } from "../preview/permalink";
import type {
  DashboardMetric,
  PreviewResponse,
  WidgetPreviewRequest,
} from "../preview/types";
import { postPreview } from "../preview/use-preview";
import { type LocalDocument, mapField, SAMPLE_METRICS } from "./local-data";
import { createLocalRenderer, type LocalRenderer } from "./local-render";

export type BoardFile = DashboardFile & {
  cardId?: string;
  url: string;
  summary: string;
  source: "sample" | "local" | "fetched" | "mixed";
};

type Art = Pick<BoardFile, "summary" | "source"> & {
  bytes: Uint8Array<ArrayBuffer>;
};
type Cached = Art & { url: string };
type Ready = ReadonlyMap<string, Cached[]>;
type Item = {
  entry: PlannedCard;
  key: string;
  local?: LocalDocument;
  source: "sample" | "local" | "fetched";
};

const revisions = new WeakMap<LocalDocument, number>();
let revision = 0;
function version(doc?: LocalDocument) {
  if (!doc) return 0;
  if (!revisions.has(doc)) revisions.set(doc, ++revision);
  return revisions.get(doc);
}

export function prepareBoard(
  layout: LayoutDocument,
  locals: ReadonlyMap<string, LocalDocument>,
  fetches?: ReadonlyMap<string, number>,
) {
  const plan = planLayout(layout);
  const items = plan.cards.map((entry): Item => {
    const { card, source } = entry;
    const binding = layout.bindings[source.id];
    const local = binding === "local" ? locals.get(source.id) : undefined;
    const fetch =
      binding === "remote" && (card.widget === "json" || card.widget === "feed")
        ? fetches?.get(source.id)
        : undefined;
    // No raw data in cache keys. A move or rename leaves the artwork intact.
    const key = JSON.stringify([
      card.id,
      card.widget,
      card.label,
      card.options,
      source,
      binding,
      version(local),
      fetch,
      entry.config.theme,
      layout.output_pair,
      layout.format,
    ]);
    return {
      entry,
      key,
      local,
      source:
        binding === "local"
          ? "local"
          : fetch !== undefined
            ? "fetched"
            : "sample",
    };
  });
  // If a selected mapping changes, all cards using its source need a fresh
  // snapshot. Other sources and moves within the board retain their artwork.
  const sources = Map.groupBy(
    items.filter(
      (item) => item.source === "fetched" && item.entry.card.widget === "json",
    ),
    (item) => item.entry.source.id,
  );
  for (const metrics of sources.values()) {
    if (metrics.length < 2) continue;
    const snapshot = metrics.map((item) => item.key).sort();
    for (const item of metrics)
      item.key = JSON.stringify([item.entry.card.id, snapshot]);
  }
  const boardKey = JSON.stringify([
    plan.width,
    plan.height,
    plan.members,
    items.map(({ key, entry }) => [key, entry.rect]),
  ]);
  return { layout, plan, items, boardKey, sources };
}
type Request = ReturnType<typeof prepareBoard>;

export function currentFiles(request: Request, ready: Ready): BoardFile[] {
  const output: BoardFile[] = [];
  function append(key: string, files: DashboardFile[], cardId?: string) {
    const records = ready.get(key);
    if (!records) return;
    for (const [i, file] of files.entries()) {
      const { url, summary, source } = records[i];
      output.push({
        ...file,
        url,
        summary,
        source,
        ...(cardId ? { cardId } : {}),
      });
    }
  }
  for (const { key, entry } of request.items)
    append(key, entry.files, entry.card.id);
  append(request.boardKey, request.plan.files);
  return output;
}

class BoardError extends Error {}
function palette({ theme }: ThemeMember) {
  return typeof theme === "string"
    ? resolveTheme(theme, THEME_REGISTRY)
    : theme;
}

async function metric(
  item: Item,
  layout: LayoutDocument,
  renderer: LocalRenderer,
  signal: AbortSignal,
): Promise<Art[]> {
  const {
    entry: { card, config },
    source,
    local,
  } = item;
  if (source === "local" && !local)
    throw new BoardError("Reconnect this card to local JSON.");
  const path = config.plugins.http?.widgets?.json?.jmespath ?? "@";
  const selection = mapField(local ? local.data : SAMPLE_METRICS, path);
  if ("error" in selection) throw new BoardError(selection.error);
  const label = card.label ?? "JSON";
  return Promise.all(
    themeMembersFor(config).map(async (member) => {
      const node = jsonTemplate({
        value: selection.value,
        empty: selection.empty,
        label,
        theme: palette(member),
      });
      const bytes = await renderer.render(
        { node, format: layout.format },
        signal,
      );
      return { source, bytes, summary: `${label} · ${selection.preview}` };
    }),
  );
}

function previewRequest(
  item: Item,
  layout: LayoutDocument,
): WidgetPreviewRequest {
  if (item.source === "local")
    throw new BoardError("Local sources require a JSON card.");
  const { card, source } = item.entry;
  const url =
    item.source === "fetched" ? pickPublicHttpsUrl(source.url) : undefined;
  if (item.source === "fetched" && !url)
    throw new BoardError("Choose a public HTTPS URL without credentials.");
  // Blank user selects the fixture-only server branch. Only the explicitly
  // authorized feed or JSON card may carry a URL. Never forward the layout.
  const options = pickOptions({
    [card.widget]: {
      ...(card.widget === "json" ? {} : card.options),
      ...(card.widget === "repo" ? { repo: source.repo } : {}),
      ...(url ? { url } : {}),
    },
  });
  return {
    scope: "widget",
    plugin: source.plugin,
    widget: card.widget,
    user: "",
    options,
    theme: card.theme ?? layout.theme,
    output_pair: layout.output_pair,
    format: layout.format,
  };
}

function describe(item: Item) {
  const { card, source } = item.entry;
  if (card.widget === "repo") return `Repository · ${source.repo}`;
  if (card.widget === "top-repos")
    return card.options?.source === "pinned"
      ? "Pinned projects"
      : "Projects ranked by stars";
  return card.label ?? `${source.plugin} · ${card.widget.replaceAll("-", " ")}`;
}

function mime(format: LayoutDocument["format"]) {
  return format === "svg" ? "image/svg+xml" : "image/png";
}
function serverCards(
  item: Item,
  layout: LayoutDocument,
  preview: PreviewResponse | undefined,
  index: number,
): Art[] {
  const expected = item.source === "fetched" ? "live" : "fixture";
  if (index >= 0 && preview?.provenance === "rate_limited")
    throw new BoardError("Public source rate limited. Try again later.");
  if (index >= 0 && preview?.missing?.includes(`metric-${index}`))
    throw new BoardError(
      "Field not found. Choose another field or correct its path.",
    );
  const files =
    index >= 0
      ? preview?.files.filter((f) => f.dashboardIndex === index)
      : preview?.files;
  if (
    !preview ||
    preview.provenance !== expected ||
    (index < 0 && preview.missing?.length) ||
    files?.length !== item.entry.files.length
  )
    throw new BoardError(
      item.source === "fetched"
        ? "Could not fetch this public source. Check the URL and retry."
        : "Sample unavailable. Try again.",
    );
  return item.entry.files.map((file) => {
    const selected = files.find(
      (candidate) => candidate.polarity === file.polarity,
    );
    if (
      !selected ||
      selected.source !== expected ||
      selected.widget !== item.entry.card.widget ||
      selected.mime !== mime(layout.format) ||
      selected.animated ||
      selected.width !== file.width ||
      selected.height !== file.height ||
      !selected.bytesBase64
    )
      throw new BoardError("Incomplete preview. Try again.");
    const bytes = Uint8Array.from(atob(selected.bytesBase64), (c) =>
      c.charCodeAt(0),
    );
    return {
      source: item.source,
      bytes,
      summary: selected.summary || describe(item),
    };
  });
}

async function compose(
  request: Request,
  ready: Ready,
  renderer: LocalRenderer,
  signal: AbortSignal,
): Promise<Art[]> {
  const { plan } = request;
  return Promise.all(
    plan.members.map(async (member, i): Promise<Art> => {
      const sources = new Set<BoardFile["source"]>();
      const cards = request.items.map(({ key, entry }) => {
        const art = ready.get(key)?.[i];
        if (!art)
          throw new BoardError("Wait for all cards before downloading.");
        sources.add(art.source);
        return { ...entry.rect, bytes: art.bytes, description: art.summary };
      });
      const { width, height, format } = plan;
      const node = compositeNode({
        width,
        height,
        cards,
        background: palette(member).bg,
      });
      const bytes = await renderer.render(
        { node, width, height, format },
        signal,
      );
      return {
        bytes,
        summary: cards.map((card) => card.description).join(". "),
        source: sources.size === 1 ? [...sources][0] : "mixed",
      };
    }),
  );
}

/** Keep just the current generation. Revoke removed URLs and retain downloads
 * for cards unaffected by edits, moves, and failures elsewhere on the board. */
export function createBoardRenderer(create = createLocalRenderer) {
  const ready = new Map<string, Cached[]>();
  let renderer: LocalRenderer | undefined;
  function worker() {
    renderer ??= create();
    return renderer;
  }
  function retain(keys: Set<string>) {
    for (const [key, records] of ready) {
      if (keys.has(key)) continue;
      for (const file of records) URL.revokeObjectURL(file.url);
      ready.delete(key);
    }
  }
  async function render(request: Request, signal: AbortSignal) {
    const { layout, items, boardKey, sources } = request;
    signal.throwIfAborted();
    const retained = new Set([...items.map((item) => item.key), boardKey]);
    for (const metrics of sources.values()) {
      if (metrics.every((item) => ready.has(item.key))) continue;
      for (const item of metrics) retained.delete(item.key);
      retained.delete(boardKey);
    }
    retain(retained);
    const snapshots = new Map<string, ReturnType<typeof postPreview>>();
    function fetchMetrics(sourceId: string, metrics: Item[]) {
      const pending = snapshots.get(sourceId);
      if (pending) return pending;
      const dashboardMetrics = metrics.map(
        ({ entry: { card, config } }): DashboardMetric => ({
          label: card.label ?? "JSON",
          path: config.plugins.http?.widgets?.json?.jmespath?.trim() ?? "@",
          theme: card.theme ?? layout.theme,
        }),
      );
      const result = postPreview(previewRequest(metrics[0], layout), {
        signal,
        dashboardMetrics,
      });
      snapshots.set(sourceId, result);
      return result;
    }
    function save(key: string, art: Art[]) {
      signal.throwIfAborted();
      ready.set(
        key,
        art.map((file) => ({
          ...file,
          url: URL.createObjectURL(
            new Blob([file.bytes], { type: mime(layout.format) }),
          ),
        })),
      );
    }
    let error: string | undefined;
    const tasks = items.values();
    async function run() {
      for (const item of tasks) {
        signal.throwIfAborted();
        if (ready.has(item.key)) continue;
        const { card } = item.entry;
        try {
          if (card.widget === "json" && item.source !== "fetched") {
            save(item.key, await metric(item, layout, worker(), signal));
          } else {
            const metrics = sources.get(card.source);
            const index = metrics?.indexOf(item) ?? -1;
            const result =
              metrics && index >= 0
                ? fetchMetrics(card.source, metrics)
                : postPreview(previewRequest(item, layout), { signal });
            save(item.key, serverCards(item, layout, await result, index));
          }
        } catch (cause) {
          signal.throwIfAborted();
          const detail =
            cause instanceof BoardError
              ? cause.message
              : "Could not render this card. Try again.";
          error ??= `${card.id} · ${detail}`;
        }
      }
    }
    // Stay below the preview route's four-request ceiling.
    await Promise.all([run(), run()]);
    if (!error && !ready.has(boardKey)) {
      try {
        save(boardKey, await compose(request, ready, worker(), signal));
      } catch {
        signal.throwIfAborted();
        error = "Could not assemble this dashboard. Try again.";
      }
    }
    return { ready: new Map(ready), error };
  }
  function restart() {
    renderer?.dispose();
    renderer = undefined;
  }
  function invalidateFetch() {
    retain(
      new Set(
        [...ready]
          .filter(
            ([, art]) =>
              art[0].source !== "fetched" && art[0].source !== "mixed",
          )
          .map(([key]) => key),
      ),
    );
  }
  return {
    render,
    restart,
    invalidateFetch,
    dispose() {
      restart();
      retain(new Set());
    },
  };
}
