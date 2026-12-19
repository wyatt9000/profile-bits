/**
 * GraphQL languages via nodes(ids:) batches of 100.
 * Separate contributionsCollection iff canContributions.
 * Never REST /languages. Never unauthenticated.
 */

import { isMissingToken, type SkipFailOutcome } from "@profile-bits/core";
import type { GithubRequestCache } from "./cache.js";
import {
  type GithubContributionCalendar,
  type GithubLanguageAccumulator,
  type GithubLanguageBytes,
  languageBytesFromTotals,
  mergeGithubLanguageBytes,
  parseGithubContributionCalendar,
} from "./payload.js";
import { classifyGraphqlResponse, type RateLimitLogger } from "./rate-limit.js";
import {
  fetchGithubJson,
  type GithubRequestBudget,
  type GithubTransportBudget,
  githubHeaders,
  githubRequestBudget,
} from "./request.js";
import {
  GITHUB_API_ORIGIN,
  GITHUB_API_VERSION,
  GithubRestError,
  type GithubRestFetch,
} from "./rest.js";

export type { GithubContributionCalendar, GithubLanguageBytes };

export const GITHUB_GRAPHQL_URL = `${GITHUB_API_ORIGIN}/graphql`;
export const GITHUB_GRAPHQL_NODE_BATCH = 100;
const MAX_LANGUAGE_PAGES_PER_BATCH = 100;

function languagesNodesQuery(fields: string): string {
  return `query Languages($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Repository {
      id${fields}
      languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
        edges { size node { name color id } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
  rateLimit { cost remaining resetAt }
}`;
}

export const LANGUAGES_NODES_QUERY = languagesNodesQuery("");
export const PUBLIC_LANGUAGES_NODES_QUERY =
  languagesNodesQuery("\n      visibility");

export const CONTRIBUTIONS_QUERY = `query Contributions($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays { date contributionCount weekday }
        }
      }
    }
  }
  rateLimit { cost remaining resetAt }
}`;

export type GithubGraphqlFetch = GithubRestFetch;

export class GithubGraphqlError extends Error {
  override readonly name = "GithubGraphqlError";
  readonly outcome: SkipFailOutcome;
  readonly status: number | undefined;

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
    this.status = options?.status;
  }
}

export async function fetchRepositoryLanguages(input: {
  repositoryIds: readonly string[];
  token: string | undefined | null;
  cache: GithubRequestCache;
  publicOnly?: boolean;
  fetchImpl?: GithubGraphqlFetch;
  logger?: RateLimitLogger;
  budget?: GithubRequestBudget;
}): Promise<readonly GithubLanguageBytes[]> {
  assertToken(input.token);
  if (input.repositoryIds.length === 0) {
    return [];
  }
  const token = input.token.trim();
  const fetchImpl = input.fetchImpl ?? fetch;
  const query = input.publicOnly
    ? PUBLIC_LANGUAGES_NODES_QUERY
    : LANGUAGES_NODES_QUERY;
  const totals = new Map<string, GithubLanguageAccumulator>();
  const repositoryIds = [...new Set(input.repositoryIds)];
  const request = {
    cache: input.cache,
    token,
    fetchImpl,
    logger: input.logger,
    budget: input.budget ?? githubRequestBudget(),
  };

  for (let i = 0; i < repositoryIds.length; i += GITHUB_GRAPHQL_NODE_BATCH) {
    const ids = repositoryIds.slice(i, i + GITHUB_GRAPHQL_NODE_BATCH);
    const body = await graphqlPost({
      ...request,
      query,
      variables: { ids },
      operation: "languages",
    });
    const repositories = await completeLanguageBatch(
      request,
      body,
      ids,
      input.publicOnly === true,
    );
    mergeGithubLanguageBytes(totals, { data: { nodes: repositories } });
  }

  return languageBytesFromTotals(totals);
}

type LanguagePages = {
  id: string;
  next: string | undefined;
  pages: Record<string, unknown>[];
  cursors: Set<string>;
};

async function completeLanguageBatch(
  request: Omit<
    Parameters<typeof graphqlPost>[0],
    "query" | "variables" | "operation"
  >,
  first: unknown,
  ids: readonly string[],
  publicOnly: boolean,
): Promise<readonly Record<string, unknown>[]> {
  const initialNodes = asRecord(asRecord(first)?.data)?.nodes;
  if (!Array.isArray(initialNodes)) {
    throw invalidLanguagePage();
  }
  const requested = new Set(ids);
  const repositories = new Map<string, LanguagePages>();
  for (const value of initialNodes) {
    const node = asRecord(value);
    const id = node?.id;
    if (
      node == null ||
      typeof id !== "string" ||
      !requested.has(id) ||
      repositories.has(id) ||
      (publicOnly && node.visibility !== "PUBLIC")
    ) {
      continue;
    }
    const repository: LanguagePages = {
      id,
      pages: [],
      cursors: new Set(),
      next: undefined,
    };
    appendLanguagePage(repository, node);
    repositories.set(id, repository);
  }

  let pending = [...repositories.values()].filter(
    (repo) => repo.next !== undefined,
  );
  for (let page = 1; pending.length > 0; page += 1) {
    if (page >= MAX_LANGUAGE_PAGES_PER_BATCH) {
      throw invalidLanguagePage();
    }
    const next = await graphqlPost({
      ...request,
      ...languageContinuation(pending, publicOnly),
      operation: "languages",
    });
    const data = asRecord(asRecord(next)?.data);
    pending.forEach((repository, index) => {
      const node = asRecord(data?.[`page${index}`]);
      if (node?.id !== repository.id || asRecord(node.languages) == null) {
        throw invalidLanguagePage();
      }
      if (publicOnly && node.visibility !== "PUBLIC") {
        repositories.delete(repository.id);
        repository.next = undefined;
        return;
      }
      appendLanguagePage(repository, node);
    });
    pending = pending.filter((repo) => repo.next !== undefined);
  }
  return [...repositories.values()].flatMap((repo) => repo.pages);
}

function appendLanguagePage(
  repository: LanguagePages,
  node: Record<string, unknown>,
): void {
  const pageInfo = asRecord(asRecord(node.languages)?.pageInfo);
  let cursor: string | undefined;
  if (pageInfo?.hasNextPage === true) {
    const next = pageInfo.endCursor;
    if (
      typeof next !== "string" ||
      next === "" ||
      repository.cursors.has(next)
    ) {
      throw invalidLanguagePage();
    }
    repository.cursors.add(next);
    cursor = next;
  }
  repository.pages.push(node);
  repository.next = cursor;
}

function languageContinuation(
  repositories: readonly LanguagePages[],
  publicOnly: boolean,
): { query: string; variables: Record<string, string | undefined> } {
  const variables: Record<string, string | undefined> = {};
  const argumentsCode: string[] = [];
  const aliases = repositories.map(({ id, next }, index) => {
    variables[`id${index}`] = id;
    variables[`after${index}`] = next;
    argumentsCode.push(`$id${index}: ID!, $after${index}: String!`);
    return `page${index}: node(id: $id${index}) {
    ... on Repository {
      id${publicOnly ? " visibility" : ""}
      languages(first: 10, after: $after${index}, orderBy: { field: SIZE, direction: DESC }) {
        edges { size node { name color id } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }`;
  });
  return {
    query: `query LanguagePages(${argumentsCode.join(", ")}) {
  ${aliases.join("\n  ")}
  rateLimit { cost remaining resetAt }
}`,
    variables,
  };
}

function invalidLanguagePage(): GithubGraphqlError {
  return new GithubGraphqlError(
    "fail_run",
    "GitHub language pagination response was invalid",
    { status: 200 },
  );
}

export async function fetchContributionCalendar(input: {
  login: string;
  token: string | undefined | null;
  cache: GithubRequestCache;
  canContributions: boolean;
  fetchImpl?: GithubGraphqlFetch;
  logger?: RateLimitLogger;
  budget?: GithubRequestBudget;
}): Promise<GithubContributionCalendar | undefined> {
  if (!input.canContributions) {
    return undefined;
  }
  assertToken(input.token);
  const body = await graphqlPost({
    cache: input.cache,
    token: input.token.trim(),
    fetchImpl: input.fetchImpl ?? fetch,
    query: CONTRIBUTIONS_QUERY,
    variables: { login: input.login },
    operation: "contributions",
    logger: input.logger,
    budget: input.budget ?? githubRequestBudget(),
  });
  return parseGithubContributionCalendar(body);
}

export async function fetchContributionTotal(input: {
  login: string;
  token: string | undefined | null;
  cache: GithubRequestCache;
  canContributions: boolean;
  fetchImpl?: GithubGraphqlFetch;
  logger?: RateLimitLogger;
  budget?: GithubRequestBudget;
}): Promise<number | undefined> {
  const calendar = await fetchContributionCalendar(input);
  return calendar?.totalContributions;
}

function assertToken(
  token: string | undefined | null,
): asserts token is string {
  if (isMissingToken(token)) {
    throw new GithubGraphqlError(
      "fail_job",
      "github_token is missing; refusing unauthenticated GitHub GraphQL",
    );
  }
}

export async function graphqlPost(input: {
  cache: GithubRequestCache;
  token: string;
  fetchImpl: GithubGraphqlFetch;
  query: string;
  variables: unknown;
  operation: string;
  logger?: RateLimitLogger | undefined;
  budget: GithubRequestBudget;
}): Promise<unknown> {
  assertToken(input.token);
  const cache = input.cache.forCredential(input.token);
  try {
    return await cache.graphql(
      { query: input.query, variables: input.variables },
      input.budget,
      (budget) => graphqlUncached({ ...input, cache, budget }),
    );
  } catch (error) {
    if (
      error instanceof GithubGraphqlError ||
      error instanceof GithubRestError
    ) {
      throw error;
    }
    throw new GithubGraphqlError(
      "fail_run",
      "GitHub GraphQL request failed before a response",
      { cause: error },
    );
  }
}

async function graphqlUncached(
  input: Omit<Parameters<typeof graphqlPost>[0], "budget"> & {
    budget: GithubTransportBudget;
  },
): Promise<unknown> {
  const result = await fetchGithubJson({
    cache: input.cache,
    url: new URL(GITHUB_GRAPHQL_URL),
    fetchImpl: input.fetchImpl,
    budget: input.budget,
    init: {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${input.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
        "User-Agent": "profile-bits",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: input.query,
        variables: input.variables,
      }),
    },
    classify: (response, body) =>
      classifyGraphqlResponse({
        status: response.status,
        headers: githubHeaders(response.headers),
        body,
        graphqlErrors: readGraphqlErrors(body),
        remaining:
          response.headers.get("x-ratelimit-remaining") === "0"
            ? 0
            : readRemaining(body),
        operation: input.operation,
        logger: input.logger,
      }),
  });
  if (result.outcome !== "render") {
    throw new GithubGraphqlError(
      result.outcome,
      `GitHub GraphQL ${result.status} (${input.operation})`,
      { status: result.status },
    );
  }
  return result.body;
}

function readGraphqlErrors(body: unknown): readonly unknown[] | null {
  const errors = asRecord(body)?.errors;
  return Array.isArray(errors) ? errors : null;
}

function readRemaining(body: unknown): number | null {
  const rate =
    asRecord(body)?.rateLimit ?? asRecord(asRecord(body)?.data)?.rateLimit;
  const remaining = asRecord(rate)?.remaining;
  return typeof remaining === "number" ? remaining : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value != null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}
