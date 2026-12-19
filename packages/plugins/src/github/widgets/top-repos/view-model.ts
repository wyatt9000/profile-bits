import {
  TOP_REPOS_LIMIT_DEFAULT,
  type TopReposOptions,
} from "@profile-bits/core";
import {
  asDumpRecord,
  dumpRepositories,
  numberOrUndef,
  stringField,
} from "../select-dump.js";
import type { TopReposItem } from "./widget.js";

export type TopReposViewModel = {
  items: TopReposItem[];
  empty: boolean;
  source: TopReposOptions["source"];
};

type RankedRepo = {
  title: string;
  stars: number;
  forks: number | undefined;
};

export function topReposViewModel(
  payload: unknown,
  options: Partial<TopReposOptions> = {},
): TopReposViewModel {
  const limit = options.limit ?? TOP_REPOS_LIMIT_DEFAULT;
  if (options.source === "pinned") {
    const items = pinnedRepos(payload, limit);
    return { items, empty: items.length === 0, source: "pinned" };
  }
  const ranked = dumpRepositories(payload)
    .map(toRanked)
    .filter((row): row is RankedRepo => row != null)
    .toSorted(compareRepos)
    .slice(0, limit);

  return {
    items: ranked.map((row) => ({
      title: row.title,
      meta: `${formatCount(row.stars)} stars`,
    })),
    empty: ranked.length === 0,
    source: "stars",
  };
}

function pinnedRepos(payload: unknown, limit: number): TopReposItem[] {
  const nodes = asDumpRecord(payload)?.pinnedItems;
  if (!Array.isArray(nodes)) {
    return [];
  }
  const items: TopReposItem[] = [];
  for (const node of nodes) {
    const repo = asDumpRecord(node);
    if (
      repo?.kind !== "repository" ||
      repo.visibility !== "PUBLIC" ||
      repo.isPrivate !== false
    ) {
      continue;
    }
    const title =
      stringField(repo.name).trim() || stringField(repo.nameWithOwner).trim();
    if (title === "") {
      continue;
    }
    const language = stringField(
      asDumpRecord(repo.primaryLanguage)?.name,
    ).trim();
    const stars = numberOrUndef(repo.stargazerCount);
    const forks = numberOrUndef(repo.forkCount);
    const meta = [language];
    if (stars !== undefined) {
      meta.push(`${formatCount(stars)} stars`);
    }
    if (forks !== undefined) {
      meta.push(`${formatCount(forks)} forks`);
    }
    items.push({ title, meta: meta.filter(Boolean).join(" · ") });
  }
  return items.slice(0, limit);
}

function toRanked(repo: Record<string, unknown>): RankedRepo | null {
  const name = stringField(repo.name);
  const fullName = stringField(repo.fullName) || stringField(repo.full_name);
  const title = name || fullName;
  const stars = firstNumber(repo, [
    "stargazersCount",
    "stargazers_count",
    "stars",
  ]);
  if (title === "" || stars === undefined) {
    return null;
  }
  return {
    title,
    stars,
    forks: firstNumber(repo, ["forksCount", "forks_count", "forks"]),
  };
}

function compareRepos(a: RankedRepo, b: RankedRepo): number {
  if (b.stars !== a.stars) {
    return b.stars - a.stars;
  }
  if (b.forks !== a.forks) {
    if (a.forks === undefined) return 1;
    if (b.forks === undefined) return -1;
    return b.forks - a.forks;
  }
  return a.title.localeCompare(b.title);
}

function firstNumber(
  record: Record<string, unknown>,
  keys: readonly string[],
): number | undefined {
  for (const key of keys) {
    const value = numberOrUndef(record[key]);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
}

function formatCount(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  }
  return String(value);
}
