/**
 * Lobsters public user JSON. Auth none.
 * GET https://lobste.rs/~{user}.json
 * Stories: https://lobste.rs/~{user}/stories.json
 * 10s abort, 1 MiB cap, redirect: "error".
 * 404 / 401 / 403 / 429 are fail_widget (403 and 429 are not classifyHttp backoff).
 */
import {
  LOBSTERS_MAX_BYTES,
  LOBSTERS_REDIRECT,
  LOBSTERS_TIMEOUT_MS,
  LOBSTERS_USER_URL,
} from "../../../core/src/catalog/lobsters.ts";
import { RequestCache, type RestCacheParts } from "../cache.js";
import { lobstersAuthorizationHeader } from "./auth.js";
import { type LobstersDump, parseLobstersDump } from "./payload.js";
import { normalizeLobstersUser } from "./user.js";

export const LOBSTERS_USER_AGENT =
  "profile-bits-lobsters/0 (+https://github.com/wyatt9000/profile-bits)";

export class LobstersClientError extends Error {
  override readonly name = "LobstersClientError";
  readonly outcome = "fail_widget" as const;
  readonly status?: number;

  constructor(message: string, status?: number, options?: { cause?: unknown }) {
    super(message, options);
    if (status !== undefined) {
      this.status = status;
    }
  }
}

export type LobstersFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type CreateLobstersClientInput = {
  fetch?: LobstersFetch;
};

export type LobstersClient = {
  fetchDump: (user: string) => Promise<LobstersDump>;
};

const clients = new WeakMap<object, LobstersClient>();

export function getSharedLobstersClient(
  run: object,
  input: CreateLobstersClientInput = {},
): LobstersClient {
  const existing = clients.get(run);
  if (existing !== undefined) {
    return existing;
  }
  const created = createLobstersClient(input);
  clients.set(run, created);
  return created;
}

export function lobstersUserUrl(user: string): string {
  return `${LOBSTERS_USER_URL}${encodeURIComponent(user)}.json`;
}

export function lobstersStoriesUrl(user: string): string {
  return `${LOBSTERS_USER_URL}${encodeURIComponent(user)}/stories.json`;
}

export function assertPinnedLobstersUrl(urlString: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch (cause: unknown) {
    throw new LobstersClientError(
      "lobsters invalid url — fail_widget",
      undefined,
      { cause },
    );
  }
  if (parsed.protocol !== "https:") {
    throw new LobstersClientError("lobsters https only — fail_widget");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new LobstersClientError("lobsters url userinfo — fail_widget");
  }
  if (parsed.hostname !== "lobste.rs" || parsed.port !== "") {
    throw new LobstersClientError("lobsters pinned host — fail_widget");
  }
  if (!/^\/~[^/]+(?:\/stories)?\.json$/.test(parsed.pathname)) {
    throw new LobstersClientError("lobsters pinned path — fail_widget");
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new LobstersClientError("lobsters pinned url — fail_widget");
  }
  return parsed;
}

/** Non-2xx fails the widget, including 404, 401, 403, and 429. */
export function classifyLobstersHttp(status: number): "render" | "fail_widget" {
  if (status >= 200 && status < 300) {
    return "render";
  }
  return "fail_widget";
}

export function createLobstersClient(
  input: CreateLobstersClientInput = {},
): LobstersClient {
  const fetchImpl = input.fetch ?? globalThis.fetch;
  const cache = new RequestCache();

  async function getJson(url: string): Promise<object> {
    const value = await getJsonValue(fetchImpl, cache, url);
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      throw new LobstersClientError(
        "lobsters json object required — fail_widget",
      );
    }
    return value;
  }

  return {
    async fetchDump(user: string): Promise<LobstersDump> {
      const name = normalizeLobstersUser(user);
      if (name === undefined) {
        throw new LobstersClientError("lobsters invalid user — fail_widget");
      }
      const body = await getJson(lobstersUserUrl(name));
      const dump = parseLobstersDump(body);
      if (dump == null) {
        throw new LobstersClientError("lobsters invalid dump — fail_widget");
      }
      if (dump.stories === undefined) {
        try {
          const stories = await getJsonValue(
            fetchImpl,
            cache,
            lobstersStoriesUrl(name),
          );
          if (Array.isArray(stories)) {
            dump.stories = stories;
          }
        } catch (cause: unknown) {
          if (!(cause instanceof LobstersClientError)) {
            throw cause;
          }
        }
      }
      return dump;
    },
  };
}

async function getJsonValue(
  fetchImpl: LobstersFetch,
  cache: RequestCache,
  url: string,
): Promise<unknown> {
  const parsed = assertPinnedLobstersUrl(url);
  const parts: RestCacheParts = {
    method: "GET",
    url: parsed.origin + parsed.pathname,
    params: {},
    auth: "none",
    headers: {
      Accept: "application/json",
      "User-Agent": LOBSTERS_USER_AGENT,
    },
  };
  return cache.get(parts, () => sendJson(fetchImpl, parsed.href));
}

async function sendJson(
  fetchImpl: LobstersFetch,
  url: string,
): Promise<unknown> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": LOBSTERS_USER_AGENT,
    ...lobstersAuthorizationHeader(),
  };
  if ("Authorization" in headers) {
    throw new LobstersClientError(
      "lobsters must not send Authorization — fail_widget",
    );
  }
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      redirect: LOBSTERS_REDIRECT,
      cache: "no-store",
      headers,
      signal: AbortSignal.timeout(LOBSTERS_TIMEOUT_MS),
    });
  } catch (cause: unknown) {
    if (cause instanceof LobstersClientError) {
      throw cause;
    }
    if (isRedirectFetchError(cause)) {
      throw new LobstersClientError(
        "lobsters redirect — fail_widget",
        undefined,
        { cause },
      );
    }
    if (isTimeoutError(cause)) {
      throw new LobstersClientError(
        "lobsters timeout — fail_widget",
        undefined,
        { cause },
      );
    }
    throw new LobstersClientError(
      "lobsters request failed — fail_widget",
      undefined,
      { cause },
    );
  }
  const outcome = classifyLobstersHttp(response.status);
  if (outcome !== "render") {
    await response.body?.cancel();
    throw new LobstersClientError(
      `lobsters HTTP ${response.status} — fail_widget`,
      response.status,
    );
  }
  const body = await readCappedBody(response);
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch (cause: unknown) {
    throw new LobstersClientError(
      "lobsters invalid json — fail_widget",
      response.status,
      { cause },
    );
  }
  if (parsed == null || typeof parsed !== "object") {
    throw new LobstersClientError(
      "lobsters json object required — fail_widget",
      response.status,
    );
  }
  return parsed;
}

async function readCappedBody(response: Response): Promise<string> {
  const declared = response.headers.get("content-length");
  if (declared != null && declared.trim() !== "") {
    const length = Number(declared);
    if (Number.isFinite(length) && length > LOBSTERS_MAX_BYTES) {
      await response.body?.cancel();
      throw new LobstersClientError("body exceeds 1 MiB — fail_widget");
    }
  }
  if (response.body == null) {
    return "";
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let cancelled = false;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) {
        break;
      }
      total += next.value.byteLength;
      if (total > LOBSTERS_MAX_BYTES) {
        cancelled = true;
        await reader.cancel();
        throw new LobstersClientError("body exceeds 1 MiB — fail_widget");
      }
      chunks.push(next.value);
    }
  } finally {
    if (!cancelled) {
      reader.releaseLock();
    }
  }
  return new TextDecoder().decode(concatBytes(chunks, total));
}

function concatBytes(chunks: readonly Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function isRedirectFetchError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const cause =
    "cause" in error ? String((error as { cause?: unknown }).cause) : "";
  const haystack = `${error.message} ${cause}`.toLowerCase();
  return haystack.includes("redirect");
}

function isTimeoutError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  const name = error.name.toLowerCase();
  const message = error.message.toLowerCase();
  return (
    name === "timeouterror" ||
    name === "aborterror" ||
    message.includes("timeout") ||
    message.includes("aborted")
  );
}
