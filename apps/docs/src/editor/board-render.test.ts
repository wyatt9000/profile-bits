import type { LayoutDocument } from "@profile-bits/core";
import type { BrowserRenderRequest } from "@profile-bits/renderer/browser";
import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../../app/api/preview/route";
import type { WidgetPreviewRequest } from "../preview/types";
import { previewPermalink } from "../preview/use-preview";
import { initialLayout } from "./board-model";
import {
  createBoardRenderer,
  currentFiles,
  prepareBoard,
} from "./board-render";
import { parseLocalDocument } from "./local-data";

const upstream = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock("@profile-bits/integrations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@profile-bits/integrations")>()),
  createHttpClient: () => ({ fetchJson: upstream }),
}));

const draw = vi.fn(
  async (_request: BrowserRenderRequest, _signal?: AbortSignal) =>
    new TextEncoder().encode(
      '<svg width="480" height="160"><rect width="480" height="160"/></svg>',
    ),
);
function createSession() {
  return createBoardRenderer(() => ({
    render: draw,
    ready: async () => {},
    dispose: vi.fn(),
    memoryBytes: 1024,
  }));
}
const signal = new AbortController().signal;
const refreshMetrics = new Map([["metrics", 1]]);
function read(input: unknown) {
  const result = parseLocalDocument(JSON.stringify(input));
  if ("error" in result) throw new Error(result.error);
  return result.document;
}
function preview(live = false) {
  const post = vi.fn(async (_endpoint: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body)) as WidgetPreviewRequest;
    const source = live ? "live" : "fixture";
    return Response.json({
      provenance: source,
      generatedAt: "2026-01-01",
      files: (request.output_pair ? ["light", "dark"] : ["light"]).map(
        (polarity) => ({
          id: request.widget,
          ...(request.widget === "json" ? { dashboardIndex: 0 } : {}),
          widget: request.widget,
          mime: "image/svg+xml",
          source,
          polarity,
          width: 480,
          height: 160,
          bytesBase64: btoa(
            `<svg width="480" height="160"><desc>${request.widget}</desc></svg>`,
          ),
        }),
      ),
    });
  });
  vi.stubGlobal("fetch", post);
  return post;
}
function portfolio(): LayoutDocument {
  const layout = initialLayout("portfolio");
  layout.format = "svg";
  layout.bindings.metrics = "local";
  layout.dashboard.sources[2] = { id: "metrics", plugin: "http" };
  layout.dashboard.cards[2].options = { jmespath: "PRIVATE_PATH" };
  return layout;
}

afterEach(() => {
  draw.mockClear();
  upstream.mockReset();
  vi.unstubAllGlobals();
});

function remoteMetric() {
  const layout = initialLayout("metric");
  layout.bindings.metrics = "remote";
  layout.format = "svg";
  layout.dashboard.sources[0].url = "https://data.example/value.json";
  layout.dashboard.cards[0].label = "Revenue";
  layout.dashboard.cards[0].options = { jmespath: "amount" };
  return layout;
}

// Bridge only the same-origin POST. The real route, renderPreview and raster/SVG
// encoders run unchanged. The only upstream client is a synthetic JSON source.
function connectRoute() {
  const origin = "http://localhost:3000";
  const post = vi.fn(async (path: string, init: RequestInit) => {
    if (path !== "/api/preview") throw new Error("unexpected external call");
    const headers = new Headers(init.headers);
    headers.set("origin", origin);
    return POST(new Request(origin + path, { ...init, headers }));
  });
  vi.stubGlobal("fetch", post);
  return post;
}

it.each([null, false, 0])(
  "keeps a remote dashboard label and its mapped %j value on the actual POST",
  async (value) => {
    const layout = remoteMetric();
    const board = createSession();
    upstream.mockResolvedValue({ amount: value, other: "UNSELECTED" });
    const post = connectRoute();
    const request = prepareBoard(layout, new Map(), refreshMetrics);
    const result = await board.render(request, signal);
    const files = currentFiles(request, result.ready);
    expect(result.error).toBeUndefined();
    expect(files).toHaveLength(2);
    expect(files[0]).toMatchObject({
      source: "fetched",
      summary: `Revenue · ${value}`,
    });
    expect(upstream).toHaveBeenCalledExactlyOnceWith({
      url: "https://data.example/value.json",
      auth: "none",
    });
    const body = JSON.parse(String(post.mock.calls[0][1].body));
    expect(body.dashboardMetrics).toEqual([
      { path: "amount", label: "Revenue", theme: "light" },
    ]);
    expect(previewPermalink(body).toString()).not.toMatch(
      /amount|Revenue|dashboardMetrics/,
    );
    const artwork = Buffer.from(
      result.ready.get(request.items[0].key)?.[0].bytes ?? [],
    ).toString();
    expect(artwork).toContain(
      `<title>Revenue</title><desc>Revenue · ${value}</desc>`,
    );
    expect(artwork).not.toMatch(/No data|UNSELECTED/);
    board.dispose();
  },
);

it("rejects a missing remote field, rate limiting and bad JSON without substituting sample files", async () => {
  connectRoute();
  const board = createSession();
  const request = prepareBoard(remoteMetric(), new Map(), refreshMetrics);
  upstream
    .mockResolvedValueOnce({})
    .mockRejectedValueOnce({ status: 429 })
    .mockRejectedValueOnce({ code: "invalid_json" })
    .mockResolvedValueOnce({ amount: 0 });
  for (const message of [/Field not found/, /rate limited/, /public source/]) {
    const failed = await board.render(request, signal);
    expect(failed.error).toMatch(message);
    expect(currentFiles(request, failed.ready)).toEqual([]);
    board.invalidateFetch();
  }
  const fixed = await board.render(request, signal);
  expect(currentFiles(request, fixed.ready)[0].summary).toBe("Revenue · 0");
  expect(upstream).toHaveBeenCalledTimes(4);
  board.dispose();
});

it("takes a single source snapshot per fetch and keeps independent downloads on edits and retry", async () => {
  const post = connectRoute();
  const board = createSession();
  const layout = remoteMetric();
  layout.output_pair = true;
  const first = layout.dashboard.cards[0];
  layout.dashboard.cards.push({
    ...first,
    id: "second",
    filename: "second",
    label: "Count",
    options: { jmespath: "count" },
    y: 1,
  });
  layout.dashboard.sources.push({ id: "other", plugin: "http" });
  layout.bindings.other = "local";
  layout.dashboard.cards.push({
    ...first,
    source: "other",
    id: "local",
    filename: "local",
    label: "PRIVATE_LABEL",
    options: { jmespath: "PRIVATE_PATH" },
    y: 2,
  });
  const locals = new Map([["other", read({ PRIVATE_PATH: "PRIVATE_VALUE" })]]);
  let snapshot = 0;
  upstream.mockImplementation(async () => {
    snapshot++;
    return { amount: snapshot, count: snapshot, next: snapshot };
  });
  const sample = prepareBoard(layout, locals);
  await board.render(sample, signal);
  expect(post).not.toHaveBeenCalled();
  const cold = prepareBoard(layout, locals, refreshMetrics);
  const initial = await board.render(cold, signal);
  const files = currentFiles(cold, initial.ready);
  expect(files).toHaveLength(8);
  expect(files.slice(0, 4).map((f) => f.summary)).toEqual([
    "Revenue · 1",
    "Revenue · 1",
    "Count · 1",
    "Count · 1",
  ]);
  const warm = await board.render(cold, signal);
  expect(currentFiles(cold, warm.ready)).toEqual(files);
  expect(upstream).toHaveBeenCalledOnce();

  const edit = structuredClone(layout);
  edit.dashboard.cards[1].label = "Next";
  edit.dashboard.cards[1].options = { jmespath: "next" };
  const changed = prepareBoard(edit, locals, refreshMetrics);
  expect(currentFiles(changed, warm.ready)).toEqual(files.slice(4, 6));
  const updated = await board.render(changed, signal);
  const revised = currentFiles(changed, updated.ready);
  expect(revised[0].summary).toBe("Revenue · 2");
  expect(revised[2].summary).toBe("Next · 2");
  expect(revised.slice(4, 6)).toEqual(files.slice(4, 6));
  board.invalidateFetch();
  const retry = await board.render(changed, signal);
  expect(currentFiles(changed, retry.ready)[0].summary).toBe("Revenue · 3");
  expect(upstream).toHaveBeenCalledTimes(3);
  expect(post).toHaveBeenCalledTimes(3);
  expect(JSON.stringify(post.mock.calls)).not.toMatch(
    /PRIVATE_|"headers":.*[Aa]uthorization/,
  );
  upstream.mockResolvedValueOnce({ amount: 0 });
  board.invalidateFetch();
  const partial = await board.render(changed, signal);
  const downloads = currentFiles(changed, partial.ready);
  expect(partial.error).toMatch(/second.*Field not found/);
  expect(downloads.map((f) => f.summary)).toEqual([
    "Revenue · 0",
    "Revenue · 0",
    files[4].summary,
    files[5].summary,
  ]);
  expect(downloads.slice(2)).toEqual(files.slice(4, 6));
  expect(upstream).toHaveBeenCalledTimes(4);
  board.dispose();
});

it("fetches and refreshes each public source independently", async () => {
  connectRoute();
  const board = createSession();
  const layout = remoteMetric();
  layout.dashboard.sources.push({
    id: "other",
    plugin: "http",
    url: "https://data.example/other.json",
  });
  layout.bindings.other = "remote";
  layout.dashboard.cards.push({
    ...layout.dashboard.cards[0],
    source: "other",
    id: "second",
    filename: "second",
    label: "Expenses",
    options: { jmespath: "value" },
    y: 1,
  });
  let reads = 0;
  upstream.mockImplementation(async () => ({ amount: ++reads, value: reads }));
  const fetches = new Map(refreshMetrics);
  async function render() {
    const request = prepareBoard(layout, new Map(), fetches);
    const result = await board.render(request, signal);
    expect(result.error).toBeUndefined();
    return currentFiles(request, result.ready);
  }
  const first = await render();
  expect(reads).toBe(1);
  expect(first[1].source).toBe("sample");
  fetches.set("other", 2);
  const both = await render();
  expect(reads).toBe(2);
  expect(both[0]).toEqual(first[0]);
  expect(both[1].summary).toBe("Expenses · 2");
  fetches.set("metrics", 3);
  const refreshed = await render();
  expect(reads).toBe(3);
  expect(refreshed[0].summary).toBe("Revenue · 3");
  expect(refreshed[1]).toEqual(both[1]);
  expect(refreshed[2].url).not.toEqual(both[2].url);
  board.dispose();
});

it("renders all ten paired files, keeps local fields off the wire and reuses each unchanged card", async () => {
  const post = preview();
  const board = createSession();
  const layout = portfolio();
  const locals = new Map([
    [
      "metrics",
      read({
        PRIVATE_PATH: 0,
        builds: false,
        private: "https://private.invalid/PRIVATE_VALUE",
      }),
    ],
  ]);
  const request = prepareBoard(layout, locals);
  const result = await board.render(request, signal);
  expect(result.error).toBeUndefined();
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls.every(([path]) => path === "/api/preview")).toBe(true);
  expect(JSON.stringify(post.mock.calls)).not.toMatch(
    /PRIVATE_|private.invalid|metrics|jmespath/,
  );
  expect(
    post.mock.calls.map(([, init]) => JSON.parse(String(init.body))),
  ).toMatchObject([
    { user: "", options: { repo: { repo: "octocat/Hello-World" } } },
    { user: "", options: { repo: { repo: "octocat/Spoon-Knife" } } },
  ]);
  const files = currentFiles(request, result.ready);
  expect(files).toHaveLength(10);
  expect(files.map((f) => f.filename)).toEqual([
    "hello.svg",
    "hello-dark.svg",
    "spoon.svg",
    "spoon-dark.svg",
    "downloads.svg",
    "downloads-dark.svg",
    "builds.svg",
    "builds-dark.svg",
    "portfolio.svg",
    "portfolio-dark.svg",
  ]);
  expect(files[4]).toMatchObject({ source: "local", summary: "Downloads · 0" });
  expect(files[6]).toMatchObject({
    source: "local",
    summary: "Builds · false",
  });
  expect(files[8]).toMatchObject({ source: "mixed", width: 968, height: 328 });
  expect(draw).toHaveBeenCalledTimes(6);
  const composite = draw.mock.calls[4][0].node;
  if (composite.type !== "container") throw new Error("Expected a composite");
  expect(composite.children?.[2]).toMatchObject({
    src: await draw.mock.results[0].value,
  });
  const changed = structuredClone(layout);
  changed.dashboard.cards[3].label = "Checks";
  const next = prepareBoard(changed, locals);
  expect(currentFiles(next, result.ready)).toEqual(files.slice(0, 6));
  const revised = await board.render(next, signal);
  expect(currentFiles(next, revised.ready).slice(0, 6)).toEqual(
    files.slice(0, 6),
  );
  expect(post).toHaveBeenCalledTimes(2);
  expect(draw).toHaveBeenCalledTimes(10);
  const renamed = structuredClone(changed);
  renamed.dashboard.cards[2].filename = "count";
  const renamedRequest = prepareBoard(renamed, locals);
  const cached = await board.render(renamedRequest, signal);
  expect(currentFiles(renamedRequest, cached.ready)[4]).toMatchObject({
    filename: "count.svg",
    url: files[4].url,
  });
  expect(draw).toHaveBeenCalledTimes(10);
  board.dispose();
});

it("reopens disconnected, rejects missing paths, retries locally and never falls back on worker failure", async () => {
  const post = preview();
  const board = createSession();
  const layout = initialLayout("metric");
  layout.format = "svg";
  const absent = prepareBoard(layout, new Map());
  expect((await board.render(absent, signal)).error).toMatch(/Reconnect/);
  const broken = prepareBoard(
    layout,
    new Map([["metrics", read({ here: 42 })]]),
  );
  expect((await board.render(broken, signal)).error).toMatch(/not found/);
  const fixed = prepareBoard(
    layout,
    new Map([["metrics", read({ value: null })]]),
  );
  draw.mockRejectedValueOnce(new Error("PRIVATE_FAILURE"));
  const failed = await board.render(fixed, signal);
  expect(failed.error).toMatch(/Could not render/);
  expect(failed.error).not.toContain("PRIVATE_FAILURE");
  expect(currentFiles(fixed, failed.ready)).toEqual([]);
  const result = await board.render(fixed, signal);
  expect(currentFiles(fixed, result.ready)[0]).toMatchObject({
    source: "local",
    summary: "My metric · null",
  });
  expect(post).not.toHaveBeenCalled();
  board.dispose();
});

it("never publishes a superseded generation, even if the worker ignores cancellation", async () => {
  const board = createSession();
  const layout = initialLayout("metric");
  layout.format = "svg";
  const old = prepareBoard(
    layout,
    new Map([["metrics", read({ value: 100 })]]),
  );
  const current = prepareBoard(
    layout,
    new Map([["metrics", read({ value: 101 })]]),
  );
  const slow = Promise.withResolvers<Uint8Array<ArrayBuffer>>();
  draw.mockImplementationOnce(() => slow.promise);
  const controller = new AbortController();
  const waiting = board.render(old, controller.signal);
  controller.abort();
  const fresh = await board.render(current, signal);
  slow.resolve(new TextEncoder().encode("<svg></svg>"));
  await expect(waiting).rejects.toMatchObject({ name: "AbortError" });
  const final = await board.render(current, signal);
  expect(currentFiles(old, final.ready)).toEqual([]);
  expect(currentFiles(current, final.ready)).toEqual(
    currentFiles(current, fresh.ready),
  );
  expect(currentFiles(current, final.ready)[0].summary).toBe("My metric · 101");
  board.dispose();
});

it.each(["json", "feed"] as const)(
  "requires an explicit request for public %s, then rejects a fixture fallback",
  async (widget) => {
    const post = preview();
    const board = createSession();
    const layout = initialLayout("metric");
    layout.format = "svg";
    layout.bindings.metrics = "remote";
    layout.dashboard.sources = [
      {
        id: "metrics",
        plugin: widget === "json" ? "http" : "rss",
        url: "https://reader.invalid/public",
      },
    ];
    const card = layout.dashboard.cards[0];
    if (widget === "feed") {
      card.widget = widget;
      delete card.label;
      delete card.options;
    }
    const sample = prepareBoard(layout, new Map());
    const initial = await board.render(sample, signal);
    expect(currentFiles(sample, initial.ready)[0].source).toBe("sample");
    expect(JSON.stringify(post.mock.calls)).not.toContain("reader.invalid");
    const fetch = prepareBoard(layout, new Map(), refreshMetrics);
    expect(currentFiles(fetch, initial.ready)).toEqual([]);
    const failed = await board.render(fetch, signal);
    expect(failed.error).toMatch(/public source/);
    expect(currentFiles(fetch, failed.ready)).toEqual([]);
    const live = preview(true);
    const success = await board.render(fetch, signal);
    expect(currentFiles(fetch, success.ready)[0].source).toBe("fetched");
    expect(JSON.parse(String(live.mock.calls[0][1].body))).toMatchObject({
      user: "",
      options: { [widget]: { url: "https://reader.invalid/public" } },
    });
    board.dispose();
  },
);
