/**
 * Injectable HTTPS JSON client. One instance per run.
 * Order: token → cache/single-flight → ssrf → GET (manual redirect) → hops →
 * size cap → BOM-strip JSON.parse → dump schema → classifyHttp → backoff.
 * MUST NOT import octokit. No extra vendor client. Chips origins
 * shieldcn.dev + img.shields.io GET auth none.
 */

import type { LookupAddress } from "node:dns";
import { promises as dnsPromises } from "node:dns";
import { setTimeout } from "node:timers/promises";
import {
  classifyHttp,
  HTTP_RESPONSE_MAX_BYTES,
  publicUrlParts,
  type RunLogEvent,
  type RunLogSink,
  redactSecrets,
  type SkipFailOutcome,
} from "@profile-bits/core";
import { paramsFromUrl, RequestCache, type RestCacheAuth } from "../cache.js";
import { pinnedHttpsGet } from "../pinned-https.js";
import {
  BodyLimitError,
  discardBody,
  readBoundedBytes,
  waitWithSignal,
} from "../transport.js";
import { authorizationFromToken, authorizationHeaderValue } from "./auth.js";
import { assertSafeYamlHeaders, buildHttpRequestHeaders } from "./headers.js";
import { parseHttpJsonDump, parseRawBadgeJson } from "./payload.js";
import {
  assertSafeHttpUrl,
  HTTP_MAX_REDIRECTS,
  type HttpLookup,
  type HttpLookupAddress,
  HttpSsrfError,
  resolveValidatedAddresses,
} from "./ssrf.js";

export type { HttpLookup, HttpLookupAddress } from "./ssrf.js";

export const HTTP_USER_AGENT = "profile-bits-http/0";
export const HTTP_ACCEPT = "application/json";
export const HTTP_MAX_ATTEMPTS = 3;
export const HTTP_RETRY_BACKOFF_MS = [200, 400, 800] as const;
export const HTTP_RETRY_AFTER_CAP_MS = 10_000;
export const HTTP_TIMEOUT_MS_DEFAULT = 10_000;

/** Chips CDN hosts. Origin allowlist in addition to SSRF. No www / apex shields.io. */
export const HTTP_CHIPS_ALLOWED_HOSTNAMES = [
  "shieldcn.dev",
  "img.shields.io",
] as const;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export function isHttpChipsOrigin(hostname: string): boolean {
  const normalized = hostname.replace(/\.$/, "").toLowerCase();
  return (HTTP_CHIPS_ALLOWED_HOSTNAMES as readonly string[]).includes(
    normalized,
  );
}

function assertHttpChipsOrigin(url: URL): void {
  if (!isHttpChipsOrigin(url.hostname)) {
    throw new HttpSsrfError("forbidden chips origin");
  }
}

export type HttpClientErrorCode =
  | "timeout"
  | "ssrf"
  | "missing_token"
  | "http_status"
  | "invalid_json"
  | "forbidden_header"
  | "body_too_large"
  | "network";

export class HttpClientError extends Error {
  override readonly name = "HttpClientError";
  readonly outcome: SkipFailOutcome;
  readonly status: number | undefined;
  readonly code: HttpClientErrorCode | undefined;
  readonly host: string | undefined;
  readonly attempt: number | undefined;

  constructor(
    outcome: SkipFailOutcome,
    message: string,
    status?: number,
    options?: {
      cause?: unknown;
      code?: HttpClientErrorCode | undefined;
      host?: string | undefined;
      attempt?: number | undefined;
    },
  ) {
    super(redactSecrets(message), { cause: options?.cause });
    this.outcome = outcome;
    this.status = status;
    this.code = options?.code;
    this.host = options?.host;
    this.attempt = options?.attempt;
  }
}

export type HttpFetchInit = {
  method?: string;
  redirect?: "error" | "follow" | "manual";
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

export type HttpFetchResponse = {
  status: number;
  headers: { get(name: string): string | null };
  body: ReadableStream<Uint8Array> | null;
};

export type HttpFetch = (
  input: string,
  init?: HttpFetchInit,
) => Promise<HttpFetchResponse>;

export type CreateHttpClientInput = {
  fetch?: HttpFetch;
  lookup?: HttpLookup;
  token?: string | null;
  sleep?: (ms: number) => Promise<void>;
  logger?: RunLogSink;
  signal?: AbortSignal | undefined;
};

export type HttpJsonRequest = {
  url: string;
  timeout_ms?: number;
  headers?: Readonly<Record<string, string>>;
  auth?: "none";
};

export type HttpClient = {
  fetchJson: (request: HttpJsonRequest) => Promise<unknown>;
};

export function createHttpClient(
  input: CreateHttpClientInput = {},
): HttpClient {
  const fetchImpl = input.fetch;
  const lookup = input.lookup ?? defaultHttpLookup;
  const sleep =
    input.sleep ??
    ((ms) => setTimeout(ms, undefined, { signal: input.signal }));
  const token = input.token;
  const logger = input.logger;
  const cache = new RequestCache();
  const authorization = authorizationFromToken(token);
  const auth: RestCacheAuth =
    authorization.kind === "header" ? "bearer" : "none";

  return {
    async fetchJson(request) {
      input.signal?.throwIfAborted();
      try {
        assertSafeYamlHeaders(request.headers);
        const url = assertSafeHttpUrl(request.url);
        const chips = isHttpChipsOrigin(url.hostname);
        let requestAuth = auth;
        let requestAuthorization = authorizationHeaderValue(authorization);
        if (chips || request.auth === "none") {
          requestAuth = "none";
          requestAuthorization = undefined;
        } else if (authorization.kind === "missing") {
          throw new HttpClientError(
            "fail_widget",
            "missing http token",
            undefined,
            { code: "missing_token" },
          );
        }
        const timeoutMs = request.timeout_ms ?? HTTP_TIMEOUT_MS_DEFAULT;
        return await cache.get(
          {
            method: "GET",
            url: url.href,
            params: paramsFromUrl(url.href),
            auth: requestAuth,
            headers: request.headers,
          },
          () =>
            loadJson(url.href, {
              fetch: fetchImpl,
              lookup,
              sleep,
              authorization: requestAuthorization,
              timeoutMs,
              extraHeaders: request.headers,
              logger,
              chips,
              signal: input.signal,
            }),
        );
      } catch (error: unknown) {
        input.signal?.throwIfAborted();
        throw wrapFailWidget(error, authorizationHeaderValue(authorization), {
          host: hostnameOnly(request.url),
        });
      }
    },
  };
}

export async function defaultHttpLookup(
  hostname: string,
): Promise<LookupAddress[]> {
  return dnsPromises.lookup(hostname, { all: true });
}

async function loadJson(
  url: string,
  deps: {
    fetch?: HttpFetch | undefined;
    lookup: HttpLookup;
    sleep: (ms: number) => Promise<void>;
    authorization: string | undefined;
    timeoutMs: number;
    extraHeaders?: Readonly<Record<string, string>> | undefined;
    logger?: RunLogSink | undefined;
    chips: boolean;
    signal?: AbortSignal | undefined;
  },
): Promise<unknown> {
  const host = hostnameOnly(url);
  let lastStatus: number | undefined;
  for (let attempt = 1; attempt <= HTTP_MAX_ATTEMPTS; attempt += 1) {
    deps.signal?.throwIfAborted();
    const started = Date.now();
    let result: {
      status: number;
      headers: HttpFetchResponse["headers"];
      body: string;
    };
    try {
      result = await httpGet(url, deps);
    } catch (error: unknown) {
      emitHttpCall(deps.logger, url, started, { outcome: "fail_widget" });
      throw wrapFailWidget(error, deps.authorization, {
        host,
        attempt,
        timeoutMs: deps.timeoutMs,
      });
    }

    const classified = classifyHttp({ status: result.status });
    if (classified === "render") {
      try {
        const parsed = parseFetchedDump(parseJsonBody(result.body), deps.chips);
        emitHttpCall(deps.logger, url, started, {
          outcome: "ok",
          status: result.status,
        });
        return parsed;
      } catch (error: unknown) {
        emitHttpCall(deps.logger, url, started, {
          outcome: "fail_widget",
          status: result.status,
        });
        throw wrapFailWidget(error, deps.authorization, {
          host,
          attempt,
          timeoutMs: deps.timeoutMs,
        });
      }
    }

    lastStatus = result.status;
    emitHttpCall(deps.logger, url, started, {
      outcome: "fail_widget",
      status: result.status,
    });
    if (classified === "fail_after_backoff" && attempt < HTTP_MAX_ATTEMPTS) {
      await waitWithSignal(
        () =>
          deps.sleep(
            httpRetryDelayMs(attempt - 1, result.headers.get("retry-after")),
          ),
        deps.signal,
      );
      continue;
    }

    throw new HttpClientError(
      "fail_widget",
      httpStatusFailMessage(result.status, host),
      result.status,
      { code: "http_status", host, attempt },
    );
  }

  throw new HttpClientError(
    "fail_widget",
    httpStatusFailMessage(lastStatus, host),
    lastStatus,
    { code: "http_status", host, attempt: HTTP_MAX_ATTEMPTS },
  );
}

async function httpGet(
  urlString: string,
  deps: {
    fetch?: HttpFetch | undefined;
    lookup: HttpLookup;
    authorization: string | undefined;
    timeoutMs: number;
    extraHeaders?: Readonly<Record<string, string>> | undefined;
    chips: boolean;
    signal?: AbortSignal | undefined;
  },
): Promise<{
  status: number;
  headers: HttpFetchResponse["headers"];
  body: string;
}> {
  let current = assertSafeHttpUrl(urlString);
  if (deps.chips) {
    assertHttpChipsOrigin(current);
  }
  let redirects = 0;
  let includeAuthorization = true;
  const headers = buildHttpRequestHeaders(
    deps.authorization,
    deps.extraHeaders,
    { accept: HTTP_ACCEPT, userAgent: HTTP_USER_AGENT },
  );
  const deadline = AbortSignal.timeout(deps.timeoutMs);
  const signal =
    deps.signal === undefined
      ? deadline
      : AbortSignal.any([deadline, deps.signal]);

  try {
    for (;;) {
      const hopHeaders = headersForHop(headers, includeAuthorization);
      const addresses = await raceAbort(
        signal,
        resolveValidatedAddresses(current, deps.lookup),
      );
      const response = await waitWithSignal(
        () =>
          performGet(current, {
            fetch: deps.fetch,
            addresses,
            signal,
            headers: hopHeaders,
          }),
        signal,
        discardBody,
      );

      if (REDIRECT_STATUSES.has(response.status)) {
        discardBody(response);
        redirects += 1;
        if (redirects > HTTP_MAX_REDIRECTS) {
          throw new HttpSsrfError("too many redirects");
        }
        const next = nextRedirectUrl(current, response.headers.get("location"));
        if (deps.chips) {
          assertHttpChipsOrigin(next);
        }
        if (next.origin !== current.origin) {
          includeAuthorization = false;
        }
        current = next;
        continue;
      }

      const readBody = classifyHttp({ status: response.status }) === "render";
      if (!readBody) {
        discardBody(response);
      }
      return {
        status: response.status,
        headers: response.headers,
        body: readBody ? await readCappedBody(response, signal) : "",
      };
    }
  } catch (error: unknown) {
    throw hopLayerError(error);
  }
}

function headersForHop(
  headers: Record<string, string>,
  includeAuthorization: boolean,
): Record<string, string> {
  if (includeAuthorization) {
    return { ...headers };
  }
  const hopHeaders: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!/^authorization$/i.test(name)) {
      hopHeaders[name] = value;
    }
  }
  return hopHeaders;
}

async function raceAbort<T>(signal: AbortSignal, work: Promise<T>): Promise<T> {
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => {
      reject(
        signal.reason instanceof Error
          ? signal.reason
          : new HttpSsrfError("timeout"),
      );
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
  let workCause: unknown;
  const tracked = work.then(
    (value) => value,
    (cause) => {
      workCause = cause;
      throw cause;
    },
  );
  try {
    return await Promise.race([tracked, aborted]);
  } catch (error: unknown) {
    if (
      isAbortTimeout(error) ||
      (error instanceof HttpSsrfError && error.message === "timeout")
    ) {
      await Promise.resolve();
      if (
        workCause instanceof HttpSsrfError &&
        workCause.message !== "timeout"
      ) {
        throw workCause;
      }
    }
    throw error;
  } finally {
    if (onAbort != null) {
      signal.removeEventListener("abort", onAbort);
    }
    void work.then(undefined, () => undefined);
    void aborted.then(undefined, () => undefined);
    void tracked.then(undefined, () => undefined);
  }
}

async function performGet(
  url: URL,
  options: {
    fetch?: HttpFetch | undefined;
    addresses: readonly HttpLookupAddress[];
    signal: AbortSignal;
    headers: Record<string, string>;
  },
): Promise<HttpFetchResponse> {
  if (options.fetch != null) {
    return options.fetch(url.href, {
      method: "GET",
      redirect: "manual",
      headers: { ...options.headers },
      signal: options.signal,
    });
  }
  return pinnedHttpsGet(
    url,
    options.addresses,
    options.signal,
    options.headers,
  );
}

function nextRedirectUrl(current: URL, location: string | null): URL {
  if (location == null || location.trim() === "") {
    throw new HttpSsrfError("redirect missing location");
  }
  let next: URL;
  try {
    next = new URL(location, current);
  } catch (cause: unknown) {
    throw new HttpSsrfError("invalid redirect location", { cause });
  }
  if (next.protocol !== "https:") {
    throw new HttpSsrfError("https only");
  }
  return assertSafeHttpUrl(next.href);
}

async function readCappedBody(
  response: HttpFetchResponse,
  signal: AbortSignal,
): Promise<string> {
  try {
    const bytes = await readBoundedBytes(
      response,
      HTTP_RESPONSE_MAX_BYTES,
      signal,
    );
    return new TextDecoder().decode(bytes);
  } catch (error) {
    if (error instanceof BodyLimitError) {
      throw new HttpSsrfError("body exceeds 1 MiB", { cause: error });
    }
    if (signal.aborted) {
      throw new HttpSsrfError("timeout", { cause: error });
    }
    throw error;
  }
}

export function parseJsonBody(body: string): unknown {
  const stripped = body.replace(/^\uFEFF/, "");
  try {
    return JSON.parse(stripped) as unknown;
  } catch (cause: unknown) {
    throw new HttpClientError("fail_widget", "invalid json", undefined, {
      cause,
      code: "invalid_json",
    });
  }
}

function parseFetchedDump(parsed: unknown, chips: boolean): unknown {
  try {
    return chips ? parseRawBadgeJson(parsed) : parseHttpJsonDump(parsed);
  } catch (cause: unknown) {
    throw new HttpClientError("fail_widget", "invalid json", undefined, {
      cause,
      code: "invalid_json",
    });
  }
}

export function httpRetryDelayMs(
  attemptIndex: number,
  retryAfterHeader?: string | null,
): number {
  const fromHeader = parseRetryAfterMs(retryAfterHeader);
  if (fromHeader !== undefined) {
    return Math.min(Math.max(0, fromHeader), HTTP_RETRY_AFTER_CAP_MS);
  }
  const cappedIndex = Math.min(
    Math.max(0, attemptIndex),
    HTTP_RETRY_BACKOFF_MS.length - 1,
  );
  return HTTP_RETRY_BACKOFF_MS[cappedIndex] ?? 800;
}

function parseRetryAfterMs(value?: string | null): number | undefined {
  if (value == null) {
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed === "") {
    return undefined;
  }
  if (/^\d+$/u.test(trimmed)) {
    return Number(trimmed) * 1000;
  }
  const timestamp = Date.parse(trimmed);
  if (Number.isNaN(timestamp)) {
    return undefined;
  }
  return timestamp - Date.now();
}

function emitHttpCall(
  logger: RunLogSink | undefined,
  url: string,
  started: number,
  fields: Pick<RunLogEvent, "outcome" | "status">,
): void {
  if (logger === undefined) {
    return;
  }
  const { host, path } = publicUrlParts(url);
  logger({
    v: 1,
    src: "profile-bits",
    kind: "call",
    pkg: "integrations",
    integration: "http",
    op: "rest.get",
    host,
    path,
    duration_ms: Date.now() - started,
    ...fields,
  });
}

function wrapFailWidget(
  error: unknown,
  secret?: string,
  context: {
    host?: string | undefined;
    attempt?: number;
    timeoutMs?: number;
  } = {},
): HttpClientError {
  if (error instanceof HttpClientError) {
    if (
      (error.host == null && context.host != null) ||
      (error.attempt == null && context.attempt != null)
    ) {
      return new HttpClientError(error.outcome, error.message, error.status, {
        cause: error.cause ?? error,
        code: error.code,
        host: error.host ?? context.host,
        attempt: error.attempt ?? context.attempt,
      });
    }
    return error;
  }
  const code = clientErrorCode(error);
  const host = context.host;
  const message = failWidgetMessage(error, code, host, context.timeoutMs);
  return new HttpClientError(
    "fail_widget",
    redactSecrets(message, secret == null ? [] : [secret]),
    undefined,
    {
      cause: error,
      code,
      host,
      attempt: context.attempt,
    },
  );
}

function clientErrorCode(error: unknown): HttpClientErrorCode {
  if (error instanceof HttpSsrfError) {
    if (error.message === "timeout") {
      return "timeout";
    }
    if (error.message.includes("body exceeds")) {
      return "body_too_large";
    }
    return "ssrf";
  }
  if (isAbortTimeout(error)) {
    return "timeout";
  }
  if (error instanceof Error && error.message === "forbidden header") {
    return "forbidden_header";
  }
  return "network";
}

function failWidgetMessage(
  error: unknown,
  code: HttpClientErrorCode,
  host: string | undefined,
  timeoutMs: number | undefined,
): string {
  if (code === "timeout") {
    let message = "timeout";
    if (host != null && host !== "") {
      message += ` for ${host}`;
    }
    if (timeoutMs != null) {
      message += ` (${timeoutMs}ms)`;
    }
    return message;
  }
  return error instanceof Error ? error.message : "HTTP JSON request failed";
}

function httpStatusFailMessage(
  status: number | undefined,
  host: string | undefined,
): string {
  const statusPart = status ?? "unknown";
  if (host == null || host === "") {
    return `HTTP JSON request failed (${statusPart})`;
  }
  return `HTTP JSON request failed (${statusPart}) for ${host}`;
}

function hostnameOnly(urlString: string): string | undefined {
  try {
    const hostname = new URL(urlString).hostname;
    return hostname === "" ? undefined : hostname;
  } catch {
    return undefined;
  }
}

function isAbortTimeout(error: unknown): boolean {
  if (error instanceof HttpSsrfError) {
    return error.message === "timeout";
  }
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    error.message === "The operation was aborted due to timeout"
  );
}

function hopLayerError(error: unknown): never {
  if (error instanceof HttpSsrfError) {
    throw error;
  }
  if (isAbortTimeout(error)) {
    throw new HttpSsrfError("timeout", { cause: error });
  }
  throw error;
}
