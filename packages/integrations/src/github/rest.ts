/**
 * Authenticated REST: owner crawl (stats/languages) plus GET
 * /repos/{owner}/{repo} (widget repo). Filter forks/archived first, then
 * cap 500. Never unauth. Never REST /repos/{owner}/{repo}/languages.
 * Identity probe (GET /user) is T111e — not this module.
 */

import {
  decideIncludePrivate,
  isMissingToken,
  loginsMatch,
  publicUrlParts,
  type RunLogSink,
  type SkipFailOutcome,
} from "@profile-bits/core";
import type { GithubRequestCache } from "./cache.js";
import {
  type GithubOwnerRepository,
  type GithubRepository,
  type GithubRestCrawlResult,
  parseGithubOwnerRepository,
  parseGithubRepository,
  parseGithubUser,
} from "./payload.js";
import { classifyGithubRateLimit } from "./rate-limit.js";
import {
  fetchGithubJson,
  type GithubRequestBudget,
  type GithubTransportBudget,
  githubHeaders,
  githubRequestBudget,
} from "./request.js";

export type {
  GithubOwnerRepository,
  GithubRepository,
  GithubRestCrawlResult,
  GithubRestUser,
} from "./payload.js";

export const GITHUB_API_ORIGIN = "https://api.github.com";
export const GITHUB_API_VERSION = "2022-11-28";
export const GITHUB_REST_PER_PAGE = 100;
export const GITHUB_REST_REPO_CAP = 500;
export const GITHUB_REST_DEPENDENT_WIDGETS = ["stats", "languages"] as const;

export type GithubRestDependentWidget =
  (typeof GITHUB_REST_DEPENDENT_WIDGETS)[number];

export type GithubRestFetch = (
  input: URL,
  init?: RequestInit,
) => Promise<Response>;

export type GithubRestCrawlInput = {
  login: string;
  token: string | undefined | null;
  cache: GithubRequestCache;
  publicOnly?: boolean;
  includePrivate?: boolean;
  canPrivate?: boolean;
  includeForks?: boolean;
  includeArchived?: boolean;
  fetchImpl?: GithubRestFetch;
  logger?: RunLogSink;
  budget?: GithubRequestBudget;
};

export type GithubRepoFetchInput = {
  repo: string;
  token: string | undefined | null;
  cache: GithubRequestCache;
  publicOnly?: boolean;
  fetchImpl?: GithubRestFetch;
  logger?: RunLogSink;
  budget?: GithubRequestBudget;
};

export class GithubRestError extends Error {
  override readonly name = "GithubRestError";
  readonly outcome: SkipFailOutcome;
  readonly status?: number;
  readonly widgets: readonly GithubRestDependentWidget[];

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
    this.widgets = GITHUB_REST_DEPENDENT_WIDGETS;
  }
}

/**
 * Coalesce user + owner-repo pages through the run-scoped REST cache.
 * Stars and languages share the returned ordered id list.
 */
export async function crawlGithubRest(
  input: GithubRestCrawlInput,
): Promise<GithubRestCrawlResult> {
  const rawToken = input.token ?? "";
  if (isMissingToken(rawToken)) {
    throw new GithubRestError(
      "fail_job",
      "github_token is missing; refusing unauthenticated GitHub REST",
    );
  }

  const publicOnly = input.publicOnly === true;
  const includePrivate = !publicOnly && input.includePrivate === true;
  const canPrivate = input.canPrivate === true;
  const includeForks = input.includeForks === true;
  const includeArchived = input.includeArchived === true;
  const token = rawToken.trim();
  const fetchImpl = input.fetchImpl ?? fetch;
  const logger = input.logger;
  const budget = input.budget ?? githubRequestBudget();

  if (decideIncludePrivate({ includePrivate, canPrivate }) === "fail_widget") {
    throw new GithubRestError(
      "fail_widget",
      "include_private requires canPrivate; refusing a silent public crawl",
    );
  }

  const user = parseGithubUser(
    await cachedGithubGet({
      cache: input.cache,
      url: userUrl(input.login),
      params: {},
      token,
      fetchImpl,
      logger,
      budget,
    }),
  );
  if (user == null || !loginsMatch(user.login, input.login)) {
    throw new GithubRestError("fail_run", "GitHub user response was invalid", {
      status: 200,
    });
  }

  const repositories = await listOwnerRepositories({
    login: input.login,
    token,
    cache: input.cache,
    fetchImpl,
    logger,
    budget,
    publicOnly,
    includePrivate,
    canPrivate,
    includeForks,
    includeArchived,
  });

  return {
    user,
    repositories,
    repositoryIds: repositories.map((repo) => repo.nodeId),
  };
}

/**
 * Authenticated GET /repos/{owner}/{repo}. Primary language is the repo
 * object `language` string only — never REST /languages, never GraphQL.
 */
export async function fetchGithubRepo(
  input: GithubRepoFetchInput,
): Promise<GithubRepository> {
  const rawToken = input.token ?? "";
  if (isMissingToken(rawToken)) {
    throw new GithubRestError(
      "fail_job",
      "github_token is missing; refusing unauthenticated GitHub REST",
    );
  }

  const { owner, name } = splitRepoFullName(input.repo);
  const token = rawToken.trim();
  const fetchImpl = input.fetchImpl ?? fetch;
  const body = await cachedGithubGet({
    cache: input.cache,
    url: repoUrl(owner, name),
    params: {},
    token,
    fetchImpl,
    logger: input.logger,
    budget: input.budget ?? githubRequestBudget(),
  });
  if (input.publicOnly === true && !isPublicRepository(body)) {
    throw new GithubRestError("fail_widget", "GitHub repository not found", {
      status: 404,
    });
  }
  const repository = parseGithubRepository(body);
  if (
    repository == null ||
    !loginsMatch(repository.fullName, `${owner}/${name}`)
  ) {
    throw new GithubRestError(
      "fail_run",
      "GitHub repository response was invalid",
      { status: 200 },
    );
  }
  return repository;
}

function isPublicRepository(value: unknown): boolean {
  return (
    value != null &&
    typeof value === "object" &&
    "private" in value &&
    value.private === false &&
    (!("visibility" in value) || value.visibility === "public")
  );
}

async function listOwnerRepositories(input: {
  login: string;
  token: string;
  cache: GithubRequestCache;
  fetchImpl: GithubRestFetch;
  logger?: RunLogSink | undefined;
  budget: GithubRequestBudget;
  publicOnly: boolean;
  includePrivate: boolean;
  canPrivate: boolean;
  includeForks: boolean;
  includeArchived: boolean;
}): Promise<GithubOwnerRepository[]> {
  const collected: GithubOwnerRepository[] = [];
  const reposUrl = ownerReposUrl(
    input.login,
    input.includePrivate && input.canPrivate,
  );

  for (let page = 1; ; page += 1) {
    const body = await cachedGithubGet({
      cache: input.cache,
      url: reposUrl,
      params: {
        type: "owner",
        per_page: String(GITHUB_REST_PER_PAGE),
        page: String(page),
      },
      token: input.token,
      fetchImpl: input.fetchImpl,
      logger: input.logger,
      budget: input.budget,
    });
    if (!Array.isArray(body)) {
      throw new GithubRestError(
        "fail_run",
        `GitHub owner repos page ${page} was not an array`,
        { status: 200 },
      );
    }

    for (const entry of body) {
      if (input.publicOnly && !isPublicRepository(entry)) {
        continue;
      }
      const repo = parseGithubOwnerRepository(entry);
      if (repo == null || !keepRepo(repo, input)) {
        continue;
      }
      collected.push(repo);
      if (collected.length >= GITHUB_REST_REPO_CAP) {
        return collected.slice(0, GITHUB_REST_REPO_CAP);
      }
    }

    if (body.length < GITHUB_REST_PER_PAGE) {
      return collected;
    }
  }
}

function keepRepo(
  repo: GithubOwnerRepository,
  options: {
    includePrivate: boolean;
    canPrivate: boolean;
    includeForks: boolean;
    includeArchived: boolean;
  },
): boolean {
  if (repo.private && !(options.includePrivate && options.canPrivate)) {
    return false;
  }
  if (repo.fork && !options.includeForks) {
    return false;
  }
  if (repo.archived && !options.includeArchived) {
    return false;
  }
  return true;
}

export async function cachedGithubGet(input: {
  cache: GithubRequestCache;
  url: string;
  params: Readonly<Record<string, string>>;
  token: string;
  fetchImpl: GithubRestFetch;
  logger?: RunLogSink | undefined;
  budget: GithubRequestBudget;
}): Promise<unknown> {
  assertNotLanguagesUrl(input.url);
  if (isMissingToken(input.token)) {
    throw new GithubRestError(
      "fail_job",
      "github_token is missing; refusing unauthenticated GitHub REST",
    );
  }
  const cache = input.cache.forCredential(input.token);
  try {
    return await cache.rest(
      { method: "GET", url: input.url, params: input.params },
      input.budget,
      (budget) => githubGetUncached({ ...input, cache, budget }),
    );
  } catch (error) {
    throw restFailure(error);
  }
}

async function githubGetUncached(
  input: Omit<Parameters<typeof cachedGithubGet>[0], "budget"> & {
    budget: GithubTransportBudget;
  },
): Promise<unknown> {
  const url = withSearchParams(input.url, input.params);
  const startedMs = performance.now();
  try {
    const { status, body, outcome } = await fetchGithubJson({
      cache: input.cache,
      url,
      fetchImpl: input.fetchImpl,
      budget: input.budget,
      init: {
        method: "GET",
        redirect: "error",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${input.token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": GITHUB_API_VERSION,
          "User-Agent": "profile-bits",
        },
      },
      classify: (response, responseBody) =>
        classifyGithubRateLimit({
          status: response.status,
          body: responseBody,
          headers: githubHeaders(response.headers),
        }),
    });
    if (outcome !== "render") {
      throw new GithubRestError(
        outcome,
        `GitHub REST ${status} for ${url.pathname}`,
        { status },
      );
    }
    emitRestGetLog(input.logger, url, startedMs, {
      outcome: "ok",
      status,
    });
    return body;
  } catch (error) {
    const failure = restFailure(error);
    emitRestGetLog(input.logger, url, startedMs, {
      outcome: failure.outcome,
      status: failure.status,
    });
    throw failure;
  }
}

function restFailure(error: unknown): GithubRestError {
  return error instanceof GithubRestError
    ? error
    : new GithubRestError("fail_run", "GitHub REST request did not complete", {
        cause: error,
      });
}

function emitRestGetLog(
  logger: RunLogSink | undefined,
  url: URL,
  startedMs: number,
  fields: {
    outcome: "ok" | SkipFailOutcome;
    status?: number | undefined;
  },
): void {
  if (logger == null) {
    return;
  }
  const { host, path } = publicUrlParts(url.href);
  logger({
    v: 1,
    src: "profile-bits",
    kind: "call",
    pkg: "integrations",
    integration: "github",
    op: "rest.get",
    outcome: fields.outcome,
    duration_ms: Math.round(performance.now() - startedMs),
    host,
    path,
    ...(fields.status === undefined ? {} : { status: fields.status }),
  });
}

function userUrl(login: string): string {
  if (login.trim() === "" || login === "." || login === "..") {
    throw new GithubRestError("fail_widget", "GitHub login is required");
  }
  return `${GITHUB_API_ORIGIN}/users/${encodeURIComponent(login)}`;
}

function ownerReposUrl(login: string, privateCapable: boolean): string {
  if (privateCapable) {
    return `${GITHUB_API_ORIGIN}/user/repos`;
  }
  return `${GITHUB_API_ORIGIN}/users/${encodeURIComponent(login)}/repos`;
}

function repoUrl(owner: string, name: string): string {
  return `${GITHUB_API_ORIGIN}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
    name,
  )}`;
}

function splitRepoFullName(repo: string): { owner: string; name: string } {
  const trimmed = repo.trim();
  const parts = trimmed.split("/");
  if (parts.length !== 2) {
    throw new GithubRestError("fail_widget", "repo must be owner/name");
  }
  const [owner, name] = parts;
  if (
    owner == null ||
    name == null ||
    parts.some((part) => part.trim() === "" || part === "." || part === "..")
  ) {
    throw new GithubRestError("fail_widget", "repo must be owner/name");
  }
  return { owner, name };
}

function withSearchParams(
  url: string,
  params: Readonly<Record<string, string>>,
): URL {
  const target = new URL(url);
  for (const [key, value] of Object.entries(params)) {
    target.searchParams.set(key, value);
  }
  return target;
}

function assertNotLanguagesUrl(url: string): void {
  const segments = githubPathname(url)
    .split("/")
    .filter((segment) => segment !== "");
  if (
    segments.length >= 4 &&
    segments[0] === "repos" &&
    segments[segments.length - 1] === "languages"
  ) {
    throw new GithubRestError(
      "fail_run",
      "REST /languages is forbidden; use GraphQL nodes(ids:)",
    );
  }
}

function githubPathname(url: string): string {
  try {
    return new URL(url, GITHUB_API_ORIGIN).pathname;
  } catch {
    return url;
  }
}
