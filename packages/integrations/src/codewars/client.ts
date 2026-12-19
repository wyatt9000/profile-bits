/**
 * Codewars API v1. Auth none. GET /api/v1/users/{user}.
 * 10s abort, 1 MiB cap, redirect: "error".
 * 404 / 401 / 403 / 429 are fail_widget (403 and 429 are not classifyHttp backoff).
 */
import {
  CODEWARS_MAX_BYTES,
  CODEWARS_REDIRECT,
  CODEWARS_TIMEOUT_MS,
  CODEWARS_USERS_URL,
} from "../../../core/src/catalog/codewars.ts";
import { RequestCache, type RestCacheParts } from "../cache.js";
import { codewarsAuthorizationHeader } from "./auth.js";
import { type CodewarsDump, parseCodewarsDump } from "./payload.js";
import { normalizeCodewarsUser } from "./user.js";

export const CODEWARS_USER_AGENT =
  "profile-bits-codewars/0 (+https://github.com/wyatt9000/profile-bits)";

export class CodewarsClientError extends Error {
  override readonly name = "CodewarsClientError";
  readonly outcome = "fail_widget" as const;
  readonly status?: number;

  constructor(message: string, status?: number, options?: { cause?: unknown }) {
    super(message, options);
    if (status !== undefined) {
      this.status = status;
    }
  }
}

export type CodewarsFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type CreateCodewarsClientInput = {
  fetch?: CodewarsFetch;
};

export type CodewarsClient = {
  fetchDump: (user: string) => Promise<CodewarsDump>;
};

const clients = new WeakMap<object, CodewarsClient>();

export function getSharedCodewarsClient(
  run: object,
  input: CreateCodewarsClientInput = {},
): CodewarsClient {
  const existing = clients.get(run);
  if (existing !== undefined) {
    return existing;
  }
  const created = createCodewarsClient(input);
  clients.set(run, created);
  return created;
}

export function codewarsUserUrl(user: string): string {
  return `${CODEWARS_USERS_URL}${encodeURIComponent(user)}`;
}

export function assertPinnedCodewarsUrl(urlString: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch (cause: unknown) {
    throw new CodewarsClientError(
      "codewars invalid url — fail_widget",
      undefined,
      { cause },
    );
  }
  if (parsed.protocol !== "https:") {
    throw new CodewarsClientError("codewars https only — fail_widget");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new CodewarsClientError("codewars url userinfo — fail_widget");
  }
  if (parsed.hostname !== "www.codewars.com" || parsed.port !== "") {
    throw new CodewarsClientError("codewars pinned host — fail_widget");
  }
  if (!/^\/api\/v1\/users\/[^/]+$/.test(parsed.pathname)) {
    throw new CodewarsClientError("codewars pinned path — fail_widget");
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new CodewarsClientError("codewars pinned url — fail_widget");
  }
  return parsed;
}

/** Non-2xx fails the widget, including 404, 401, 403, and 429. */
export function classifyCodewarsHttp(status: number): "render" | "fail_widget" {
  if (status >= 200 && status < 300) {
    return "render";
  }
  return "fail_widget";
}

export function createCodewarsClient(
  input: CreateCodewarsClientInput = {},
): CodewarsClient {
  const fetchImpl = input.fetch ?? globalThis.fetch;
  const cache = new RequestCache();

  async function getJson(url: string): Promise<Record<string, unknown>> {
    const parsed = assertPinnedCodewarsUrl(url);
    const parts: RestCacheParts = {
      method: "GET",
      url: parsed.origin + parsed.pathname,
      params: {},
      auth: "none",
      headers: {
        Accept: "application/json",
        "User-Agent": CODEWARS_USER_AGENT,
      },
    };
    return cache.get(parts, () => sendJson(fetchImpl, parsed.href));
  }

  return {
    async fetchDump(user: string): Promise<CodewarsDump> {
      const name = normalizeCodewarsUser(user);
      if (name === undefined) {
        throw new CodewarsClientError("codewars invalid user — fail_widget");
      }
      const body = await getJson(codewarsUserUrl(name));
      const dump = parseCodewarsDump(body);
      if (dump == null) {
        throw new CodewarsClientError("codewars invalid dump — fail_widget");
      }
      return dump;
    },
  };
}

async function sendJson(
  fetchImpl: CodewarsFetch,
  url: string,
): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": CODEWARS_USER_AGENT,
    ...codewarsAuthorizationHeader(),
  };
  if ("Authorization" in headers) {
    throw new CodewarsClientError(
      "codewars must not send Authorization — fail_widget",
    );
  }
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      redirect: CODEWARS_REDIRECT,
      cache: "no-store",
      headers,
      signal: AbortSignal.timeout(CODEWARS_TIMEOUT_MS),
    });
  } catch (cause: unknown) {
    if (cause instanceof CodewarsClientError) {
      throw cause;
    }
    if (isRedirectFetchError(cause)) {
      throw new CodewarsClientError(
        "codewars redirect — fail_widget",
        undefined,
        { cause },
      );
    }
    if (isTimeoutError(cause)) {
      throw new CodewarsClientError(
        "codewars timeout — fail_widget",
        undefined,
        { cause },
      );
    }
    throw new CodewarsClientError(
      "codewars request failed — fail_widget",
      undefined,
      { cause },
    );
  }
  const outcome = classifyCodewarsHttp(response.status);
  if (outcome !== "render") {
    await response.body?.cancel();
    throw new CodewarsClientError(
      `codewars HTTP ${response.status} — fail_widget`,
      response.status,
    );
  }
  const body = await readCappedBody(response);
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch (cause: unknown) {
    throw new CodewarsClientError(
      "codewars invalid json — fail_widget",
      response.status,
      { cause },
    );
  }
  if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new CodewarsClientError(
      "codewars json object required — fail_widget",
      response.status,
    );
  }
  return parsed as Record<string, unknown>;
}

async function readCappedBody(response: Response): Promise<string> {
  const declared = response.headers.get("content-length");
  if (declared != null && declared.trim() !== "") {
    const length = Number(declared);
    if (Number.isFinite(length) && length > CODEWARS_MAX_BYTES) {
      await response.body?.cancel();
      throw new CodewarsClientError("body exceeds 1 MiB — fail_widget");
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
      if (total > CODEWARS_MAX_BYTES) {
        cancelled = true;
        await reader.cancel();
        throw new CodewarsClientError("body exceeds 1 MiB — fail_widget");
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
