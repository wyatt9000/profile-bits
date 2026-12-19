import type { StatsIncludeToken, StatsOptions } from "@profile-bits/core";
import {
  asDumpRecord,
  dumpContributions,
  dumpRepositories,
  dumpUser,
  numberOrUndef,
  stringField,
} from "../select-dump.js";
import type { StatsChip } from "./widget.js";

const LABELS: Record<StatsIncludeToken, string> = {
  followers: "Followers",
  following: "Following",
  repos: "Repos",
  stars: "Stars",
  forks: "Forks",
  gists: "Gists",
  contributions: "Contributions",
};

export function statsViewModel(
  payload: unknown,
  options: Partial<StatsOptions> = {},
  canContributions = false,
): {
  login: string;
  avatarUrl?: string;
  chips: StatsChip[];
} {
  const include = options.include ?? ["followers", "repos", "stars"];
  const record = asDumpRecord(payload);
  const user = dumpUser(payload);
  const stats = asDumpRecord(record?.stats);
  const login =
    stringField(user?.login).trim() ||
    stringField(record?.login).trim() ||
    "GitHub";
  const avatarUrl =
    options.avatar === false
      ? undefined
      : stringField(user?.avatarUrl) || stringField(user?.avatar_url);
  const values = valuesFromPayload(payload, stats, user, canContributions);
  const chips: StatsChip[] = [];
  for (const token of include) {
    const value = values[token];
    if (value === undefined) {
      continue;
    }
    chips.push({ label: LABELS[token], value: formatCount(value) });
  }
  return avatarUrl !== undefined && avatarUrl !== ""
    ? { login, avatarUrl, chips }
    : { login, chips };
}

function valuesFromPayload(
  payload: unknown,
  stats: Record<string, unknown> | null,
  user: Record<string, unknown> | null,
  canContributions: boolean,
): Partial<Record<StatsIncludeToken, number>> {
  const repos = dumpRepositories(payload);
  const values: Partial<Record<StatsIncludeToken, number>> = {};
  assignToken(
    values,
    "followers",
    numberOrUndef(stats?.followers) ?? numberOrUndef(user?.followers),
  );
  assignToken(
    values,
    "following",
    numberOrUndef(stats?.following) ?? numberOrUndef(user?.following),
  );
  assignToken(
    values,
    "repos",
    numberOrUndef(stats?.repos) ??
      numberOrUndef(user?.publicRepos) ??
      (repos.length > 0 ? repos.length : undefined),
  );
  assignToken(
    values,
    "stars",
    numberOrUndef(stats?.stars) ?? sumIfComplete(repos, "stargazersCount"),
  );
  assignToken(
    values,
    "forks",
    numberOrUndef(stats?.forks) ?? sumIfComplete(repos, "forksCount"),
  );
  assignToken(
    values,
    "gists",
    numberOrUndef(stats?.gists) ?? numberOrUndef(user?.publicGists),
  );
  if (canContributions === true) {
    assignToken(
      values,
      "contributions",
      dumpContributions(payload) ?? numberOrUndef(stats?.contributions),
    );
  }
  return values;
}

function assignToken(
  values: Partial<Record<StatsIncludeToken, number>>,
  token: StatsIncludeToken,
  value: number | undefined,
): void {
  if (value !== undefined) {
    values[token] = value;
  }
}

function formatCount(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(value >= 10_000 ? 0 : 1)}k`;
  }
  return String(value);
}

function sumIfComplete(
  repositories: readonly Record<string, unknown>[],
  field: "stargazersCount" | "forksCount",
): number | undefined {
  if (repositories.length === 0) return undefined;
  let total = 0;
  for (const repo of repositories) {
    const value = numberOrUndef(repo[field]);
    if (value === undefined) return undefined;
    total += value;
  }
  return total;
}
