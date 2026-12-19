/**
 * Docs playground preview renderer (POST body → files).
 * Missing App token → T110 fixtures, zero outbound GitHub.
 * coding/feed/json/chips default to non-empty pack fixtures.
 * Optional live: App token, WakaTime preview env, rss/http SSRF visitor URL,
 * HTML scrape via the shared scrape client. Not an embed API.
 * Live GitHub uses one server-side, public-only client per request.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyPolarityFilename,
  CARD_SIZE,
  CODING_API_DOMAIN_DEFAULT,
  CODING_INCLUDE_DEFAULT,
  CODING_LIMIT_DEFAULT,
  CODING_RANGE_DEFAULT,
  type CodingIncludeToken,
  type CodingRange,
  classifyGithubHttp,
  FEED_LIMIT_DEFAULT,
  HTTP_CHIP_PRESETS,
  HTTP_CHIP_TYPES,
  isMissingToken,
  JSON_JMESPATH_DEFAULT,
  outputFileExtension,
  STATS_INCLUDE_DEFAULT,
  type ThemeConfig,
  themeMembersFor,
  usesGithubIntegration,
  widgetOutputFile,
} from "@profile-bits/core";
import {
  type CodingPayload,
  chipFixture,
  createGithubClient,
  createHttpClient,
  createRssClient,
  createWakatimeClient,
  expandChipsRequest,
  type NormalizedBadge,
  normalizeBadgeJson,
  type RssFeedDump,
  selectCodingPayload,
  type WakatimeStatsData,
  WakatimeStatsEnvelopeSchema,
} from "@profile-bits/integrations";
import { createCardMediaLoader } from "@profile-bits/integrations/card-media";
import {
  CodingWidget,
  type FeedItem,
  feedTemplate,
  githubPreviewNode,
  sliceFeedItems,
  toCodingViewModel,
} from "@profile-bits/plugins";
import type { WidgetTheme } from "@profile-bits/renderer";
import {
  assertTakumiTree,
  cardDescription,
  fromJsx,
  MAX_RENDER_IMAGE_BYTES,
  prepareRenderImages,
  renderCard,
  renderWasmLayout,
  resolveWidgetTheme,
  TakumiTreeError,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { createHtmlScrapeClient } from "../../../../../packages/integrations/src/html-scrape/index";
import { isGithubOwnedHost } from "../../../../../packages/integrations/src/rss/hosts";
import { languagesViewModel } from "../../../../../packages/plugins/src/github/widgets/languages/view-model";
import { repoViewModel } from "../../../../../packages/plugins/src/github/widgets/repo/view-model";
import { statsViewModel } from "../../../../../packages/plugins/src/github/widgets/stats/view-model";
import { topReposViewModel } from "../../../../../packages/plugins/src/github/widgets/top-repos/view-model";
import { ChipsWidget } from "../../../../../packages/plugins/src/http/widgets/chips/index";
import {
  isEmptyJsonResult,
  jsonTemplate,
  searchJson,
} from "../../../../../packages/plugins/src/http/widgets/json/index";
import { mapField } from "../../editor/local-data";
import { bitSampleElement } from "../../generate/bit-samples";
import { pickPublicHttpsUrl } from "../permalink";
import { validateEnabledWidgets } from "../preview-registry";
import {
  type DashboardPreviewRequest,
  isPreviewCodingRange,
  isPreviewGithubWidgetId,
  type PreviewBitName,
  type PreviewChipPreset,
  type PreviewChipType,
  type PreviewFile,
  type PreviewOptions,
  type PreviewOutputFormat,
  type PreviewProvenance,
  type PreviewRequest,
  type PreviewResponse,
  type PreviewTheme,
  type PreviewWidgetId,
  pluginScopeWidgets,
  widgetsForPlugin,
} from "../types";
import { catalogPackPreviewNode } from "./catalog-pack-preview";
import { loadPreviewFixtures } from "./fixtures";
import {
  fixtureCalendar,
  fixtureRepository,
  profileBitsRepositorySnapshot,
} from "./github-fixtures";
import { originalPackPreviewNode } from "./original-pack-preview";
import { loadRssPreviewItems } from "./rss-fixtures";

/** Committed http `json` sample. Fixtures only — never a live URL. */
const JSON_PREVIEW_SAMPLE = {
  name: "octocat",
  count: 3,
} as const;

const DEFAULT_CHIP_PRESET: PreviewChipPreset = "shieldcn";
const DEFAULT_CHIP_TYPES: readonly PreviewChipType[] = ["npm"];

const CHIP_PRESET_SET = new Set<string>(HTTP_CHIP_PRESETS);
const CHIP_TYPE_SET = new Set<string>(HTTP_CHIP_TYPES);

const LAST_7_DAYS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../packages/integrations/src/wakatime/fixtures/last_7_days.json",
);

let last7DaysStats: WakatimeStatsData | undefined;

export const GITHUB_PREVIEW_CACHE_TTL_MS = 60_000;

/** Docs live preview: GitHub App installation tokens only. Never GITHUB_TOKEN. */
const APP_TOKEN_ENV_KEYS = ["GITHUB_APP", "GITHUB_APP_TOKEN"] as const;

/** Docs live WakaTime. Never Action WAKATIME_TOKEN and never visitor tokens. */
const WAKATIME_PREVIEW_TOKEN_ENV_KEYS = [
  "WAKATIME_PREVIEW_TOKEN",
  "WAKATIME_APP",
] as const;

/** Gate for live chips via the allowlisted http client. Not a secret. */
const HTTP_LIVE_ENV_KEY = "PREVIEW_HTTP_LIVE";

type PreviewPayloadSource = "fixture" | "live";

const STILL_MIME: Record<
  Exclude<PreviewOutputFormat, "gif" | "apng">,
  string
> = {
  svg: "image/svg+xml",
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
};

type LoginCacheEntry = {
  payload: unknown;
  expiresAt: number;
};

const loginCache = new Map<string, LoginCacheEntry>();
const pendingLogins = new Map<string, Promise<unknown>>();
const MAX_CACHED_LOGINS = 32;
const MAX_PENDING_LOGINS = 8;
const loadGithubMedia = createCardMediaLoader("github", {
  maxBytes: MAX_RENDER_IMAGE_BYTES,
});

type PreviewGithubPayloadInput = {
  user: string;
  widget: PreviewWidgetId;
  includePrivate: false;
  includeForks: boolean;
  includeArchived: boolean;
  repo?: string;
  resources?: readonly ("languages" | "contributions" | "pinnedItems")[];
};

export type PreviewGithubClient = {
  loadPayload: (input: PreviewGithubPayloadInput) => Promise<unknown>;
};

export type PreviewRenderInput = {
  id: string;
  asOf?: string | undefined;
  widget?: PreviewWidgetId;
  bit?: PreviewBitName;
  format: PreviewOutputFormat;
  theme: WidgetTheme;
  motion: boolean;
  payload: unknown;
  metric?: { label: string; empty: boolean };
  options: PreviewOptions;
  user: string;
};

export type PreviewWakatimeClient = {
  fetchStats: (input: {
    range: CodingRange;
    include: readonly CodingIncludeToken[];
    limit: number;
    signal?: AbortSignal | undefined;
  }) => Promise<unknown>;
};

export type PreviewRssClient = {
  fetchFeed: (url: string) => Promise<RssFeedDump>;
};

export type PreviewHttpClient = {
  fetchJson: (request: {
    url: string;
    timeout_ms?: number;
    auth?: "none";
  }) => Promise<unknown>;
};

export type PreviewHtmlScrapeClient = {
  scrape: (url: string) => Promise<unknown>;
};

export type RenderPreviewHost = {
  signal?: AbortSignal;
  fixturesOnly?: boolean;
  includeLayout?: boolean;
  now?: () => Date;
  readToken?: () => string | undefined | null;
  readWakatimeToken?: () => string | undefined | null;
  readHttpLive?: () => boolean | undefined | null;
  loadFixtures?: () => unknown | Promise<unknown>;
  createGithubClient?: (
    token: string,
    configuredUser: string,
  ) => PreviewGithubClient | Promise<PreviewGithubClient | null> | null;
  createWakatimeClient?: (
    token: string,
    apiDomain: string,
  ) => PreviewWakatimeClient | Promise<PreviewWakatimeClient | null> | null;
  createRssClient?: () =>
    | PreviewRssClient
    | Promise<PreviewRssClient | null>
    | null;
  createHttpClient?: () =>
    | PreviewHttpClient
    | Promise<PreviewHttpClient | null>
    | null;
  createHtmlScrapeClient?: () =>
    | PreviewHtmlScrapeClient
    | Promise<PreviewHtmlScrapeClient | null>
    | null;
  renderStill?: (
    input: PreviewRenderInput,
  ) => Uint8Array | Promise<Uint8Array | null> | null;
  renderMotion?: (
    input: PreviewRenderInput,
  ) => Uint8Array | Promise<Uint8Array | null> | null;
};

export function clearPreviewGithubCache(): void {
  loginCache.clear();
  pendingLogins.clear();
}

export async function renderPreview(
  body: PreviewRequest | DashboardPreviewRequest,
  host: RenderPreviewHost = {},
): Promise<PreviewResponse> {
  const snapshotTime = host.now?.() ?? new Date();
  if ("dashboardMetrics" in body) {
    return renderDashboardMetrics(body, {
      ...host,
      now: () => snapshotTime,
      includeLayout: false,
    });
  }
  const response = await renderPreviewResult(body, {
    ...host,
    now: () => snapshotTime,
  });
  const targets =
    body.scope === "bit"
      ? [{ bit: body.bit }]
      : requestedWidgets(body).map((widget) => ({ widget }));
  const members = themeMembersFor({
    theme: toThemeConfig(body.theme),
    output_pair: body.output_pair,
  });
  const ids = new Set(response.files.map(({ id }) => id));
  const missing = targets
    .flatMap((target) =>
      members.map(({ polarity }) => fileId(target, polarity, body.output_pair)),
    )
    .filter((id) => !ids.has(id));
  return missing.length ? { ...response, missing } : response;
}

/** Evaluate the entire selection against one public JSON response. Never return
 * a raw source, use the HTML scraper, or substitute a fixture on this path. */
async function renderDashboardMetrics(
  body: DashboardPreviewRequest,
  host: RenderPreviewHost,
): Promise<PreviewResponse> {
  host.signal?.throwIfAborted();
  const generatedAt = isoNow(host);
  const unavailable: PreviewResponse = {
    generatedAt,
    files: [],
    provenance: "fixture",
    missing: ["source"],
  };
  const url = visitorHttpsUrl(pickPublicHttpsUrl(body.options.json?.url));
  if (
    host.fixturesOnly ||
    !url ||
    body.plugin !== "http" ||
    body.widget !== "json"
  )
    return unavailable;
  let payload: unknown;
  try {
    const client = await createLiveClientHub(host).http();
    if (!client) return unavailable;
    payload = await client.fetchJson({ url, auth: "none" });
    if (payload === undefined) return unavailable;
  } catch (error) {
    host.signal?.throwIfAborted();
    return isRateLimitedFailure(error)
      ? { ...unavailable, provenance: "rate_limited" }
      : unavailable;
  }
  const files: PreviewFile[] = [];
  const missing: string[] = [];
  for (const [index, metric] of body.dashboardMetrics.entries()) {
    host.signal?.throwIfAborted();
    const selection = mapField(payload, metric.path);
    const id = `metric-${index}`;
    if ("error" in selection) {
      missing.push(id);
      continue;
    }
    const rendered = await filesForTarget(
      { ...body, theme: metric.theme },
      { widget: "json" },
      selection.value,
      host,
      "live",
      { label: metric.label, empty: selection.empty },
    );
    for (const file of rendered) {
      files.push({
        ...file,
        id: `${id}-${file.id}`,
        dashboardIndex: index,
        summary: `${metric.label} · ${selection.preview}`,
      });
    }
  }
  return {
    files,
    provenance: "live",
    generatedAt,
    ...(missing.length ? { missing } : {}),
  };
}

async function renderPreviewResult(
  body: PreviewRequest,
  host: RenderPreviewHost,
): Promise<PreviewResponse> {
  host.signal?.throwIfAborted();
  const generatedAt = isoNow(host);
  const widgets = requestedWidgets(body);
  if (body.scope === "plugin" && widgets.length === 0) {
    return { files: [], provenance: "fixture", generatedAt };
  }
  if (host.fixturesOnly === true) {
    return fixtureResponse(body, host, generatedAt, "fixture");
  }
  const needsGithub = widgets.some(usesGithubIntegration);

  if (!needsGithub) {
    return renderOptionalLivePreview(body, widgets, host, generatedAt);
  }

  const token = host.readToken?.() ?? readAppToken();
  if (token == null || isMissingToken(token)) {
    return fixtureResponse(body, host, generatedAt, "fixture");
  }

  try {
    const client = host.createGithubClient
      ? await host.createGithubClient(token, body.user)
      : createGithubClient({
          token,
          configuredUser: body.user,
          publicOnly: true,
          // The loader may be shared by another admitted preview request.
          timeoutMs: 20_000,
        });
    if (client == null) {
      return fixtureResponse(body, host, generatedAt, "fixture");
    }
    const files = await renderWidgets(body, widgets, client, host, token);
    return responseFromFiles(files, generatedAt);
  } catch (error) {
    host.signal?.throwIfAborted();
    if (isRateLimitedFailure(error)) {
      return fixtureResponse(body, host, generatedAt, "rate_limited");
    }
    return fixtureResponse(body, host, generatedAt, "fixture");
  }
}

function isoNow(host: RenderPreviewHost): string {
  return (host.now?.() ?? new Date()).toISOString();
}

function readAppToken(): string | undefined {
  for (const key of APP_TOKEN_ENV_KEYS) {
    const value = process.env[key];
    if (!isMissingToken(value)) {
      return value;
    }
  }
  return undefined;
}

function readWakatimePreviewToken(host: RenderPreviewHost): string | undefined {
  const fromHost = host.readWakatimeToken?.();
  if (!isMissingToken(fromHost)) {
    return fromHost ?? undefined;
  }
  for (const key of WAKATIME_PREVIEW_TOKEN_ENV_KEYS) {
    const value = process.env[key];
    if (!isMissingToken(value)) {
      return value;
    }
  }
  return undefined;
}

function isHttpLiveEnabled(host: RenderPreviewHost): boolean {
  const flagged = host.readHttpLive?.();
  if (flagged === true) {
    return true;
  }
  if (flagged === false) {
    return false;
  }
  return !isMissingToken(process.env[HTTP_LIVE_ENV_KEY]);
}

/**
 * Visitor-typed https URL only. Rejects userinfo and GitHub-owned hosts so
 * docs preview never sends unauthenticated GitHub.
 */
function visitorHttpsUrl(value: string | undefined): string | undefined {
  if (value == null) {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return undefined;
  }
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") {
      return undefined;
    }
    if (url.username !== "" || url.password !== "") {
      return undefined;
    }
    if (isGithubOwnedHost(url.hostname)) {
      return undefined;
    }
    return url.href;
  } catch {
    return undefined;
  }
}

function canAttemptLive(
  body: PreviewRequest,
  widgets: readonly PreviewWidgetId[],
  host: RenderPreviewHost,
): boolean {
  for (const widget of widgets) {
    if (widget === "coding" && readWakatimePreviewToken(host) != null) {
      return true;
    }
    if (widget === "feed" && visitorHttpsUrl(body.options.feed?.url) != null) {
      return true;
    }
    if (widget === "json" && visitorHttpsUrl(body.options.json?.url) != null) {
      return true;
    }
    if (widget === "chips" && isHttpLiveEnabled(host)) {
      return true;
    }
  }
  return false;
}

type LiveClientHub = {
  wakatime: () => Promise<PreviewWakatimeClient | null>;
  rss: () => Promise<PreviewRssClient | null>;
  http: () => Promise<PreviewHttpClient | null>;
  scrape: () => Promise<PreviewHtmlScrapeClient | null>;
};

function createLiveClientHub(host: RenderPreviewHost): LiveClientHub {
  let wakatime: PreviewWakatimeClient | null | undefined;
  let rss: PreviewRssClient | null | undefined;
  let http: PreviewHttpClient | null | undefined;
  let scrape: PreviewHtmlScrapeClient | null | undefined;

  return {
    async wakatime() {
      if (wakatime !== undefined) {
        return wakatime;
      }
      const token = readWakatimePreviewToken(host);
      if (token == null) {
        wakatime = null;
        return null;
      }
      if (host.createWakatimeClient != null) {
        wakatime =
          (await host.createWakatimeClient(token, CODING_API_DOMAIN_DEFAULT)) ??
          null;
        return wakatime;
      }
      try {
        wakatime = createWakatimeClient({
          token,
          apiDomain: CODING_API_DOMAIN_DEFAULT,
        });
      } catch {
        wakatime = null;
      }
      return wakatime;
    },
    async rss() {
      if (rss !== undefined) {
        return rss;
      }
      if (host.createRssClient != null) {
        rss = (await host.createRssClient()) ?? null;
        return rss;
      }
      rss = createRssClient({ signal: host.signal });
      return rss;
    },
    async http() {
      if (http !== undefined) {
        return http;
      }
      if (host.createHttpClient != null) {
        http = (await host.createHttpClient()) ?? null;
        return http;
      }
      http = createHttpClient({ signal: host.signal });
      return http;
    },
    async scrape() {
      if (scrape !== undefined) {
        return scrape;
      }
      if (host.createHtmlScrapeClient != null) {
        scrape = (await host.createHtmlScrapeClient()) ?? null;
        return scrape;
      }
      scrape = createHtmlScrapeClient({ signal: host.signal });
      return scrape;
    },
  };
}

function responseFromFiles(
  files: PreviewFile[],
  generatedAt: string,
): PreviewResponse {
  return {
    files,
    provenance: files.some(({ source }) => source === "live")
      ? "live"
      : "fixture",
    generatedAt,
  };
}

async function renderOptionalLivePreview(
  body: PreviewRequest,
  widgets: readonly PreviewWidgetId[],
  host: RenderPreviewHost,
  generatedAt: string,
): Promise<PreviewResponse> {
  if (body.scope === "bit" || widgets.length === 0) {
    return fixtureResponse(body, host, generatedAt, "fixture");
  }
  if (!canAttemptLive(body, widgets, host)) {
    return fixtureResponse(body, host, generatedAt, "fixture");
  }

  const live = createLiveClientHub(host);
  try {
    const files: PreviewFile[] = [];
    const fixturePayload = await loadFixturePayload(host);

    for (const widget of widgets) {
      host.signal?.throwIfAborted();
      try {
        const loaded = await loadLiveWidgetPayload(widget, body, live, host);
        // JSON null is a successful value. Only undefined means no response.
        if (loaded !== undefined) {
          files.push(
            ...(await filesForTarget(body, { widget }, loaded, host, "live")),
          );
          continue;
        }
      } catch (error) {
        host.signal?.throwIfAborted();
        if (isRateLimitedFailure(error)) {
          throw error;
        }
      }
      files.push(
        ...(await filesForTarget(
          body,
          { widget },
          fixturePayload,
          host,
          "fixture",
        )),
      );
    }

    return responseFromFiles(files, generatedAt);
  } catch (error) {
    host.signal?.throwIfAborted();
    if (isRateLimitedFailure(error)) {
      return fixtureResponse(body, host, generatedAt, "rate_limited");
    }
    return fixtureResponse(body, host, generatedAt, "fixture");
  }
}

async function loadLiveWidgetPayload(
  widget: PreviewWidgetId,
  body: PreviewRequest,
  live: LiveClientHub,
  host: RenderPreviewHost,
): Promise<unknown> {
  if (widget === "coding") {
    const client = await live.wakatime();
    if (client == null) {
      return undefined;
    }
    return client.fetchStats({
      range: codingRange(body.options),
      include: codingInclude(body.options),
      limit: codingLimit(body.options),
      ...(host.signal === undefined ? {} : { signal: host.signal }),
    });
  }
  if (widget === "feed") {
    const url = visitorHttpsUrl(body.options.feed?.url);
    if (url == null) {
      return undefined;
    }
    const client = await live.rss();
    if (client == null) {
      return undefined;
    }
    const { items } = await client.fetchFeed(url);
    return items;
  }
  if (widget === "json") {
    const url = visitorHttpsUrl(body.options.json?.url);
    if (url == null) {
      return undefined;
    }
    return loadLiveJsonOrScrape(url, body, live);
  }
  if (widget === "chips") {
    if (!isHttpLiveEnabled(host)) {
      return undefined;
    }
    return loadLiveChips(body, live);
  }
  return undefined;
}

async function loadLiveJsonOrScrape(
  url: string,
  body: PreviewRequest,
  live: LiveClientHub,
): Promise<unknown> {
  const client = await live.http();
  if (client != null) {
    try {
      return await client.fetchJson({
        url,
        timeout_ms: body.options.json?.timeout_ms,
        auth: "none",
      });
    } catch (error) {
      if (!isInvalidJsonFailure(error)) {
        throw error;
      }
    }
  }
  const scrape = await live.scrape();
  if (scrape == null) {
    throw Object.assign(new Error("html scrape unavailable"), {
      outcome: "fail_widget",
    });
  }
  return scrape.scrape(url);
}

async function loadLiveChips(
  body: PreviewRequest,
  live: LiveClientHub,
): Promise<unknown> {
  const client = await live.http();
  if (client == null) {
    throw Object.assign(new Error("http client unavailable"), {
      outcome: "fail_widget",
    });
  }
  const types = chipTypes(body.options);
  const preset = chipPreset(body.options);
  const payloads: unknown[] = [];
  for (const type of types) {
    const { url } = expandChipsRequest({
      preset,
      type,
      user: body.user,
      repo: body.options.chips?.repo ?? null,
      packageName: body.options.chips?.package ?? null,
      workflow: body.options.chips?.workflow,
    });
    payloads.push(
      await client.fetchJson({
        url: url.href,
        timeout_ms: body.options.chips?.timeout_ms,
        auth: "none",
      }),
    );
  }
  return payloads;
}

function isInvalidJsonFailure(error: unknown): boolean {
  return readField(error, "code") === "invalid_json";
}

function codingRange(options: PreviewOptions): CodingRange {
  const range = options.coding?.range;
  if (range !== undefined && isPreviewCodingRange(range)) {
    return range;
  }
  return CODING_RANGE_DEFAULT;
}

async function fixtureResponse(
  body: PreviewRequest,
  host: RenderPreviewHost,
  generatedAt: string,
  provenance: Extract<PreviewProvenance, "fixture" | "rate_limited">,
): Promise<PreviewResponse> {
  const payload = await loadFixturePayload(host);
  const files = await renderFromPayload(body, payload, host);
  return { files, provenance, generatedAt };
}

async function loadFixturePayload(host: RenderPreviewHost): Promise<unknown> {
  try {
    if (host.loadFixtures != null) {
      return await host.loadFixtures();
    }
    return await loadPreviewFixtures();
  } catch {
    return null;
  }
}

function last7DaysData(): WakatimeStatsData {
  if (last7DaysStats !== undefined) {
    return last7DaysStats;
  }
  const raw = readFileSync(LAST_7_DAYS_PATH, "utf8");
  last7DaysStats = WakatimeStatsEnvelopeSchema.parse(JSON.parse(raw)).data;
  return last7DaysStats;
}

function statsDataFromUnknown(payload: unknown): WakatimeStatsData | undefined {
  const envelope = WakatimeStatsEnvelopeSchema.safeParse(payload);
  if (envelope.success) {
    return envelope.data.data;
  }
  const asData = WakatimeStatsEnvelopeSchema.safeParse({ data: payload });
  if (asData.success) {
    return asData.data.data;
  }
  return undefined;
}

function codingInclude(options: PreviewOptions): readonly CodingIncludeToken[] {
  const include = options.coding?.include;
  if (include != null && include.length > 0) {
    return include;
  }
  return CODING_INCLUDE_DEFAULT;
}

function codingLimit(options: PreviewOptions): number {
  return options.coding?.limit ?? CODING_LIMIT_DEFAULT;
}

function codingPayloadFrom(
  payload: unknown,
  options: PreviewOptions,
): CodingPayload {
  const data = statsDataFromUnknown(payload) ?? last7DaysData();
  return selectCodingPayload(
    data,
    codingInclude(options),
    codingLimit(options),
  );
}

function feedLimit(options: PreviewOptions): number {
  return options.feed?.limit ?? FEED_LIMIT_DEFAULT;
}

function feedItemsFrom(
  payload: unknown,
  options: PreviewOptions,
): readonly FeedItem[] {
  const items = Array.isArray(payload)
    ? (payload as FeedItem[])
    : loadRssPreviewItems();
  return sliceFeedItems(items, feedLimit(options));
}

function jsonValueFrom(options: PreviewOptions): unknown {
  const jmespath = options.json?.jmespath ?? JSON_JMESPATH_DEFAULT;
  return searchJson(JSON_PREVIEW_SAMPLE, jmespath);
}

function chipPreset(options: PreviewOptions): PreviewChipPreset {
  const preset = options.chips?.preset;
  if (preset !== undefined && CHIP_PRESET_SET.has(preset)) {
    return preset;
  }
  return DEFAULT_CHIP_PRESET;
}

function chipTypes(options: PreviewOptions): PreviewChipType[] {
  const types = options.chips?.types;
  if (types == null || types.length === 0) {
    return [...DEFAULT_CHIP_TYPES];
  }
  const selected = types.filter((type) => CHIP_TYPE_SET.has(type));
  return selected.length > 0 ? selected : [...DEFAULT_CHIP_TYPES];
}

function chipPayloadsFrom(
  payload: unknown,
  options: PreviewOptions,
): readonly unknown[] {
  if (Array.isArray(payload) && payload.length > 0) {
    return payload;
  }
  const preset = chipPreset(options);
  return chipTypes(options).map((type) => chipFixture(preset, type));
}

function badgesFromPayload(payload: unknown): NormalizedBadge[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload.map((item) => normalizeBadgeJson(item));
}

async function renderWidgets(
  body: PreviewRequest,
  widgets: readonly PreviewWidgetId[],
  client: PreviewGithubClient,
  host: RenderPreviewHost,
  token: string,
): Promise<PreviewFile[]> {
  const files: PreviewFile[] = [];

  if (body.scope === "bit") {
    const payload = await loadFixturePayload(host);
    files.push(
      ...(await filesForTarget(body, { bit: body.bit }, payload, host)),
    );
    return files;
  }

  const fixturePayload = widgets.some(
    (widget) => !usesGithubIntegration(widget),
  )
    ? await loadFixturePayload(host)
    : null;

  for (const widget of widgets) {
    host.signal?.throwIfAborted();
    try {
      if (usesGithubIntegration(widget)) {
        const payload = await loadGithubPayload(body, widget, client, token);
        files.push(
          ...(await filesForTarget(body, { widget }, payload, host, "live")),
        );
        continue;
      }
      files.push(
        ...(await filesForTarget(body, { widget }, fixturePayload, host)),
      );
    } catch (error) {
      if (isRateLimitedFailure(error)) {
        throw error;
      }
      if (isFailWidgetFailure(error)) {
        continue;
      }
      throw error;
    }
  }
  return files;
}

function tokenCacheIdentity(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function loadGithubPayload(
  body: PreviewRequest,
  widget: PreviewWidgetId,
  client: PreviewGithubClient,
  token: string,
): Promise<unknown> {
  const includeForks = includeForksFor(widget, body.options);
  const includeArchived = includeArchivedFor(widget, body.options);
  const user = body.user;
  const loadInput: PreviewGithubPayloadInput = {
    user,
    widget,
    includePrivate: false,
    includeForks,
    includeArchived,
  };
  if (widget === "repo") {
    // Recheck visibility on each request. A repository can become private.
    loadInput.repo = body.options.repo?.repo;
    return client.loadPayload(loadInput);
  }
  loadInput.resources =
    widget === "languages"
      ? ["languages"]
      : widget === "contributions" ||
          (widget === "stats" &&
            (body.options.stats?.include ?? STATS_INCLUDE_DEFAULT).some(
              (field) => field === "contributions",
            ))
        ? ["contributions"]
        : widget === "top-repos" &&
            body.options["top-repos"]?.source === "pinned"
          ? ["pinnedItems"]
          : [];
  const cacheKey = JSON.stringify([
    tokenCacheIdentity(token),
    user.trim().toLowerCase(),
    widget,
    includeForks,
    includeArchived,
    loadInput.resources,
  ]);
  const now = Date.now();
  const hit = loginCache.get(cacheKey);
  if (hit != null && hit.expiresAt > now) {
    loginCache.delete(cacheKey);
    loginCache.set(cacheKey, hit);
    return hit.payload;
  }
  loginCache.delete(cacheKey);
  const inFlight = pendingLogins.get(cacheKey);
  if (inFlight !== undefined) {
    return inFlight;
  }
  if (pendingLogins.size >= MAX_PENDING_LOGINS) {
    throw new Error("Live GitHub preview is busy");
  }
  const pending: Promise<unknown> = Promise.resolve()
    .then(() => client.loadPayload(loadInput))
    .then((payload) => {
      if (pendingLogins.get(cacheKey) === pending) {
        if (loginCache.size >= MAX_CACHED_LOGINS) {
          const first = loginCache.keys().next();
          if (!first.done) loginCache.delete(first.value);
        }
        loginCache.set(cacheKey, {
          payload,
          expiresAt: Date.now() + GITHUB_PREVIEW_CACHE_TTL_MS,
        });
      }
      return payload;
    })
    .finally(() => {
      if (pendingLogins.get(cacheKey) === pending)
        pendingLogins.delete(cacheKey);
    });
  pendingLogins.set(cacheKey, pending);
  return pending;
}

async function renderFromPayload(
  body: PreviewRequest,
  payload: unknown,
  host: RenderPreviewHost,
): Promise<PreviewFile[]> {
  const direct = asPreviewFiles(payload);
  if (direct != null) {
    if (body.scope === "plugin" && body.enabled !== undefined) {
      const ids = new Set(
        requestedWidgets(body).flatMap((widget) => [
          fileId({ widget }, "light", body.output_pair),
          fileId({ widget }, "dark", body.output_pair),
        ]),
      );
      return direct.filter((file) => ids.has(file.id));
    }
    return direct;
  }
  if (body.scope === "bit") {
    return filesForTarget(body, { bit: body.bit }, payload, host);
  }
  const files: PreviewFile[] = [];
  for (const widget of requestedWidgets(body)) {
    files.push(...(await filesForTarget(body, { widget }, payload, host)));
  }
  return files;
}

async function filesForTarget(
  body: PreviewRequest,
  target: { widget?: PreviewWidgetId; bit?: PreviewBitName },
  payload: unknown,
  host: RenderPreviewHost,
  source: PreviewPayloadSource = "fixture",
  metric?: PreviewRenderInput["metric"],
): Promise<PreviewFile[]> {
  const files: PreviewFile[] = [];
  for (const member of themeMembersFor({
    theme: toThemeConfig(body.theme),
    output_pair: body.output_pair,
  })) {
    host.signal?.throwIfAborted();
    const motion = isMotion(body.format, body.options, target.widget);
    const id = fileId(target, member.polarity, body.output_pair);
    const filename = fileName(body, target, member.polarity);
    const mime = mimeFor(body.format);
    const resolvedPayload =
      target.widget !== undefined && !metric
        ? payloadForWidget(target.widget, payload, body.options, source)
        : payload;
    const input: PreviewRenderInput = {
      id,
      asOf: isoNow(host).slice(0, 10),
      format: body.format,
      theme: member.theme,
      motion,
      payload: resolvedPayload,
      ...(metric ? { metric } : {}),
      options: body.options,
      user: body.user,
    };
    if (target.widget !== undefined) {
      input.widget = target.widget;
    }
    if (target.bit !== undefined) {
      input.bit = target.bit;
    }
    const encoded = await encodePreviewCard(input, host, source);
    host.signal?.throwIfAborted();
    if (encoded === null) {
      continue;
    }
    const summary = previewSummary(input, source) ?? encoded.summary;
    files.push({
      id,
      mime,
      bytesBase64: toBase64(encoded.baked),
      filename,
      animated: motion,
      ...(target.widget === undefined ? {} : { widget: target.widget }),
      polarity: member.polarity,
      width: CARD_SIZE.width / (body.format === "ico" ? 2 : 1),
      height: CARD_SIZE.height / (body.format === "ico" ? 2 : 1),
      source,
      ...(summary ? { summary } : {}),
      ...(encoded.layout === null
        ? {}
        : { layoutBytesBase64: toBase64(encoded.layout) }),
    });
  }
  return files;
}

function previewSummary(
  input: PreviewRenderInput,
  source: PreviewPayloadSource,
): string | undefined {
  if (input.widget === "top-repos") {
    const model = topReposViewModel(
      input.payload,
      input.options["top-repos"] ?? {},
    );
    const ranking =
      model.source === "pinned"
        ? "Pinned GitHub projects in profile order"
        : "GitHub repositories by stars";
    return [
      ranking,
      ...model.items.map((row) =>
        [row.title, row.meta].filter(Boolean).join(" · "),
      ),
    ]
      .join(". ")
      .slice(0, 720);
  }
  if (input.widget === "repo") {
    const { include, ...options } = input.options.repo ?? {};
    const { empty, fullName, chips } = repoViewModel(input.payload, {
      ...options,
      ...(include === undefined ? {} : { include: [...include] }),
    });
    if (!empty) {
      const label =
        source !== "fixture"
          ? "GitHub repository"
          : fullName === profileBitsRepositorySnapshot.fullName
            ? "Project snapshot"
            : "Sample project";
      return [
        `${label} ${fullName}`,
        ...chips.map(({ label, value }) => `${label}: ${value}`),
      ]
        .join(". ")
        .slice(0, 420);
    }
  }
  if (input.widget === "stats") {
    const include = input.options.stats?.include;
    const { login, chips } = statsViewModel(
      input.payload,
      include ? { include: [...include] } : {},
      source === "fixture",
    );
    return [
      `GitHub statistics for ${login}`,
      ...chips.map(({ label, value }) => `${label}: ${value}`),
    ]
      .join(". ")
      .slice(0, 420);
  }
  if (input.widget === "languages") {
    const { exclude, ...options } = input.options.languages ?? {};
    const { rows } = languagesViewModel(input.payload, {
      ...options,
      ...(exclude === undefined ? {} : { exclude: [...exclude] }),
    });
    return rows.length
      ? `Languages: ${rows.map(({ name, pct }) => `${name} ${pct}%`).join("; ")}`.slice(
          0,
          420,
        )
      : "No language data";
  }
  if (input.widget === "feed" && Array.isArray(input.payload)) {
    const titles = (input.payload as FeedItem[])
      .map(({ title }) => title)
      .slice(0, 6);
    return titles.length
      ? `Feed articles: ${titles.join("; ")}`.slice(0, 420)
      : "No feed items";
  }
  return undefined;
}

// Gallery examples must render even on a disconnected host. Never resolve a
// sample's illustrative URL. Only pass bytes from our own static asset.
async function galleryImage(): Promise<Uint8Array> {
  return readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      "../../../public/brand/profile-bits-256.png",
    ),
  );
}

async function encodePreviewCard(
  input: PreviewRenderInput,
  host: RenderPreviewHost,
  source: PreviewPayloadSource,
): Promise<{
  baked: Uint8Array;
  layout: Uint8Array | null;
  summary?: string;
} | null> {
  const override = input.motion ? host.renderMotion : host.renderStill;
  if (override !== undefined) {
    const baked = toUint8(await override(input));
    return baked === null ? null : { baked, layout: null };
  }
  try {
    const node = await previewNode(input, source);
    const images =
      input.bit !== undefined
        ? await prepareRenderImages(node, galleryImage, host.signal)
        : source === "live" &&
            (input.widget === "repo" || input.widget === "stats") &&
            host.createGithubClient === undefined
          ? await prepareRenderImages(node, loadGithubMedia, host.signal)
          : undefined;
    const { contents } = await renderCard(node, input.format, {
      animated: input.motion,
      images,
      signal: host.signal,
    });
    const baked = toUint8(contents);
    if (baked === null) {
      return null;
    }
    // Keep the baked output available if the optional layout backend fails.
    const layout =
      host.includeLayout === false && !input.motion
        ? null
        : await renderWasmLayout(node, { images, signal: host.signal }).catch(
            () => null,
          );
    const summary = cardDescription(node).slice(0, 720);
    return { baked, layout, summary };
  } catch (error) {
    host.signal?.throwIfAborted();
    if (input.motion) {
      return null;
    }
    throw error;
  }
}

async function previewNode(
  input: PreviewRenderInput,
  source: PreviewPayloadSource,
) {
  if (input.bit !== undefined) {
    const node = await fromJsx(
      bitSampleElement(input.bit, input.theme) as Parameters<typeof fromJsx>[0],
    );
    const title = `${input.bit} sample`;
    node.attributes = { ...node.attributes, title };
    if (!cardDescription(node)) node.attributes["aria-label"] = title;
    assertTakumiTree(node);
    return node;
  }
  const widget = input.widget;
  const palette = resolveWidgetTheme(input.theme);
  if (widget === "coding") {
    const node = await fromJsx(
      createElement(CodingWidget, {
        model: toCodingViewModel(
          input.payload as CodingPayload,
          codingInclude(input.options),
          codingLimit(input.options),
        ),
        theme: input.theme,
      }),
    );
    assertTakumiTree(node);
    return node;
  }
  if (widget === "feed") {
    const items = Array.isArray(input.payload)
      ? (input.payload as FeedItem[])
      : feedItemsFrom(input.payload, input.options);
    const node = feedTemplate(items, palette);
    assertTakumiTree(node);
    return node;
  }
  if (widget === "json") {
    const value = input.payload;
    const node = jsonTemplate({
      value,
      empty: input.metric?.empty ?? isEmptyJsonResult(value),
      ...(input.metric ? { label: input.metric.label } : {}),
      theme: palette,
    });
    assertTakumiTree(node);
    return node;
  }
  if (widget === "chips") {
    const node = await fromJsx(
      createElement(ChipsWidget, {
        badges: badgesFromPayload(input.payload),
        theme: input.theme,
      }) as Parameters<typeof fromJsx>[0],
    );
    assertTakumiTree(node);
    return node;
  }
  if (widget === undefined) {
    throw new TakumiTreeError("A preview widget is required");
  }
  const fixture =
    (await originalPackPreviewNode(widget, input.theme)) ??
    (await catalogPackPreviewNode(widget, input.theme));
  if (fixture !== undefined) {
    assertTakumiTree(fixture);
    return fixture;
  }
  if (!isPreviewGithubWidgetId(widget)) {
    throw new TakumiTreeError(`No preview renderer for ${widget}`);
  }
  const node = await githubPreviewNode({
    widget,
    canContributions: source === "fixture",
    theme: input.theme,
    payload: input.payload,
    options: input.options,
    asOf: input.asOf,
  });
  assertTakumiTree(node);
  return node;
}

function requestedWidgets(body: PreviewRequest): PreviewWidgetId[] {
  if (body.scope === "bit") {
    return [];
  }
  if (body.scope === "plugin" && body.enabled !== undefined) {
    return (
      validateEnabledWidgets(widgetsForPlugin(body.plugin), body.enabled) ?? []
    );
  }
  if (body.widget !== undefined) {
    return [body.widget];
  }
  if (body.scope === "plugin") {
    return [...pluginScopeWidgets(body.plugin)];
  }
  return [...pluginScopeWidgets("github")];
}

function payloadForWidget(
  widget: PreviewWidgetId,
  payload: unknown,
  options: PreviewOptions,
  source: PreviewPayloadSource = "fixture",
): unknown {
  if (widget === "coding") {
    if (source === "live") {
      const data = statsDataFromUnknown(payload);
      if (data !== undefined) {
        return selectCodingPayload(
          data,
          codingInclude(options),
          codingLimit(options),
        );
      }
      return payload;
    }
    return codingPayloadFrom(payload, options);
  }
  if (widget === "feed") {
    return feedItemsFrom(payload, options);
  }
  if (widget === "json") {
    if (source === "live") {
      const jmespath = options.json?.jmespath ?? JSON_JMESPATH_DEFAULT;
      return searchJson(payload, jmespath);
    }
    return jsonValueFrom(options);
  }
  if (widget === "chips") {
    if (source === "live" && Array.isArray(payload) && payload.length > 0) {
      return payload;
    }
    return chipPayloadsFrom(payload, options);
  }
  if (widget === "repo" && source === "fixture") {
    return withFixtureRepository(payload, options.repo?.repo);
  }
  if (
    widget === "contributions" &&
    source === "fixture" &&
    payload !== null &&
    typeof payload === "object" &&
    !("calendar" in payload)
  ) {
    return { ...payload, calendar: fixtureCalendar };
  }
  if (widget === "top-repos" && source === "fixture") {
    return withFixtureRepositories(
      payload,
      options["top-repos"]?.source === "pinned",
    );
  }
  return payload;
}

function withFixtureRepositories(payload: unknown, pinned: boolean): unknown {
  if (
    payload === null ||
    typeof payload !== "object" ||
    !("repos" in payload) ||
    !Array.isArray(payload.repos)
  ) {
    return payload;
  }
  if (!pinned) {
    return "repositories" in payload
      ? payload
      : { ...payload, repositories: payload.repos };
  }
  const pinnedItems = payload.repos
    .filter(
      (repo: unknown): repo is Record<string, unknown> =>
        repo !== null && typeof repo === "object" && "name" in repo,
    )
    .slice(0, 3)
    .map((repo) => ({
      kind: "repository",
      visibility: "PUBLIC",
      isPrivate: false,
      name: repo.name,
      description: repo.description,
      stargazerCount: repo.stargazersCount,
      forkCount: repo.forksCount,
      primaryLanguage: { name: repo.language },
    }));
  return { ...payload, pinnedItems };
}

/** Map static octocat `repos[0]` (Hello-World) when loadPayload omitted `repository`. */
function withFixtureRepository(payload: unknown, subject?: string): unknown {
  if (
    payload == null ||
    typeof payload !== "object" ||
    Array.isArray(payload)
  ) {
    return payload;
  }
  const rec = payload as Record<string, unknown>;
  if (rec.repository != null) {
    return payload;
  }
  if (subject === profileBitsRepositorySnapshot.fullName) {
    return { ...rec, repository: profileBitsRepositorySnapshot };
  }
  if (subject && fixtureRepository && subject !== fixtureRepository.fullName) {
    const matched = Array.isArray(rec.repos)
      ? rec.repos.find((item) => item?.fullName === subject)
      : undefined;
    return {
      ...rec,
      repository: matched ?? {
        fullName: subject,
        name: subject.split("/").at(-1),
        description: "Sample project · Connect your repository to refresh.",
        topics: ["example"],
      },
    };
  }
  const repos = rec.repos;
  if (!Array.isArray(repos) || repos.length === 0) {
    return payload;
  }
  const first: unknown = repos[0];
  const repository =
    fixtureRepository !== null &&
    first !== null &&
    typeof first === "object" &&
    "fullName" in first &&
    first.fullName === fixtureRepository.fullName
      ? fixtureRepository
      : first;
  return { ...rec, repository };
}

function includeForksFor(
  widget: PreviewWidgetId,
  options: PreviewOptions,
): boolean {
  if (widget === "stats") {
    return options.stats?.include_forks === true;
  }
  if (widget === "languages") {
    return options.languages?.include_forks === true;
  }
  return false;
}

function includeArchivedFor(
  widget: PreviewWidgetId,
  options: PreviewOptions,
): boolean {
  if (widget === "stats") {
    return options.stats?.include_archived === true;
  }
  if (widget === "languages") {
    return options.languages?.include_archived === true;
  }
  return false;
}

function toThemeConfig(theme: PreviewTheme): ThemeConfig {
  return theme;
}

function isMotion(
  format: PreviewOutputFormat,
  options: PreviewOptions,
  widget: PreviewWidgetId | undefined,
): boolean {
  if (format === "gif" || format === "apng") {
    return true;
  }
  if (format === "webp") {
    return options.animated === true || animateFor(widget, options);
  }
  return false;
}

function animateFor(
  widget: PreviewWidgetId | undefined,
  options: PreviewOptions,
): boolean {
  if (widget === "demo") {
    return options.demo?.animate ?? true;
  }
  if (widget === "stats") {
    return options.stats?.animate === true;
  }
  if (widget === "languages") {
    return options.languages?.animate === true;
  }
  if (widget === "repo") {
    return options.repo?.animate === true;
  }
  if (widget === "coding") {
    return options.coding?.animate === true;
  }
  if (widget === "feed") {
    return options.feed?.animate === true;
  }
  if (widget === "json") {
    return options.json?.animate === true;
  }
  if (widget === "chips") {
    return options.chips?.animate === true;
  }
  return false;
}

function fileId(
  target: { widget?: PreviewWidgetId; bit?: PreviewBitName },
  polarity: "light" | "dark",
  outputPair: boolean,
): string {
  const base =
    target.widget ??
    (target.bit !== undefined ? String(target.bit) : "preview");
  return outputPair && polarity === "dark" ? `${base}-dark` : base;
}

function fileName(
  body: PreviewRequest,
  target: { widget?: PreviewWidgetId; bit?: PreviewBitName },
  polarity: "light" | "dark",
): string {
  if (target.widget !== undefined) {
    const { stats, languages, repo, coding, feed, json, chips } = body.options;
    const stems = { stats, languages, repo, coding, feed, json, chips };
    const options = Object.hasOwn(stems, target.widget)
      ? stems[target.widget as keyof typeof stems]
      : undefined;
    return widgetOutputFile({
      widget: target.widget,
      filename: options?.filename,
      format: body.format,
      outputPair: body.output_pair,
      polarity,
    }).filename;
  }
  return applyPolarityFilename(
    `${target.bit ?? "preview"}.${outputFileExtension(body.format)}`,
    polarity,
    body.output_pair,
  );
}

function mimeFor(format: PreviewOutputFormat): string {
  if (format === "gif") {
    return "image/gif";
  }
  if (format === "apng") {
    return "image/png";
  }
  return STILL_MIME[format];
}

function asPreviewFiles(value: unknown): PreviewFile[] | null {
  if (Array.isArray(value) && value.every(isPreviewFile)) {
    return value;
  }
  if (value != null && typeof value === "object" && "files" in value) {
    const files = (value as { files: unknown }).files;
    if (Array.isArray(files) && files.every(isPreviewFile)) {
      return files;
    }
  }
  return null;
}

function isPreviewFile(value: unknown): value is PreviewFile {
  if (value == null || typeof value !== "object") {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.id === "string" &&
    typeof rec.mime === "string" &&
    typeof rec.bytesBase64 === "string" &&
    typeof rec.filename === "string"
  );
}

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

function toUint8(value: unknown): Uint8Array | null {
  if (value == null) {
    return null;
  }
  if (typeof value === "string") {
    return new TextEncoder().encode(value);
  }
  if (value instanceof Uint8Array) {
    return value;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) {
    return new Uint8Array(value);
  }
  return null;
}

function isRateLimitedFailure(error: unknown): boolean {
  const declared = readOutcome(error);
  if (declared === "fail_after_backoff") {
    return true;
  }
  const status = readStatus(error);
  if (status === 429) {
    return true;
  }
  if (declared != null) {
    return false;
  }
  if (status == null) {
    return false;
  }
  const outcome = classifyGithubHttp({
    status,
    body: readField(error, "body"),
    headers: readHeaders(error),
    remaining: readRemaining(error),
    graphql: readField(error, "graphql") === true,
    graphqlErrors: readGraphqlErrors(error),
  });
  return outcome === "fail_after_backoff" || status === 403 || status === 429;
}

function isFailWidgetFailure(error: unknown): boolean {
  const declared = readOutcome(error);
  if (declared === "fail_widget") {
    return true;
  }
  if (declared != null) {
    return false;
  }
  const status = readStatus(error);
  if (status == null) {
    return false;
  }
  return (
    classifyGithubHttp({
      status,
      body: readField(error, "body"),
    }) === "fail_widget"
  );
}

function readOutcome(error: unknown): string | undefined {
  const outcome = readField(error, "outcome");
  return typeof outcome === "string" ? outcome : undefined;
}

function readStatus(error: unknown): number | undefined {
  if (error == null || typeof error !== "object") {
    return undefined;
  }
  const rec = error as Record<string, unknown>;
  if (typeof rec.status === "number") {
    return rec.status;
  }
  const response = rec.response;
  if (response != null && typeof response === "object") {
    const status = (response as Record<string, unknown>).status;
    if (typeof status === "number") {
      return status;
    }
  }
  return undefined;
}

function readField(error: unknown, key: string): unknown {
  if (error == null || typeof error !== "object") {
    return undefined;
  }
  return (error as Record<string, unknown>)[key];
}

function readHeaders(
  error: unknown,
): Readonly<Record<string, string>> | undefined {
  const headers = readField(error, "headers");
  if (
    headers == null ||
    typeof headers !== "object" ||
    Array.isArray(headers)
  ) {
    return undefined;
  }
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(
    headers as Record<string, unknown>,
  )) {
    if (typeof value === "string") {
      out[key] = value;
    }
  }
  return out;
}

function readRemaining(error: unknown): number | null | undefined {
  const remaining = readField(error, "remaining");
  return typeof remaining === "number" ? remaining : undefined;
}

function readGraphqlErrors(error: unknown): readonly unknown[] | null {
  const errors = readField(error, "graphqlErrors");
  return Array.isArray(errors) ? errors : null;
}
