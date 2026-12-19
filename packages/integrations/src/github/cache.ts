/**
 * Run-scoped GitHub request cache. No HTTP.
 * REST key: (method, url, params). GraphQL key: (query, variables) —
 * never POST /graphql alone.
 */

import { credentialCache } from "../cache.js";
import { waitWithSignal } from "../transport.js";
import type { GithubRequestBudget, GithubTransportBudget } from "./request.js";

export type RestCacheParts = {
  method: string;
  url: string;
  params: Readonly<Record<string, string>>;
};

export type GraphqlCacheParts = {
  query: string;
  variables?: unknown;
};

type PendingRequest = {
  state: "pending";
  controller: AbortController;
  waiters: Set<{ budget: GithubRequestBudget }>;
  result: Promise<unknown>;
};

type CacheEntry = PendingRequest | { state: "resolved"; value: unknown };
type RequestLoader<T> = (budget: GithubTransportBudget) => Promise<T> | T;

export function restCacheKey(parts: RestCacheParts): string {
  return JSON.stringify({
    method: parts.method,
    url: parts.url,
    params: canonicalize(parts.params),
  });
}

export function graphqlCacheKey(parts: GraphqlCacheParts): string {
  return JSON.stringify({
    query: parts.query,
    variables: canonicalize(parts.variables ?? {}),
  });
}

export class GithubRequestCache {
  private readonly credentialCaches = new Map<string, GithubRequestCache>();
  private readonly restEntries = new Map<string, CacheEntry>();
  private readonly graphqlEntries = new Map<string, CacheEntry>();
  private requestTail: Promise<unknown> = Promise.resolve();

  forCredential(credential: string): GithubRequestCache {
    return credentialCache(
      this.credentialCaches,
      credential,
      () => new GithubRequestCache(),
    );
  }

  serialize<T>(load: () => Promise<T>): Promise<T> {
    const pending = this.requestTail.then(load);
    this.requestTail = pending.catch(() => undefined);
    return pending;
  }

  rest<T>(
    parts: RestCacheParts,
    budget: GithubRequestBudget,
    load: RequestLoader<T>,
  ): Promise<T> {
    return coalesce(this.restEntries, restCacheKey(parts), budget, load);
  }

  graphql<T>(
    parts: GraphqlCacheParts,
    budget: GithubRequestBudget,
    load: RequestLoader<T>,
  ): Promise<T> {
    return coalesce(this.graphqlEntries, graphqlCacheKey(parts), budget, load);
  }
}

/** One client, credential and run deadline. Callers can still cancel independently. */
export function createGithubSnapshotCache<T>() {
  const entries = new Map<string, CacheEntry>();
  return (
    key: string,
    budget: GithubRequestBudget,
    load: (work: GithubRequestBudget) => Promise<T>,
  ) =>
    coalesce(entries, key, budget, ({ signal }) => {
      signal.throwIfAborted();
      return load({ ...budget, signal });
    });
}

async function coalesce<T>(
  store: Map<string, CacheEntry>,
  key: string,
  budget: GithubRequestBudget,
  load: RequestLoader<T>,
): Promise<T> {
  const { signal } = budget;
  signal.throwIfAborted();
  const hit = store.get(key);
  if (hit?.state === "resolved") {
    return hit.value as T;
  }

  const pending = hit ?? startRequest(store, key, budget, load);
  // Separate calls can share the same run budget and must still count as
  // separate waiters.
  const waiter = { budget };
  pending.waiters.add(waiter);
  const abort = () => {
    pending.waiters.delete(waiter);
    if (pending.waiters.size === 0 && store.get(key) === pending) {
      store.delete(key);
      pending.controller.abort(signal.reason);
    }
  };
  signal.addEventListener("abort", abort, { once: true });
  try {
    return (await waitWithSignal(() => pending.result, signal)) as T;
  } finally {
    signal.removeEventListener("abort", abort);
    pending.waiters.delete(waiter);
  }
}

function startRequest<T>(
  store: Map<string, CacheEntry>,
  key: string,
  budget: GithubRequestBudget,
  load: RequestLoader<T>,
): PendingRequest {
  const controller = new AbortController();
  const waiters: PendingRequest["waiters"] = new Set();
  const transportBudget: GithubTransportBudget = {
    signal: controller.signal,
    now: budget.now,
    wait: budget.wait,
    hasTimeForRetry(delay) {
      for (const { budget } of waiters) {
        if (!budget.signal.aborted && delay < budget.deadline - budget.now()) {
          return true;
        }
      }
      return false;
    },
  };
  const pending: PendingRequest = {
    state: "pending",
    controller,
    waiters,
    result: Promise.resolve().then(() => load(transportBudget)),
  };
  store.set(key, pending);

  // Always observe settlement, including when every caller has canceled. An
  // abandoned request must not evict or overwrite a newer entry for its key.
  void pending.result.then(
    (value) => {
      if (store.get(key) === pending)
        store.set(key, { state: "resolved", value });
    },
    () => {
      if (store.get(key) === pending) store.delete(key);
    },
  );
  return pending;
}

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    sorted[key] = canonicalize(record[key]);
  }
  return sorted;
}
