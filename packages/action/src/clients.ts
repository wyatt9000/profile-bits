import { isMissingToken, type RunLogSink } from "@profile-bits/core";
import {
  createGithubClient,
  createWakatimeClient,
  type GithubClient,
  type WakatimeClient,
} from "@profile-bits/integrations";
import { createLeetcodeClient } from "../../integrations/src/leetcode/client.ts";
import {
  createSpotifyClient,
  type SpotifyClient,
} from "../../integrations/src/spotify/client.ts";
import { createSteamClient } from "../../integrations/src/steam/client.ts";
import type { LoadedActionConfig } from "./load-config.ts";
import {
  type ProviderCredentials,
  resolveProviderCredentials,
} from "./provider-credentials.ts";
import { renderPlan } from "./render-plan.ts";

export type ActionClientFactories = {
  createGithubClient?: typeof createGithubClient;
  createWakatimeClient?: typeof createWakatimeClient;
  createSpotifyClient?: typeof createSpotifyClient;
  createLeetcodeClient?: typeof createLeetcodeClient;
  createSteamClient?: typeof createSteamClient;
};

export type CreateActionClientsOptions = ActionClientFactories & {
  plan?: ReturnType<typeof renderPlan>;
  logger?: RunLogSink;
  providerCredentials?: ProviderCredentials;
  signal?: AbortSignal | undefined;
};

export type ActionClients = {
  github?: GithubClient;
  wakatime?: WakatimeClient;
  spotify?: SpotifyClient;
  leetcode?: ReturnType<typeof createLeetcodeClient>;
  steam?: ReturnType<typeof createSteamClient>;
};

/**
 * At most one GitHub client and one WakaTime client per Action run.
 * Pack off or a missing WakaTime token leaves `wakatime` undefined — the
 * WakaTime constructor fail_jobs on a missing token, so this factory never
 * constructs in that case (engine owns `fail_job`). Production omits `fetch`
 * so WakaTime uses pinned HTTPS GET.
 */
export function createActionClients(
  loaded: LoadedActionConfig,
  factories: CreateActionClientsOptions = {},
): ActionClients {
  const createGithub = factories.createGithubClient ?? createGithubClient;
  const createWakatime = factories.createWakatimeClient ?? createWakatimeClient;
  const createSpotify = factories.createSpotifyClient ?? createSpotifyClient;
  const createLeetcode = factories.createLeetcodeClient ?? createLeetcodeClient;
  const createSteam = factories.createSteamClient ?? createSteamClient;
  const logger = factories.logger;
  const plan = factories.plan ?? renderPlan(loaded.config, loaded.inputs);
  const credentials =
    factories.providerCredentials ??
    resolveProviderCredentials(loaded.inputs, plan.credentials);

  return {
    github: plan.github
      ? createGithubClientIfEnabled(
          loaded,
          createGithub,
          logger,
          factories.signal,
        )
      : undefined,
    wakatime: createWakatimeClientIfPackOn(
      loaded,
      plan.wakatimeDomain,
      createWakatime,
      logger,
    ),
    spotify:
      credentials.spotify === undefined
        ? undefined
        : createSpotify({
            ...credentials.spotify,
            ...(logger === undefined ? {} : { logger }),
          }),
    leetcode: plan.leetcode
      ? createLeetcode(
          factories.signal === undefined ? {} : { signal: factories.signal },
        )
      : undefined,
    steam:
      credentials.steam === undefined
        ? undefined
        : createSteam({
            token: credentials.steam,
            ...(factories.signal === undefined
              ? {}
              : { signal: factories.signal }),
          }),
  };
}

function adaptRunLogSinkToGithubRateLimitLogger(logger: RunLogSink) {
  return {
    info(
      message: string,
      fields?: Readonly<{ cost: number; operation?: string }>,
    ): void {
      logger({
        v: 1,
        src: "profile-bits",
        kind: "call",
        pkg: "integrations",
        integration: "github",
        op: fields?.operation ?? message,
        outcome: "ok",
        ...(fields?.cost !== undefined ? { cost: fields.cost } : {}),
        message,
      });
    },
  };
}

function createGithubClientIfEnabled(
  loaded: LoadedActionConfig,
  createGithub: typeof createGithubClient,
  logger?: RunLogSink,
  signal?: AbortSignal,
): GithubClient | undefined {
  return createGithub({
    token: loaded.inputs.github_token,
    configuredUser: loaded.inputs.user ?? "",
    ...(signal === undefined ? {} : { signal }),
    ...(logger === undefined
      ? {}
      : {
          logger: adaptRunLogSinkToGithubRateLimitLogger(logger),
          runLog: logger,
        }),
  });
}

function createWakatimeClientIfPackOn(
  loaded: LoadedActionConfig,
  apiDomain: string | undefined,
  createWakatime: typeof createWakatimeClient,
  logger?: RunLogSink,
): WakatimeClient | undefined {
  if (apiDomain === undefined) {
    return undefined;
  }
  const token = loaded.inputs.wakatime_token;
  if (typeof token !== "string" || isMissingToken(token)) {
    return undefined;
  }
  return createWakatime({
    token: token.trim(),
    apiDomain,
    ...(logger === undefined ? {} : { logger }),
  });
}
