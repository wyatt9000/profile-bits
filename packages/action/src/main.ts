import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createDefaultRunLogSink,
  redactSecrets,
  THIN_ACTION_INPUT_NAMES,
  TokenEnvSchema,
} from "@profile-bits/core";
import {
  createHttpClient,
  createRssClient,
  GithubClientError,
  type HttpFetch,
  type HttpLookup,
} from "@profile-bits/integrations";
import { type ActionClientFactories, createActionClients } from "./clients.js";
import { EngineError, runEngine } from "./engine.js";
import { createGistOutputPorts } from "./gist.js";
import { createGitOutputPorts } from "./git.js";
import {
  type ConfigFs,
  type LoadedActionConfig,
  loadConfig,
} from "./load-config.js";
import type { ActionRunOutputs, OutputPorts } from "./output.js";
import { resolveProviderCredentials } from "./provider-credentials.js";
import {
  type PublishingCredentials,
  selectPublishingCredentials,
} from "./publish-probe.js";
import { createRenderWidgetFromClients } from "./render.js";
import { createFeedRenderWidget } from "./render-feed.js";
import { createHttpRenderWidget } from "./render-http.js";
import { dashboardDelivery, renderPlan } from "./render-plan.js";
import { composeRenderWidgets } from "./render-widgets.js";
import { workflowCommands } from "./workflow-log.js";
import {
  createWriteWidgetFiles,
  recoverInterruptedDashboard,
} from "./write-files.js";

/** Action job outputs. Engine returns these; main writes `GITHUB_OUTPUT`. */
export type EngineResult = ActionRunOutputs;

export type ActionRunResult = EngineResult;

export type RunMainOptions = {
  /** Thin Action inputs. When set, `INPUT_*` env is not read. */
  inputs?: Record<string, unknown>;
  /** Environment for Action inputs, credentials, workflow logs and outputs. */
  env?: NodeJS.ProcessEnv;
  /** Workspace for relative config and output paths. Defaults to GITHUB_WORKSPACE or cwd. */
  cwd?: string;
  /** Injectable filesystem forwarded to `loadConfig`. */
  fs?: ConfigFs;
  /** Test-only GET. Production omits `fetch` so pinned HTTPS GET runs. */
  httpFetch?: HttpFetch;
  /** Test-only DNS lookup. Production uses the client default. */
  httpLookup?: HttpLookup;
  /** Test-only client constructors. Production uses package defaults. */
  clientFactories?: ActionClientFactories;
  signal?: AbortSignal | undefined;
};

/**
 * GitHub Action entry: map `INPUT_*` (or an explicit inputs object) through
 * `loadConfig`, call `runEngine`, and set `files` / `did_commit` / `skipped`.
 * `output_action: none` and `dry_run` never report a commit.
 */
export async function runMain(
  options: RunMainOptions = {},
): Promise<ActionRunResult> {
  const { signal } = options;
  signal?.throwIfAborted();
  const env = options.env ?? process.env;
  const workspace = env.GITHUB_WORKSPACE;
  const cwd = resolve(
    options.cwd ?? (workspace?.trim() ? workspace : process.cwd()),
  );
  const raw = options.inputs ?? readInputsFromEnv(env);
  const loaded = loadConfig(raw, { cwd, fs: options.fs });
  const plan = renderPlan(loaded.config, loaded.inputs);
  if (plan.dashboard) {
    // Restore an interrupted replacement even when this render later fails.
    await recoverInterruptedDashboard(
      cwd,
      dashboardDelivery(plan.dashboard, loaded.config.output_dir, signal),
    );
  }
  const token = httpTokenFromEnv(env, loaded.inputs.http_token_env);
  const providerCredentials = resolveProviderCredentials(
    loaded.inputs,
    plan.credentials,
    env,
  );
  const annotations = env.GITHUB_ACTIONS === "true";
  const logger = createDefaultRunLogSink({
    workflowCommands: annotations,
    secrets: [
      loaded.inputs.github_token,
      loaded.inputs.committer_token,
      loaded.inputs.wakatime_token,
      env.GITHUB_TOKEN,
      token,
      providerCredentials.spotify?.token,
      providerCredentials.spotify?.clientSecret,
      providerCredentials.steam,
    ],
  });
  const client = createHttpClient({
    ...(token !== undefined ? { token } : {}),
    ...(options.httpFetch !== undefined ? { fetch: options.httpFetch } : {}),
    ...(options.httpLookup !== undefined ? { lookup: options.httpLookup } : {}),
    logger,
    signal,
  });
  const rssClient = createRssClient({ logger, signal });
  const clients = createActionClients(loaded, {
    ...(options.clientFactories ?? {}),
    plan,
    logger,
    providerCredentials,
    signal,
  });
  const github = clients.github;
  const publishing = selectPublishingCredentials(
    loaded.inputs.github_token,
    loaded.inputs.committer_token,
    env.GITHUB_TOKEN,
  );
  const publicCapabilities = {
    canPrivate: false,
    canContributions: false,
    canGist: publishing.canGist,
  };
  const output = outputPortsFor(loaded, { cwd, env }, publishing);
  const engine = await workflowCommands.run(annotations, runEngine, loaded, {
    renderWidget: composeRenderWidgets({
      json: createHttpRenderWidget({ client }),
      feed: createFeedRenderWidget({ client: rssClient }),
      github: createRenderWidgetFromClients(
        clients,
        options.clientFactories === undefined &&
          options.httpFetch === undefined &&
          options.httpLookup === undefined,
      ),
    }),
    probeCapabilities: async ({ inputs }) => {
      if (github === undefined) {
        return publicCapabilities;
      }
      try {
        const dataCapabilities = await github.probeCapabilities(inputs.user);
        return { ...dataCapabilities, canGist: publishing.canGist };
      } catch (error) {
        // The per-widget loader reads the same failed probe and classifies it.
        if (!plan.dashboard && error instanceof GithubClientError) {
          return publicCapabilities;
        }
        throw error;
      }
    },
    tokenClass: publishing.tokenClass,
    providerCredentials,
    signal,
    writeFiles: createWriteWidgetFiles({ cwd }),
    ...(output === undefined ? {} : { output }),
  });
  const result = applyPublishGuards(loaded, engine);

  writeActionOutputs(env.GITHUB_OUTPUT, result);
  return result;
}

export const main = runMain;

function outputPortsFor(
  loaded: LoadedActionConfig,
  host: { cwd: string; env: NodeJS.ProcessEnv },
  publishing: PublishingCredentials,
): OutputPorts | undefined {
  const action = loaded.inputs.output_action;
  if (action === "gist") {
    return createGistOutputPorts({
      env: { ...host.env, INPUT_COMMITTER_TOKEN: publishing.token },
    });
  }
  if (action === "commit" || action === "pull-request") {
    return createGitOutputPorts({
      ...host,
      token: publishing.token,
      ...(publishing.committerToken === undefined
        ? {}
        : { committerToken: publishing.committerToken }),
    });
  }
  return undefined;
}

function httpTokenFromEnv(
  env: NodeJS.ProcessEnv,
  envName: string | undefined,
): string | undefined {
  if (envName === undefined) {
    return undefined;
  }
  return Object.hasOwn(env, envName) ? (env[envName] ?? "") : "";
}

function readInputsFromEnv(env: NodeJS.ProcessEnv): Record<string, unknown> {
  const raw: Record<string, unknown> = {};
  for (const name of THIN_ACTION_INPUT_NAMES) {
    const key = envInputKey(name);
    if (Object.hasOwn(env, key)) {
      raw[name] = env[key];
    }
  }
  return raw;
}

function envInputKey(name: string): string {
  return `INPUT_${name.replaceAll(" ", "_").toUpperCase()}`;
}

function applyPublishGuards(
  loaded: LoadedActionConfig,
  result: EngineResult,
): ActionRunResult {
  const suppressCommit =
    loaded.inputs.dry_run === true || loaded.inputs.output_action === "none";
  return {
    files: result.files,
    did_commit: suppressCommit ? false : result.did_commit,
    skipped: result.skipped,
  };
}

function writeActionOutputs(
  outputFile: string | undefined,
  result: ActionRunResult,
): void {
  if (outputFile == null || outputFile.trim() === "") {
    return;
  }
  const outputs: Readonly<Record<string, string>> = {
    files: formatList(result.files),
    did_commit: result.did_commit ? "true" : "false",
    skipped: formatList(result.skipped),
  };
  for (const [name, value] of Object.entries(outputs)) {
    appendActionOutput(outputFile, name, value);
  }
}

function formatList(values: readonly string[]): string {
  return values.join(",");
}

function appendActionOutput(file: string, name: string, value: string): void {
  if (value.includes("\n") || value.includes("\r")) {
    const delim = `ghadelim_${name}`;
    appendFileSync(file, `${name}<<${delim}\n${value}\n${delim}\n`);
    return;
  }
  appendFileSync(file, `${name}=${value}\n`);
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (entry == null) {
    return false;
  }
  try {
    return pathToFileURL(resolve(entry)).href === import.meta.url;
  } catch {
    return false;
  }
}

function actionTokenSecrets(
  env: NodeJS.ProcessEnv,
): readonly (string | undefined)[] {
  const httpEnvName = TokenEnvSchema.safeParse(env.INPUT_HTTP_TOKEN_ENV).data;
  return [
    env.GITHUB_TOKEN,
    env.INPUT_GITHUB_TOKEN,
    env.INPUT_COMMITTER_TOKEN,
    env.INPUT_WAKATIME_TOKEN,
    env.INPUT_SPOTIFY_TOKEN,
    env.INPUT_STEAM_TOKEN,
    env.SPOTIFY_CLIENT_SECRET,
    httpTokenFromEnv(env, httpEnvName),
  ];
}

/** Unescaped `::error::` payload: `decision message` for EngineError. */
export function formatWorkflowError(
  error: unknown,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const raw = error instanceof Error ? error.message : String(error);
  const message = redactSecrets(raw, actionTokenSecrets(env));
  return error instanceof EngineError
    ? `${error.decision} ${message}`
    : message;
}

function workflowError(error: unknown): void {
  const escaped = formatWorkflowError(error)
    .replaceAll("%", "%25")
    .replaceAll("\r", "%0D")
    .replaceAll("\n", "%0A");
  process.stdout.write(`::error::${escaped}\n`);
}

if (isDirectRun()) {
  void runMain().catch((error: unknown) => {
    const message = redactSecrets(
      error instanceof Error ? error.message : String(error),
      actionTokenSecrets(process.env),
    );
    if (process.env.GITHUB_ACTIONS === "true") {
      workflowError(error);
    }
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
