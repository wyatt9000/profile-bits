import type { DashboardPlan } from "@profile-bits/core";
import {
  type ActionInputs,
  CODING_API_DOMAIN_DEFAULT,
  type Config,
  planDashboard,
} from "@profile-bits/core";
import type { DashboardDelivery } from "./output.ts";
import { underWidgetOutputDir, validateWidgetPaths } from "./write-files.ts";

export function dashboardDelivery(
  plan: DashboardPlan,
  outputDir: string,
  signal?: AbortSignal,
): DashboardDelivery {
  const paths = [
    ...plan.cards.flatMap(({ files }) => files),
    ...plan.files,
  ].map(({ filename }) => underWidgetOutputDir(outputDir, filename));
  validateWidgetPaths(paths);
  return { outputDir, paths, signal };
}

/** Only collect client requirements here. Every card retains its own options. */
export function renderPlan(config: Config, inputs: ActionInputs) {
  const dashboard = config.dashboard ? planDashboard(config) : undefined;
  const packs = dashboard?.cards.map((entry) => entry.config.plugins) ?? [
    config.plugins,
  ];
  const domains = new Set<string>();
  const authenticatedOrigins = new Set<string>();
  const credentials: Pick<Config["plugins"], "spotify" | "steam"> = {};
  let github = false;
  let leetcode = false;
  for (const plugins of packs) {
    const widgets = plugins.github?.widgets;
    if (widgets && Object.keys(widgets).some((key) => key !== "demo")) {
      github = true;
    }
    if (plugins.leetcode) leetcode = true;
    if (plugins.wakatime) {
      domains.add(
        plugins.wakatime.widgets?.coding?.api_domain ??
          CODING_API_DOMAIN_DEFAULT,
      );
    }
    if (plugins.spotify) credentials.spotify = plugins.spotify;
    if (plugins.steam) credentials.steam = plugins.steam;
    const json = plugins.http?.widgets?.json;
    if (dashboard && json && inputs.http_token_env) {
      authenticatedOrigins.add(new URL(json.url).origin);
    }
  }
  if (domains.size > 1) {
    throw new Error("A WakaTime token can only be used with one API domain");
  }
  if (authenticatedOrigins.size > 1) {
    throw new Error("An HTTP token can only be used with one dashboard origin");
  }
  return {
    dashboard,
    credentials,
    github,
    leetcode,
    wakatimeDomain: domains.values().next().value,
  };
}
