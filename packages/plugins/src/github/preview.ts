import type { TopReposOptions } from "@profile-bits/core";
import type { Node, WidgetTheme } from "@profile-bits/renderer";
import { fromJsx } from "@profile-bits/renderer";
import { createElement } from "react";
import { contributionsViewModel } from "./widgets/contributions/view-model.js";
import { ContributionsWidget } from "./widgets/contributions/widget.js";
import { demoTextFromPayload } from "./widgets/demo/render.js";
import { DemoWidget } from "./widgets/demo/widget.js";
import { languagesViewModel } from "./widgets/languages/view-model.js";
import { LanguagesWidget } from "./widgets/languages/widget.js";
import { repoViewModel } from "./widgets/repo/view-model.js";
import { RepoWidget } from "./widgets/repo/widget.js";
import { statsViewModel } from "./widgets/stats/view-model.js";
import { StatsWidget } from "./widgets/stats/widget.js";
import { topReposViewModel } from "./widgets/top-repos/view-model.js";
import { TopReposWidget } from "./widgets/top-repos/widget.js";

export type GithubPreviewTarget = {
  widget?:
    | "demo"
    | "stats"
    | "languages"
    | "repo"
    | "top-repos"
    | "contributions";
  theme?: WidgetTheme;
  payload?: unknown;
  asOf?: string | undefined;
  options?: {
    demo?: { text?: string; subtitle?: string };
    stats?: {
      include?: readonly (
        | "followers"
        | "following"
        | "repos"
        | "stars"
        | "forks"
        | "gists"
        | "contributions"
      )[];
      avatar?: boolean;
    };
    languages?: {
      limit?: number;
      min_pct?: number;
      exclude?: readonly string[];
    };
    repo?: {
      include?: readonly (
        | "stars"
        | "forks"
        | "watchers"
        | "issues"
        | "license"
        | "language"
      )[];
      avatar?: boolean;
      repo?: string;
    };
    "top-repos"?: Partial<Pick<TopReposOptions, "limit" | "source">>;
  };
  canContributions?: boolean;
};

export function githubPreviewElement(input: GithubPreviewTarget) {
  const theme = input.theme ?? "dark";
  if (input.widget === "stats") {
    const { include, ...options } = input.options?.stats ?? {};
    const model = statsViewModel(
      input.payload,
      {
        ...options,
        ...(include === undefined ? {} : { include: [...include] }),
      },
      input.canContributions === true,
    );
    return createElement(StatsWidget, { ...model, theme });
  }
  if (input.widget === "languages") {
    const { exclude, ...options } = input.options?.languages ?? {};
    const model = languagesViewModel(input.payload, {
      ...options,
      ...(exclude === undefined ? {} : { exclude: [...exclude] }),
    });
    return createElement(LanguagesWidget, { ...model, theme });
  }
  if (input.widget === "repo") {
    const { include, ...options } = input.options?.repo ?? {};
    const model = repoViewModel(input.payload, {
      ...options,
      ...(include === undefined ? {} : { include: [...include] }),
    });
    return createElement(RepoWidget, { ...model, theme });
  }
  if (input.widget === "top-repos") {
    const model = topReposViewModel(
      input.payload,
      input.options?.["top-repos"] ?? {},
    );
    return createElement(TopReposWidget, { ...model, theme });
  }
  if (input.widget === "contributions") {
    const model = contributionsViewModel(
      input.payload,
      input.asOf,
      input.canContributions,
    );
    return createElement(ContributionsWidget, {
      login: model.login,
      chips: model.chips,
      weeks: model.weeks,
      empty: model.empty,
      theme,
    });
  }
  const demo = demoTextFromPayload(input.payload, input.options?.demo ?? {});
  return createElement(DemoWidget, { ...demo, theme });
}

export async function githubPreviewNode(
  input: GithubPreviewTarget,
): Promise<Node> {
  return fromJsx(githubPreviewElement(input));
}
