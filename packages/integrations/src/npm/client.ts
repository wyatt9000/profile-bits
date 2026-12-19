/**
 * Public npm downloads + registry. Auth none. Identity is the package name.
 * GET https://api.npmjs.org/downloads/range/last-month/{package}
 * GET https://registry.npmjs.org/{package}/latest for package cards.
 * GET https://registry.npmjs.org/{package} for explicit full dumps.
 * Timeout 10s, body cap 1 MiB, redirect error.
 * HTTP 401, 403, 404, and 429 are fail_widget.
 */
import { RequestCache, type RestCacheParts } from "../cache.js";
import { BodyLimitError, readBoundedBytes } from "../transport.js";
import { npmAuthorizationHeader, npmRequiresAuthorization } from "./auth.js";
import { normalizeNpmPackageName } from "./package.js";
import {
  type NpmDump,
  parseNpmDownloads,
  parseNpmDump,
  parseNpmRegistry,
} from "./payload.js";

export const NPM_TIMEOUT_MS = 10_000;
export const NPM_MAX_BYTES = 1_048_576;
export const NPM_DOWNLOADS_HOST = "api.npmjs.org";
export const NPM_REGISTRY_HOST = "registry.npmjs.org";
export const NPM_FAIL_WIDGET_STATUSES = [401, 403, 404, 429] as const;

export { normalizeNpmPackageName };

const NPM_REQUEST_HEADERS: Readonly<Record<string, string>> = {
  Accept: "application/json",
  ...npmAuthorizationHeader(),
};

export class NpmClientError extends Error {
  override readonly name = "NpmClientError";
  readonly outcome = "fail_widget" as const;
  readonly status?: number;

  constructor(message: string, status?: number, options?: { cause?: unknown }) {
    super(message, options);
    if (status !== undefined) {
      this.status = status;
    }
  }
}

export type NpmFetch = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

export type CreateNpmClientInput = {
  fetch?: NpmFetch;
};

export function classifyNpmHttp(status: number): "fail_widget" | "render" {
  if (status === 200) {
    return "render";
  }
  return "fail_widget";
}

export function npmDownloadsUrl(packageName: string): string {
  const encoded = packageName
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `https://${NPM_DOWNLOADS_HOST}/downloads/range/last-month/${encoded}`;
}

export function npmRegistryUrl(packageName: string): string {
  const url = new URL(`https://${NPM_REGISTRY_HOST}/`);
  url.pathname = `/${encodeURIComponent(packageName)}`;
  return url.href;
}

export function npmLatestUrl(packageName: string): string {
  return `${npmRegistryUrl(packageName)}/latest`;
}

export function assertPinnedNpmUrl(urlString: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch (cause: unknown) {
    throw new NpmClientError("npm invalid url — fail_widget", undefined, {
      cause,
    });
  }
  if (parsed.protocol !== "https:") {
    throw new NpmClientError("npm https only — fail_widget");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new NpmClientError("npm url userinfo — fail_widget");
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new NpmClientError("npm url query — fail_widget");
  }
  if (parsed.origin === `https://${NPM_DOWNLOADS_HOST}`) {
    const prefix = "/downloads/range/last-month/";
    if (!parsed.pathname.startsWith(prefix) || parsed.pathname === prefix) {
      throw new NpmClientError("npm pinned path — fail_widget");
    }
    return parsed;
  }
  if (parsed.origin === `https://${NPM_REGISTRY_HOST}`) {
    if (parsed.pathname === "/" || parsed.pathname.includes("..")) {
      throw new NpmClientError("npm pinned path — fail_widget");
    }
    return parsed;
  }
  throw new NpmClientError("npm pinned host — fail_widget");
}

function requireNpmPackageName(value: string): string {
  if (value.trim() === "") {
    throw new NpmClientError("npm missing package — fail_widget");
  }
  const name = normalizeNpmPackageName(value);
  if (name === undefined) {
    throw new NpmClientError("npm invalid package — fail_widget");
  }
  return name;
}

export function createNpmClient(input: CreateNpmClientInput = {}) {
  const fetchImpl = input.fetch ?? fetch;
  const cache = new RequestCache();

  if (npmRequiresAuthorization() || "Authorization" in NPM_REQUEST_HEADERS) {
    throw new NpmClientError("npm must not send Authorization");
  }

  function requestJson(
    url: string,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    signal?.throwIfAborted();
    const parsed = assertPinnedNpmUrl(url);
    const parts: RestCacheParts = {
      method: "GET",
      url: parsed.origin + parsed.pathname,
      params: {},
      auth: "none",
      headers: NPM_REQUEST_HEADERS,
    };
    return cache.get(parts, () => sendJson(parsed.href, signal));
  }

  async function sendJson(
    url: string,
    parentSignal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const timeout = AbortSignal.timeout(NPM_TIMEOUT_MS);
    const signal =
      parentSignal === undefined
        ? timeout
        : AbortSignal.any([parentSignal, timeout]);
    let response: Response;
    try {
      signal.throwIfAborted();
      response = await fetchImpl(url, {
        method: "GET",
        redirect: "error",
        headers: NPM_REQUEST_HEADERS,
        signal,
      });
    } catch (cause: unknown) {
      parentSignal?.throwIfAborted();
      throw new NpmClientError("npm request failed — fail_widget", undefined, {
        cause,
      });
    }
    if (classifyNpmHttp(response.status) !== "render") {
      await response.body?.cancel();
      throw new NpmClientError(
        `npm HTTP ${response.status} — fail_widget`,
        response.status,
      );
    }
    let body: Uint8Array;
    try {
      body = await readBoundedBytes(response, NPM_MAX_BYTES, signal);
    } catch (cause: unknown) {
      parentSignal?.throwIfAborted();
      const message =
        cause instanceof BodyLimitError
          ? "npm body too large — fail_widget"
          : "npm request failed — fail_widget";
      throw new NpmClientError(message, response.status, { cause });
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(body)) as unknown;
    } catch (cause: unknown) {
      throw new NpmClientError("npm invalid json — fail_widget", 200, {
        cause,
      });
    }
    if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new NpmClientError("npm json object required — fail_widget", 200);
    }
    return parsed as Record<string, unknown>;
  }

  return {
    async fetchDownloads(
      packageName: string,
      signal?: AbortSignal,
    ): Promise<Pick<NpmDump, "package" | "downloads">> {
      const name = requireNpmPackageName(packageName);
      const downloads = parseNpmDownloads(
        await requestJson(npmDownloadsUrl(name), signal),
      );
      if (downloads === null) {
        throw new NpmClientError("npm invalid downloads — fail_widget");
      }
      return { package: name, downloads };
    },
    async fetchPackage(
      packageName: string,
      signal?: AbortSignal,
    ): Promise<Pick<NpmDump, "package" | "registry">> {
      const name = requireNpmPackageName(packageName);
      const registry = parseNpmRegistry(
        await requestJson(npmLatestUrl(name), signal),
      );
      if (registry === null) {
        throw new NpmClientError("npm invalid metadata — fail_widget");
      }
      return { package: name, registry };
    },
    async fetchDump(
      packageName: string,
      signal?: AbortSignal,
    ): Promise<NpmDump> {
      const name = requireNpmPackageName(packageName);
      const [downloads, registry] = await Promise.all([
        requestJson(npmDownloadsUrl(name), signal),
        requestJson(npmRegistryUrl(name), signal),
      ]);
      const dump = parseNpmDump({ packageName: name, downloads, registry });
      if (dump == null) {
        throw new NpmClientError("npm invalid dump — fail_widget");
      }
      return dump;
    },
  };
}
