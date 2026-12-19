/**
 * Authenticated GitHub client: one identity probe per instance, then REST
 * crawl plus GraphQL `nodes(ids:)` language bytes (T112) for stats/languages.
 * Widget demo: probe only. Widget repo: probe + GET /repos/{owner}/{repo}.
 * Never unauthenticated (60/h/IP). Empty token fails before any HTTP. Never
 * REST `/languages`. Optional extra endpoints (pinned, public events) omit
 * without capability and MUST NOT invent `0`. FORBIDDEN: rewriting rest.ts;
 * implementing GraphQL inside this file. `logger` is GraphQL
 * RateLimitLogger; `runLog` is REST crawl RunLogSink.
 */

import {
  type Capabilities,
  decideActionToken,
  decideIncludePrivate,
  isMissingToken,
  type RunLogSink,
  type SkipFailOutcome,
  type TokenClass,
} from "@profile-bits/core";
import { createGithubSnapshotCache, GithubRequestCache } from "./cache.js";
import {
  type GithubProbeResult,
  mapGithubCapabilities,
} from "./capabilities.js";
import { fetchGithubPinnedItems, fetchGithubPublicEvents } from "./extra.js";
import {
  fetchContributionCalendar,
  fetchRepositoryLanguages,
  GithubGraphqlError,
} from "./graphql.js";
import {
  emptyGithubCrawl,
  type GithubDumpPayload,
  type GithubRestCrawlResult,
} from "./payload.js";
import type { RateLimitLogger } from "./rate-limit.js";
import { type GithubRequestBudget, githubRequestBudget } from "./request.js";
import {
  cachedGithubGet,
  crawlGithubRest,
  fetchGithubRepo,
  GITHUB_API_ORIGIN,
  GithubRestError,
  type GithubRestFetch,
} from "./rest.js";

export type { GithubRestCrawlResult, GithubRestFetch };

export const GITHUB_PROBE_URL = `${GITHUB_API_ORIGIN}/user`;

export type CreateGithubClientInput = {
  token: string;
  configuredUser: string;
  /** Limit public previews to proven-public repository data. */
  publicOnly?: boolean;
  fetch?: GithubRestFetch;
  cache?: GithubRequestCache;
  logger?: RateLimitLogger;
  runLog?: RunLogSink;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type GithubPayloadResource =
  | "languages"
  | "contributions"
  | "pinnedItems"
  | "publicEvents";

export type GithubPayloadInput = {
  user: string;
  /** Cancel only this request, retaining any equivalent requests still in use. */
  signal?: AbortSignal | undefined;
  widget?: string;
  repo?: string;
  includePrivate: boolean;
  includeForks: boolean;
  includeArchived: boolean;
  /** Omit for the complete legacy dump, or select optional provider resources. */
  resources?: readonly GithubPayloadResource[];
};

/** REST crawl plus GraphQL language bytes; calendar iff capable. */
export type GithubWidgetPayload = GithubDumpPayload;

export type GithubClient = {
  readonly tokenClass: TokenClass;
  readonly capabilities: Capabilities;
  probeCapabilities: (user?: string) => Promise<Capabilities>;
  loadPayload: (input: GithubPayloadInput) => Promise<GithubWidgetPayload>;
  fetchPayload: (input: GithubPayloadInput) => Promise<GithubWidgetPayload>;
};

export class GithubClientError extends Error {
  override readonly name = "GithubClientError";
  readonly outcome: SkipFailOutcome;
  readonly status?: number;

  constructor(
    outcome: SkipFailOutcome,
    message: string,
    options?: { status?: number; cause?: unknown },
  ) {
    super(
      message,
      options?.cause === undefined ? undefined : { cause: options.cause },
    );
    this.outcome = outcome;
    if (options?.status !== undefined) this.status = options.status;
  }
}

const NOOP_RATE_LIMIT_LOGGER: RateLimitLogger = {
  info() {},
};

/**
 * One client per Action / playground request. Probe is capability-only
 * (`GET /user`). Payload is T111d `crawlGithubRest` plus T112 GraphQL
 * `nodes(ids:)` language bytes through the run cache, except demo (probe
 * only) and repo (`fetchGithubRepo`).
 */
export function createGithubClient(
  input: CreateGithubClientInput | string,
): GithubClient {
  const options: CreateGithubClientInput =
    typeof input === "string" ? { token: input, configuredUser: "" } : input;
  const rawToken = options.token;
  if (isMissingToken(rawToken) || decideActionToken(rawToken) === "fail_job") {
    throw new GithubClientError(
      "fail_job",
      "github_token is missing; refusing unauthenticated GitHub",
    );
  }

  const token = rawToken.trim();
  const configuredUser = options.configuredUser;
  const publicOnly = options.publicOnly === true;
  const fetchImpl = options.fetch ?? fetch;
  const cache = options.cache ?? new GithubRequestCache();
  const logger = options.logger ?? NOOP_RATE_LIMIT_LOGGER;
  const runLog = options.runLog;
  let tokenClass = inferGithubTokenClass(token);
  // Probe has not run yet: never invent matching "_"/"_" logins so a
  // ghp_/github_pat_ looks like canPrivate for every requested user.
  let capabilities: Capabilities = Object.freeze({
    canPrivate: false,
    canContributions: false,
    canGist: false,
  });
  const snapshot = createGithubSnapshotCache<GithubWidgetPayload>();
  let probe: GithubProbeResult | undefined;
  let probeFailure: GithubClientError | undefined;
  let runBudget: GithubRequestBudget | undefined;

  const client: GithubClient = {
    get tokenClass() {
      return tokenClass;
    },
    get capabilities() {
      return capabilities;
    },
    probeCapabilities,
    loadPayload,
    fetchPayload: loadPayload,
  };
  return client;

  async function probeCapabilities(
    user = configuredUser,
    budget = getBudget(),
  ): Promise<Capabilities> {
    budget.signal.throwIfAborted();
    if (publicOnly) return capabilities;
    const identity = await ensureProbe(budget);
    budget.signal.throwIfAborted();
    tokenClass = inferGithubTokenClass(token, identity);
    capabilities = Object.freeze(
      mapGithubCapabilities({
        probe: identity,
        configuredUser: resolveLogin(user, configuredUser),
        tokenClass,
      }),
    );
    return capabilities;
  }

  async function loadPayload(
    request: GithubPayloadInput,
  ): Promise<GithubWidgetPayload> {
    const login = resolveLogin(request.user, configuredUser);
    const payloadInput = {
      ...request,
      user: login,
      ...(request.resources === undefined
        ? {}
        : { resources: [...request.resources] }),
    };
    const run = getBudget();
    const budget = request.signal
      ? { ...run, signal: AbortSignal.any([run.signal, request.signal]) }
      : run;
    budget.signal.throwIfAborted();
    const runCapabilities = await probeCapabilities(login, budget);
    return snapshot(githubPayloadKey(payloadInput), budget, async (work) =>
      freezePayload(await fetchSnapshot(payloadInput, runCapabilities, work)),
    );
  }

  async function fetchSnapshot(
    payloadInput: GithubPayloadInput,
    runCapabilities: Capabilities,
    budget: GithubRequestBudget,
  ): Promise<GithubWidgetPayload> {
    const login = payloadInput.user;

    if (payloadInput.widget === "demo") {
      return { ...emptyGithubCrawl(login), languages: [] };
    }

    if (payloadInput.widget === "repo") {
      try {
        const repository = await fetchGithubRepo({
          repo: payloadInput.repo ?? "",
          token,
          cache,
          publicOnly: publicOnly || !runCapabilities.canPrivate,
          fetchImpl,
          ...(runLog ? { logger: runLog } : {}),
          budget,
        });
        return {
          ...emptyGithubCrawl(login),
          languages: [],
          repository,
        };
      } catch (error) {
        throw wrapGithubDataError(
          error,
          "GitHub crawl failed before a classified response",
        );
      }
    }

    const includePrivate = !publicOnly && payloadInput.includePrivate;
    const canPrivate = runCapabilities.canPrivate;
    if (
      decideIncludePrivate({ includePrivate, canPrivate }) === "fail_widget"
    ) {
      throw new GithubClientError(
        "fail_widget",
        "include_private requires canPrivate; refusing a silent public crawl",
      );
    }

    try {
      const crawl = await crawlGithubRest({
        login,
        token,
        cache,
        publicOnly: publicOnly || !canPrivate,
        includePrivate,
        canPrivate,
        includeForks: payloadInput.includeForks,
        includeArchived: payloadInput.includeArchived,
        fetchImpl,
        ...(runLog ? { logger: runLog } : {}),
        budget,
      });
      const request = {
        login,
        token,
        cache,
        publicOnly,
        fetchImpl,
        logger,
        budget,
      };
      const wants = (resource: GithubPayloadResource): boolean =>
        payloadInput.resources?.includes(resource) ?? !publicOnly;
      const [languages, calendar, pinnedItems, publicEvents] =
        await Promise.all([
          payloadInput.resources === undefined || wants("languages")
            ? fetchRepositoryLanguages({
                ...request,
                repositoryIds: crawl.repositoryIds,
              })
            : [],
          wants("contributions")
            ? fetchContributionCalendar({
                ...request,
                canContributions: runCapabilities.canContributions,
              })
            : undefined,
          wants("pinnedItems")
            ? fetchGithubPinnedItems({
                ...request,
                publicOnly: publicOnly || payloadInput.resources !== undefined,
              })
            : undefined,
          !publicOnly && wants("publicEvents")
            ? fetchGithubPublicEvents(request)
            : undefined,
        ]);
      budget.signal.throwIfAborted();
      return {
        ...crawl,
        languages,
        ...(calendar === undefined
          ? {}
          : { contributions: calendar.totalContributions, calendar }),
        ...(pinnedItems === undefined ? {} : { pinnedItems }),
        ...(publicEvents === undefined ? {} : { publicEvents }),
      };
    } catch (error) {
      throw wrapGithubDataError(
        error,
        "GitHub crawl failed before a classified response",
      );
    }
  }

  async function ensureProbe(
    budget: GithubRequestBudget,
  ): Promise<GithubProbeResult> {
    if (probeFailure) throw probeFailure;
    if (probe) return probe;
    try {
      // cachedGithubGet coalesces the transport and tracks each waiter's signal.
      probe = await fetchIdentityProbe({ token, cache, fetchImpl, budget });
      return probe;
    } catch (error) {
      if (!budget.signal.aborted && error instanceof GithubClientError) {
        probeFailure = error;
      }
      throw error;
    }
  }

  function getBudget(): GithubRequestBudget {
    runBudget ??= githubRequestBudget(options);
    return runBudget;
  }
}

/** For resolved accounts within a single client (fixed endpoint and credential). */
export function githubPayloadKey(input: GithubPayloadInput): string {
  const login = input.user.trim().toLowerCase();
  if (input.widget === "demo") return JSON.stringify(["demo", login]);
  if (input.widget === "repo") {
    return JSON.stringify(["repo", login, input.repo?.trim().toLowerCase()]);
  }
  return JSON.stringify([
    "crawl",
    login,
    input.includePrivate,
    input.includeForks,
    input.includeArchived,
    input.resources === undefined ? null : [...new Set(input.resources)].sort(),
  ]);
}

/** The parsed dump contains plain JSON data, never transport or caller objects. */
function freezePayload<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezePayload(child);
    Object.freeze(value);
  }
  return value;
}

export function inferGithubTokenClass(
  token: string,
  probe?: { login?: string; type?: string },
): TokenClass {
  const trimmed = token.trim();
  if (
    trimmed.startsWith("ghp_") ||
    trimmed.startsWith("github_pat_") ||
    trimmed.startsWith("gho_")
  ) {
    return "user_pat";
  }
  if (trimmed.startsWith("ghu_") || trimmed.startsWith("ghy_")) {
    return "github_app_install";
  }
  if (isBotIdentity(probe)) {
    return "github_app_install";
  }
  if (trimmed.startsWith("ghs_")) {
    return "actions_installation";
  }
  if (probe?.type?.toLowerCase() === "user") {
    return "user_pat";
  }
  return "actions_installation";
}

function isBotIdentity(probe?: { login?: string; type?: string }): boolean {
  if (probe == null) {
    return false;
  }
  if (probe.type?.toLowerCase() === "bot") {
    return true;
  }
  return (probe.login ?? "").toLowerCase().endsWith("[bot]");
}

function resolveLogin(payloadUser: string, configuredUser: string): string {
  const fromPayload = payloadUser.trim();
  if (fromPayload !== "") {
    return fromPayload;
  }
  return configuredUser.trim();
}

async function fetchIdentityProbe(input: {
  token: string;
  cache: GithubRequestCache;
  fetchImpl: GithubRestFetch;
  budget: GithubRequestBudget;
}): Promise<GithubProbeResult> {
  try {
    const body = await cachedGithubGet({
      ...input,
      url: GITHUB_PROBE_URL,
      params: {},
    });
    const parsed = parseProbe(body);
    if (parsed == null) {
      throw new GithubClientError(
        "fail_run",
        "GitHub identity probe response was invalid",
        { status: 200 },
      );
    }
    return parsed;
  } catch (error) {
    throw wrapGithubDataError(error, "GitHub identity probe did not complete");
  }
}

function parseProbe(
  value: unknown,
): (GithubProbeResult & { type: string }) | null {
  const record = asRecord(value);
  if (
    record == null ||
    typeof record.login !== "string" ||
    record.login.trim() === ""
  ) {
    return null;
  }
  return {
    login: record.login.trim(),
    type: typeof record.type === "string" ? record.type : "",
  };
}

function wrapGithubDataError(
  error: unknown,
  fallback: string,
): GithubClientError {
  if (error instanceof GithubClientError) {
    return error;
  }
  if (error instanceof GithubGraphqlError || error instanceof GithubRestError) {
    return new GithubClientError(error.outcome, error.message, {
      ...(error.status === undefined ? {} : { status: error.status }),
      cause: error,
    });
  }
  return new GithubClientError("fail_run", fallback, { cause: error });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value != null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}
