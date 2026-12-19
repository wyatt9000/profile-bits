import {
  type ActionInputs,
  type AuthDecision,
  applyPolarityFilename,
  type Capabilities,
  type ChipsOptions,
  type CodingOptions,
  type Config,
  type ContributionsOptions,
  type DashboardPlan,
  type DemoOptions,
  decideActionToken,
  decideAllGithubWidgetsSkipped,
  decideContributionsField,
  decideGistOutput,
  decideHttpOnlyRunFailed,
  decideIncludePrivate,
  decideWakatimeToken,
  type EditorsOptions,
  type FeedOptions,
  type GameOptions,
  GIST_TARGET_ERROR,
  type GithubWidgetOutcome,
  gistUpdateId,
  type HeatmapOptions,
  type JsonOptions,
  type LangsOptions,
  type LanguagesOptions,
  type LatestOptions,
  type NowPlayingOptions,
  type OsOptions,
  type PlayerOptions,
  type ProjectsOptions,
  parseConfig,
  planWidgetOutputFiles,
  type RatingsOptions,
  type RecentOptions,
  type RepoOptions,
  type SkipFailOutcome,
  type SolvedOptions,
  type StatsOptions,
  type ThemeMember,
  type TokenClass,
  type TopOptions,
  type TopReposOptions,
  themeMembersFor,
  usesGithubIntegration,
  type WidgetId,
  widgetOutputFlags,
} from "@profile-bits/core";
import {
  type CompositeCard,
  renderComposite,
  resolveWidgetTheme,
} from "@profile-bits/renderer";
import {
  type ActionRunOutputs,
  createNoopOutputPorts,
  type DashboardDelivery,
  type OutputPorts,
  type WidgetBlob,
  widgetCommitMessage,
} from "./output.ts";
import {
  catalogEnabledWidgets,
  catalogPackRunFailure,
} from "./packs/register.ts";
import {
  type ProviderCredentials,
  resolveProviderCredentials,
} from "./provider-credentials.ts";
import { dashboardDelivery, renderPlan } from "./render-plan.ts";
import {
  underWidgetOutputDir,
  validateWidgetPaths,
  WriteFilesError,
} from "./write-files.ts";

const PUBLIC_CAPABILITIES: Capabilities = {
  canPrivate: false,
  canContributions: false,
  canGist: false,
};

const DEFAULT_TOKEN_CLASS: TokenClass = "actions_installation";

export class EngineError extends Error {
  override readonly name: string = "EngineError";
  readonly decision: AuthDecision;

  constructor(
    message: string,
    decision: AuthDecision,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.decision = decision;
  }
}

export class AllGithubWidgetsSkippedError extends EngineError {
  override readonly name = "AllGithubWidgetsSkippedError";

  constructor() {
    super(
      "every github widget was skipped; set allow_skipped: true to succeed without widget files",
      "fail_job",
    );
  }
}

export class GistOutputError extends EngineError {
  override readonly name = "GistOutputError";

  constructor(message: string) {
    super(message, "fail_run");
  }
}

type CatalogPackWidgetId =
  | "hn-karma"
  | "hn-stories"
  | "codewars-honor"
  | "codewars-kata"
  | "lobsters-karma"
  | "lobsters-stories"
  | "crates-downloads"
  | "crates-crate"
  | "reddit-karma"
  | "reddit-posts"
  | "npm-downloads"
  | "npm-package"
  | "pypi-downloads"
  | "pypi-project"
  | "bsky-profile"
  | "bsky-posts"
  | "devto-articles"
  | "devto-reactions"
  | "codeforces-rating"
  | "codeforces-contests";

export type EnabledWidget =
  | { id: "demo"; options: DemoOptions }
  | { id: "stats"; options: StatsOptions }
  | { id: "languages"; options: LanguagesOptions }
  | { id: "repo"; options: RepoOptions }
  | { id: "top-repos"; options: TopReposOptions }
  | { id: "contributions"; options: ContributionsOptions }
  | { id: "coding"; options: CodingOptions }
  | { id: "editors"; options: EditorsOptions }
  | { id: "projects"; options: ProjectsOptions }
  | { id: "os"; options: OsOptions }
  | { id: "langs"; options: LangsOptions }
  | { id: "feed"; options: FeedOptions }
  | { id: "latest"; options: LatestOptions }
  | { id: "json"; options: JsonOptions }
  | { id: "chips"; options: ChipsOptions }
  | { id: "now-playing"; options: NowPlayingOptions }
  | { id: "top"; options: TopOptions }
  | { id: "solved"; options: SolvedOptions }
  | { id: "heatmap"; options: HeatmapOptions }
  | { id: "ratings"; options: RatingsOptions }
  | { id: "game"; options: GameOptions }
  | { id: "player"; options: PlayerOptions }
  | { id: "recent"; options: RecentOptions }
  | {
      id: CatalogPackWidgetId;
      options: {
        filename?: string;
        animate?: boolean;
      };
    };

export type CapabilityProbeContext = {
  inputs: ActionInputs;
  config: Config;
};

export type CapabilityProbe = (
  context: CapabilityProbeContext,
) => Capabilities | Promise<Capabilities>;

export type WidgetRenderRequest = {
  id: WidgetId;
  instanceId?: string;
  label?: string;
  options: EnabledWidget["options"];
  config: Config;
  inputs: ActionInputs;
  capabilities: Capabilities;
  theme: ThemeMember["theme"];
  signal?: AbortSignal | undefined;
};

export type WidgetRenderResult = {
  id: WidgetId;
  outcome: SkipFailOutcome;
  files?: readonly WidgetBlob[];
  skipped?: readonly string[];
};

export type RenderWidget = (
  request: WidgetRenderRequest,
) => WidgetRenderResult | Promise<WidgetRenderResult>;

export type WriteWidgetFiles = (
  files: readonly WidgetBlob[],
  dashboard?: DashboardDelivery,
) => readonly string[] | Promise<readonly string[]>;

/**
 * Loaded Action config (T120a) plus optional yaml for engine-owned parse.
 * `runEngine(loaded)` matches T120c `main.ts`.
 */
export type RunEngineInput = {
  inputs: ActionInputs;
  config?: Config;
  yaml?: string;
  configPath?: string;
  configFileExists?: boolean;
};

export type EngineDependencies = {
  /** Injected identity/capability probe. Must not perform GitHub HTTP here. */
  probeCapabilities?: CapabilityProbe;
  /** Injected per-widget fetch/render. Must not perform GitHub HTTP here. */
  renderWidget?: RenderWidget;
  writeFiles?: WriteWidgetFiles;
  output?: OutputPorts;
  tokenClass?: TokenClass;
  providerCredentials?: ProviderCredentials;
  signal?: AbortSignal | undefined;
};

/**
 * Parse → capability → per-widget fetch/render → skip policy → publish.
 * `output_action: none` and `dry_run` never commit, open a PR, or update a gist.
 */
export async function runEngine(
  loaded: RunEngineInput,
  deps: EngineDependencies = {},
): Promise<ActionRunOutputs> {
  const { signal } = deps;
  signal?.throwIfAborted();
  const inputs = loaded.inputs;
  if (decideActionToken(inputs.github_token) === "fail_job") {
    throw new EngineError(
      'github_token is missing: empty, "", or whitespace fails the job (unauthenticated GitHub is not allowed)',
      "fail_job",
    );
  }

  // Direct engine callers can supply parsed inputs without going through loadConfig.
  const gistId = gistUpdateId(inputs.committer_gist);
  if (inputs.output_action === "gist" && !inputs.dry_run && !gistId) {
    throw new GistOutputError(GIST_TARGET_ERROR);
  }
  const config = resolveConfig(loaded);
  const plan = renderPlan(config, inputs);
  if (plan.dashboard && inputs.output_action === "gist" && !inputs.dry_run) {
    throw new GistOutputError(
      "Dashboard publication requires commit or pull-request",
    );
  }
  if (
    decideWakatimeToken({
      token: inputs.wakatime_token,
      packEnabled: plan.wakatimeDomain !== undefined,
    }) === "fail_job"
  ) {
    throw new EngineError(
      'wakatime_token is missing: empty, "", or whitespace fails the job when plugins.wakatime is on',
      "fail_job",
    );
  }
  const credentials =
    deps.providerCredentials ??
    resolveProviderCredentials(inputs, plan.credentials);
  if (
    plan.credentials.spotify !== undefined &&
    credentials.spotify === undefined
  ) {
    throw new EngineError(
      'spotify credentials are missing: empty, "", or whitespace spotify_token, SPOTIFY_CLIENT_ID, or SPOTIFY_CLIENT_SECRET fails the job when plugins.spotify is on',
      "fail_job",
    );
  }
  if (plan.credentials.steam !== undefined && credentials.steam === undefined) {
    throw new EngineError(
      'steam_token is missing: empty, "", or whitespace fails the job when plugins.steam is on',
      "fail_job",
    );
  }
  if (plan.dashboard) {
    assertGistAllowed(inputs, config, PUBLIC_CAPABILITIES);
    const dashboard = dashboardDelivery(
      plan.dashboard,
      config.output_dir,
      signal,
    );
    const files = await renderDashboard(plan.dashboard, inputs, deps);
    if (
      files.length !== dashboard.paths.length ||
      files.some(
        ({ path, contents }, index) =>
          !contents.length || path !== dashboard.paths[index],
      )
    ) {
      throw new EngineError(
        "Dashboard did not produce the complete planned set",
        "fail_job",
      );
    }
    return deliverFiles(inputs, config, deps, {
      dashboard,
      pendingWrites: files,
      dataChanged: true,
      skipped: [],
      capabilities: PUBLIC_CAPABILITIES,
    });
  }
  const enabled = enabledWidgets(config);
  const members = themeMembersFor(config);
  try {
    const files = planWidgetOutputFiles({
      format: config.format,
      outputPair: config.output_pair,
      polarity: members[0].polarity,
      widgets: enabled.map(({ id, options }) => ({
        widget: id,
        filename: "filename" in options ? options.filename : undefined,
      })),
    });
    validateDeliveryPaths(
      inputs,
      files.map((file) =>
        underWidgetOutputDir(config.output_dir, file.filename),
      ),
    );
  } catch (error) {
    throw new EngineError(
      error instanceof Error ? error.message : "Invalid output path",
      "fail_run",
    );
  }
  const capabilities = await Promise.resolve(
    deps.probeCapabilities?.({ inputs, config }) ?? PUBLIC_CAPABILITIES,
  );
  signal?.throwIfAborted();
  assertGistAllowed(inputs, config, capabilities);

  const outcomes: GithubWidgetOutcome[] = [];
  const skipped: string[] = [];
  const pendingWrites: WidgetBlob[] = [];
  let dataChanged = false;
  let renderedAny = false;
  let failedWidget: WidgetId | undefined;

  for (const widget of enabled) {
    signal?.throwIfAborted();
    const preflight = preflightWidget(widget, capabilities);
    if (widget.id === "stats") {
      const field = decideContributionsField({
        requested: widget.options.include.includes("contributions"),
        canContributions: capabilities.canContributions,
      });
      skipped.push(...field.skipped);
    }

    if (preflight !== "render") {
      outcomes.push({ id: widget.id, outcome: preflight });
      recordSkipOrFail(widget.id, preflight, skipped);
      if (preflight === "fail_widget" && usesGithubIntegration(widget.id)) {
        failedWidget = widget.id;
      }
      continue;
    }

    const render = requireRenderWidget(deps.renderWidget);
    const polarityFiles: WidgetBlob[] = [];
    let renderedOutcome: WidgetRenderResult["outcome"] | undefined;
    let renderedSkipped: string[] | undefined;
    let polarityFailed = false;

    for (const member of members) {
      signal?.throwIfAborted();
      const rendered = await Promise.resolve(
        render({
          id: widget.id,
          options: widget.options,
          config,
          inputs,
          capabilities,
          theme: member.theme,
          ...(signal === undefined ? {} : { signal }),
        }),
      );
      signal?.throwIfAborted();
      renderedOutcome = rendered.outcome;
      if (rendered.skipped !== undefined) {
        renderedSkipped = [...(renderedSkipped ?? []), ...rendered.skipped];
      }
      if (
        rendered.outcome === "fail_job" ||
        rendered.outcome === "fail_run" ||
        rendered.outcome === "fail_after_backoff"
      ) {
        throw new EngineError(
          `widget ${widget.id} ${rendered.outcome.replaceAll("_", " ")}`,
          rendered.outcome,
        );
      }
      if (rendered.outcome === "fail_widget") {
        polarityFailed = true;
        break;
      }
      const flags = widgetOutputFlags(rendered.outcome);
      if (!flags.write) {
        continue;
      }
      polarityFiles.push(
        ...(rendered.files ?? []).map((file) => ({
          ...file,
          path: applyPolarityFilename(
            file.path,
            member.polarity,
            config.output_pair,
          ),
        })),
      );
    }

    const outcome = renderedOutcome ?? "fail_widget";
    outcomes.push({ id: widget.id, outcome });
    if (renderedSkipped !== undefined) {
      skipped.push(...renderedSkipped);
    }
    recordSkipOrFail(widget.id, outcome, skipped);

    if (polarityFailed || outcome === "fail_widget") {
      if (usesGithubIntegration(widget.id)) {
        failedWidget = widget.id;
      }
      continue;
    }
    if (outcome === "render") {
      renderedAny = true;
    }

    const flags = widgetOutputFlags(outcome);
    if (!flags.write) {
      continue;
    }
    const blobs = polarityFiles.map((file) =>
      locateBlob(config.output_dir, file),
    );
    pendingWrites.push(...blobs);
    if (flags.dataChanged && blobs.length > 0) {
      dataChanged = true;
    }
  }

  const allSkipped = decideAllGithubWidgetsSkipped({
    widgets: outcomes,
    allowSkipped: inputs.allow_skipped,
  });
  if (allSkipped === "fail_job") {
    throw new AllGithubWidgetsSkippedError();
  }
  const httpOnly = decideHttpOnlyRunFailed({
    widgets: outcomes,
    allowSkipped: inputs.allow_skipped,
  });
  if (httpOnly === "fail_job") {
    throw new EngineError(
      "http widget did not render; set allow_skipped: true to succeed without widget files",
      "fail_job",
    );
  }
  if (failedWidget !== undefined && !renderedAny) {
    throw new EngineError(`widget ${failedWidget} failed`, "fail_widget");
  }
  const catalogFailure = catalogPackRunFailure({
    outcomes,
    renderedAny,
    allowSkipped: inputs.allow_skipped,
  });
  if (catalogFailure !== undefined) {
    throw new EngineError(catalogFailure, "fail_job");
  }

  return deliverFiles(inputs, config, deps, {
    pendingWrites,
    dataChanged,
    skipped,
    capabilities,
  });
}

function validateDeliveryPaths(inputs: ActionInputs, paths: string[]) {
  validateWidgetPaths(paths);
  if (inputs.output_action === "gist") {
    // Gist flattens subdirectories. Detect collisions before local writes too.
    validateWidgetPaths(
      paths.map((path) => path.slice(path.lastIndexOf("/") + 1)),
    );
  }
}

async function deliverFiles(
  inputs: ActionInputs,
  config: Config,
  deps: EngineDependencies,
  {
    pendingWrites,
    dashboard,
    dataChanged,
    skipped,
    capabilities,
  }: {
    pendingWrites: WidgetBlob[];
    dashboard?: DashboardDelivery;
    dataChanged: boolean;
    skipped: string[];
    capabilities: Capabilities;
  },
): Promise<ActionRunOutputs> {
  const { signal } = deps;
  const writeFiles = deps.writeFiles ?? defaultWriteFiles;
  const ports = deps.output ?? createNoopOutputPorts();
  const tokenClass = deps.tokenClass ?? DEFAULT_TOKEN_CLASS;
  try {
    validateDeliveryPaths(
      inputs,
      pendingWrites.map((file) => file.path),
    );
  } catch (error) {
    if (error instanceof WriteFilesError) {
      throw new EngineError(error.message, "fail_run");
    }
    throw error;
  }

  const dryRun = inputs.dry_run === true;
  const outputAction = inputs.output_action;
  signal?.throwIfAborted();
  if (
    !dryRun &&
    (outputAction === "commit" || outputAction === "pull-request")
  ) {
    const published = await ports.commitWidgets({
      mode: outputAction,
      ...(dashboard ? { dashboard } : {}),
      files: pendingWrites,
      outputDir: config.output_dir,
      branch: inputs.committer_branch,
      dryRun: false,
      tokenClass,
      message: widgetCommitMessage(tokenClass),
      dataChanged,
      outputCondition: inputs.output_condition,
      ...(signal === undefined ? {} : { signal }),
    });
    return {
      files: [...published.files],
      did_commit: published.didCommit,
      skipped: unique(skipped),
    };
  }

  const files =
    pendingWrites.length === 0
      ? []
      : [
          ...(await (dashboard
            ? writeFiles(pendingWrites, dashboard)
            : writeFiles(pendingWrites))),
        ];

  if (!dryRun && outputAction === "gist") {
    signal?.throwIfAborted();
    await ports.gistWidgets({
      files: pendingWrites,
      gistId: gistUpdateId(inputs.committer_gist),
      format: config.format,
      canGist: capabilities.canGist,
      dryRun: false,
      ...(signal === undefined ? {} : { signal }),
    });
  }

  return {
    files,
    did_commit: false,
    skipped: unique(skipped),
  };
}

/** A dashboard is one generation. No card, polarity or composite is optional. */
async function renderDashboard(
  plan: DashboardPlan,
  inputs: ActionInputs,
  deps: EngineDependencies,
): Promise<WidgetBlob[]> {
  const { signal } = deps;
  const render = requireRenderWidget(deps.renderWidget);
  const access = new Map<string, Capabilities>();
  const requests: WidgetRenderRequest[][] = [];
  for (const { card, source, config } of plan.cards) {
    signal?.throwIfAborted();
    // RSS latest has a required feed companion in the pack schema. Only the
    // explicit instance is scheduled, including when widgets repeat.
    const widget = enabledWidgets(config).find(({ id }) => id === card.widget);
    if (!widget)
      throw new EngineError(`Missing settings for card ${card.id}`, "fail_run");
    const user = source.user ?? source.repo?.split("/")[0];
    const bound = { ...inputs, user };
    let capabilities = PUBLIC_CAPABILITIES;
    if (usesGithubIntegration(widget.id) && user) {
      const key = user.toLowerCase();
      const cached = access.get(key);
      capabilities =
        cached ??
        (await cardStep(card.id, "access check", signal, async () =>
          Object.freeze({
            ...((await deps.probeCapabilities?.({ inputs: bound, config })) ??
              PUBLIC_CAPABILITIES),
          }),
        ));
      access.set(key, capabilities);
    }
    const needsContributions =
      widget.id === "contributions" ||
      (widget.id === "stats" &&
        widget.options.include.includes("contributions"));
    if (
      preflightWidget(widget, capabilities) !== "render" ||
      (needsContributions && !capabilities.canContributions)
    ) {
      throw new EngineError(`Access denied for card ${card.id}`, "fail_job");
    }
    requests.push(
      themeMembersFor(config).map(({ theme }) => ({
        ...widget,
        instanceId: card.id,
        ...(card.label === undefined ? {} : { label: card.label }),
        config,
        inputs: bound,
        capabilities,
        theme,
        signal,
      })),
    );
  }

  const files: WidgetBlob[] = [];
  const layers = plan.members.map((): CompositeCard[] => []);
  for (const [
    index,
    { card, source, config, rect, files: planned },
  ] of plan.cards.entries()) {
    for (const [member, file] of planned.entries()) {
      signal?.throwIfAborted();
      const request = requests[index][member];
      const result = await cardStep(card.id, "render", signal, () =>
        render(request),
      );
      signal?.throwIfAborted();
      const blob = result.files?.[0];
      const stem = card.widget === "demo" ? "demo" : card.filename;
      if (
        result.id !== card.widget ||
        result.outcome !== "render" ||
        result.skipped?.length ||
        !blob ||
        result.files?.length !== 1 ||
        !blob.contents.length ||
        blob.path !== `${stem}.${plan.format}`
      ) {
        throw new EngineError(
          `Dashboard card ${card.id} did not render completely`,
          "fail_job",
        );
      }
      const bytes =
        typeof blob.contents === "string"
          ? new TextEncoder().encode(blob.contents)
          : blob.contents;
      const ranking =
        request.id === "top-repos" && "source" in request.options
          ? request.options.source
          : undefined;
      const description = [
        card.widget,
        ranking,
        source.repo ?? source.user ?? source.package ?? card.label ?? card.id,
      ]
        .filter(Boolean)
        .join(" ");
      layers[member].push({ ...rect, bytes, description });
      files.push(
        locateBlob(config.output_dir, { path: file.filename, contents: bytes }),
      );
    }
  }
  for (const [member, file] of plan.files.entries()) {
    signal?.throwIfAborted();
    const contents = await renderComposite({
      format: plan.format,
      width: plan.width,
      height: plan.height,
      background: resolveWidgetTheme(plan.members[member].theme).bg,
      cards: layers[member],
    });
    if (!contents.length)
      throw new EngineError("Dashboard did not render", "fail_job");
    files.push(
      locateBlob(plan.cards[0].config.output_dir, {
        path: file.filename,
        contents,
      }),
    );
  }
  return files;
}

async function cardStep<T>(
  id: string,
  phase: string,
  signal: AbortSignal | undefined,
  run: () => T | Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch {
    signal?.throwIfAborted();
    // Provider errors may include credentials and private response data.
    throw new EngineError(
      `Dashboard card ${id} failed during ${phase}`,
      "fail_job",
      { cause: { id, phase } },
    );
  }
}

function resolveConfig(loaded: RunEngineInput): Config {
  if (loaded.config !== undefined) {
    return loaded.config;
  }
  return parseConfig({
    ...(loaded.yaml !== undefined ? { yaml: loaded.yaml } : {}),
    plugin_github: loaded.inputs.plugin_github,
    format: loaded.inputs.format,
    theme: loaded.inputs.theme,
    output_pair: loaded.inputs.output_pair,
    animated: loaded.inputs.animated,
    timezone: loaded.inputs.timezone,
  });
}

function enabledWidgets(config: Config): EnabledWidget[] {
  const enabled: EnabledWidget[] = [...catalogEnabledWidgets(config)];
  const widgets = config.plugins.github?.widgets;
  if (widgets !== undefined) {
    if (widgets.demo !== undefined) {
      enabled.push({ id: "demo", options: widgets.demo });
    }
    if (widgets.stats !== undefined) {
      enabled.push({ id: "stats", options: widgets.stats });
    }
    if (widgets.languages !== undefined) {
      enabled.push({ id: "languages", options: widgets.languages });
    }
    if (widgets.repo !== undefined) {
      enabled.push({ id: "repo", options: widgets.repo });
    }
    if (widgets["top-repos"] !== undefined) {
      enabled.push({ id: "top-repos", options: widgets["top-repos"] });
    }
    if (widgets.contributions !== undefined) {
      enabled.push({ id: "contributions", options: widgets.contributions });
    }
  }
  const wakatime = config.plugins.wakatime?.widgets;
  if (wakatime?.coding !== undefined) {
    enabled.push({ id: "coding", options: wakatime.coding });
  }
  if (wakatime?.editors !== undefined) {
    enabled.push({ id: "editors", options: wakatime.editors });
  }
  if (wakatime?.projects !== undefined) {
    enabled.push({ id: "projects", options: wakatime.projects });
  }
  if (wakatime?.os !== undefined) {
    enabled.push({ id: "os", options: wakatime.os });
  }
  if (wakatime?.langs !== undefined) {
    enabled.push({ id: "langs", options: wakatime.langs });
  }
  const feed = config.plugins.rss?.widgets.feed;
  if (feed !== undefined) {
    enabled.push({ id: "feed", options: feed });
  }
  const latest = config.plugins.rss?.widgets.latest;
  if (latest !== undefined) {
    enabled.push({ id: "latest", options: latest });
  }
  const json = config.plugins.http?.widgets?.json;
  if (json !== undefined) {
    enabled.push({ id: "json", options: json });
  }
  const chips = config.plugins.http?.widgets?.chips;
  if (chips !== undefined) {
    enabled.push({ id: "chips", options: chips });
  }
  const spotify = config.plugins.spotify?.widgets;
  if (spotify?.["now-playing"] !== undefined) {
    enabled.push({ id: "now-playing", options: spotify["now-playing"] });
  }
  if (spotify?.top !== undefined) {
    enabled.push({ id: "top", options: spotify.top });
  }
  const leetcode = config.plugins.leetcode?.widgets;
  if (leetcode?.solved !== undefined) {
    enabled.push({ id: "solved", options: leetcode.solved });
  }
  if (leetcode?.heatmap !== undefined) {
    enabled.push({ id: "heatmap", options: leetcode.heatmap });
  }
  const chess = config.plugins.chess?.widgets;
  if (chess?.ratings !== undefined) {
    enabled.push({ id: "ratings", options: chess.ratings });
  }
  if (chess?.game !== undefined) {
    enabled.push({ id: "game", options: chess.game });
  }
  const steam = config.plugins.steam?.widgets;
  if (steam?.player !== undefined) {
    enabled.push({ id: "player", options: steam.player });
  }
  if (steam?.recent !== undefined) {
    enabled.push({ id: "recent", options: steam.recent });
  }
  return enabled;
}

function preflightWidget(
  widget: EnabledWidget,
  capabilities: Capabilities,
): SkipFailOutcome {
  if (widget.id === "stats" || widget.id === "languages") {
    return decideIncludePrivate({
      includePrivate: widget.options.include_private,
      canPrivate: capabilities.canPrivate,
    });
  }
  return "render";
}

function recordSkipOrFail(
  id: WidgetId,
  outcome: SkipFailOutcome,
  skipped: string[],
): void {
  if (outcome === "skip_widget") {
    skipped.push(id);
  }
}

function requireRenderWidget(
  renderWidget: RenderWidget | undefined,
): RenderWidget {
  if (renderWidget === undefined) {
    throw new EngineError(
      "renderWidget is not injected (engine fetch/render is a port; no GitHub HTTP)",
      "fail_run",
    );
  }
  return renderWidget;
}

function assertGistAllowed(
  inputs: ActionInputs,
  config: Config,
  capabilities: Capabilities,
): void {
  const decision = decideGistOutput({
    outputAction: inputs.output_action,
    format: config.format,
    canGist: capabilities.canGist,
    dryRun: inputs.dry_run,
  });
  if (decision !== "fail_run") {
    return;
  }
  if (!inputs.dry_run && !capabilities.canGist) {
    throw new GistOutputError(
      "output_action: gist requires canGist (user PAT) to update a Gist",
    );
  }
  throw new GistOutputError(
    `output_action: gist requires format: svg (got ${config.format})`,
  );
}

export { applyPolarityFilename, themesFor } from "@profile-bits/core";

function locateBlob(outputDir: string, file: WidgetBlob): WidgetBlob {
  try {
    return { ...file, path: underWidgetOutputDir(outputDir, file.path) };
  } catch (error) {
    if (error instanceof WriteFilesError) {
      throw new EngineError(error.message, "fail_run");
    }
    throw error;
  }
}

function defaultWriteFiles(files: readonly WidgetBlob[]): readonly string[] {
  return files.map((file) => file.path);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
