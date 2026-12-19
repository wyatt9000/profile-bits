import {
  CHIPS_OPTION_DEFAULTS,
  CODING_LIMIT_MAX,
  CODING_LIMIT_MIN,
  CODING_OPTION_DEFAULTS,
  type DashboardSource,
  FEED_ANIMATE_DEFAULT,
  FEED_FILENAME_DEFAULT,
  FEED_LIMIT_DEFAULT,
  FEED_LIMIT_MAX,
  FEED_LIMIT_MIN,
  isForbiddenApiDomain,
  JSON_OPTION_DEFAULTS,
  JSON_TIMEOUT_MS_MAX,
  JSON_TIMEOUT_MS_MIN,
  type PluginId,
  PluginIdSchema,
  parseConfig,
  type WidgetId,
  type WidgetOutputFile,
  widgetOutputFile,
} from "@profile-bits/core";
import { normalizeChessUsername } from "../../../../packages/integrations/src/chesscom/user";
import { normalizeCodeforcesUser } from "../../../../packages/integrations/src/codeforces/user";
import { normalizeCodewarsUser } from "../../../../packages/integrations/src/codewars/user";
import { normalizeCrateName } from "../../../../packages/integrations/src/crates/crate";
import { normalizeLobstersUser } from "../../../../packages/integrations/src/lobsters/user";
import { normalizeNpmPackageName } from "../../../../packages/integrations/src/npm/package";
import { normalizePypiProject } from "../../../../packages/integrations/src/pypi/project";
import { normalizeRedditUsername } from "../../../../packages/integrations/src/reddit/user";
import { pickPublicHttpsUrl } from "../preview/permalink";
import { registeredWidgetsForPack } from "../preview/preview-registry";
import {
  containsGithubCredential,
  isPreviewChipPreset,
  isPreviewChipType,
  isPreviewCodingIncludeToken,
  isPreviewCodingRange,
  isPreviewRepoIncludeToken,
  isPreviewStatsIncludeToken,
  type PreviewChipsOptions,
  type PreviewCodingOptions,
  type PreviewDemoOptions,
  type PreviewFeedOptions,
  type PreviewJsonOptions,
  type PreviewLanguagesOptions,
  type PreviewOptions,
  type PreviewOutputFormat,
  type PreviewRepoIncludeToken,
  type PreviewRepoOptions,
  type PreviewStatsIncludeToken,
  type PreviewStatsOptions,
  type PreviewTheme,
} from "../preview/types";

/** Consumer pin. `@v1` is the floating tag on orphan `release/v1`, not `main`. */
export const EXPORT_ACTION_USES = "wyatt9000/profile-bits@v1";
export const ACCOUNT_PREREQUISITE =
  "For private repositories or contributions, set PROFILE_BITS_GITHUB_TOKEN to a read token for the selected GitHub account. Review what the resulting images will disclose before publishing.";
export const ACTION_PREREQUISITE = `Before enabling the workflow, verify that ${EXPORT_ACTION_USES} is published and points to the packaged Action.`;

export const EXPORT_CONFIG_PATH = ".github/profile-bits.yml";
export const EXPORT_WORKFLOW_PATH = ".github/workflows/profile-bits.yml";

export const EXPORT_OUTPUT_ACTIONS = [
  "none",
  "commit",
  "pull-request",
  "gist",
] as const;
export type ExportOutputAction = (typeof EXPORT_OUTPUT_ACTIONS)[number];
export type ExportWorkflowTrigger = "daily" | "manual";

/** Thin `with:` keys the emitter may write. Widget options belong in config yaml. */
export const EXPORT_THIN_WITH_KEYS = [
  "user",
  "github_token",
  "committer_token",
  "committer_gist",
  "config",
  "output_action",
  "dry_run",
  "format",
  "theme",
  "plugin_github",
  "wakatime_token",
  "spotify_token",
  "steam_token",
] as const;
export type ExportThinWithKey = (typeof EXPORT_THIN_WITH_KEYS)[number];

const GITHUB_PACK_DEFAULT_WIDGETS = [
  "stats",
  "languages",
] as const satisfies readonly WidgetId[];

const CUSTOM_WIDGETS = [
  "demo",
  "stats",
  "languages",
  "repo",
  "coding",
  "feed",
  "json",
  "chips",
] as const satisfies readonly WidgetId[];
const CUSTOM_WIDGET_IDS = new Set<WidgetId>(CUSTOM_WIDGETS);

const PACKAGE_SOURCES = {
  crates: { sample: "serde", normalize: normalizeCrateName },
  npm: { sample: "react", normalize: normalizeNpmPackageName },
  pypi: { sample: "requests", normalize: normalizePypiProject },
} as const;

function handle(value: string): string | undefined {
  return /^[A-Za-z0-9_.-]+$/.test(value) && value !== "." && value !== ".."
    ? value
    : undefined;
}

const ACCOUNT_SOURCES = {
  hackernews: { sample: "pg", normalize: handle },
  lobsters: { sample: "jcs", normalize: normalizeLobstersUser },
  bluesky: {
    sample: "bsky.app",
    normalize: (value: string) =>
      value.includes(".") ? handle(value) : undefined,
  },
  devto: { sample: "ben", normalize: handle },
  codeforces: { sample: "tourist", normalize: normalizeCodeforcesUser },
  codewars: { sample: "sample_user", normalize: normalizeCodewarsUser },
  reddit: { sample: "sample_user", normalize: normalizeRedditUsername },
  chess: { sample: "sample_player", normalize: normalizeChessUsername },
  leetcode: { sample: "sample_user", normalize: handle },
  steam: { sample: "sample_player", normalize: handle },
} as const;

/** Playground sample https URLs so rss/json rails parse without visitor input. */
export const EXPORT_FEED_SAMPLE_URL = "https://nodejs.org/en/feed/blog.xml";
export const EXPORT_JSON_SAMPLE_URL = "https://example.com/api.json";

const CHIPS_PRESET_DEFAULT = "shieldcn";
const CHIPS_TYPES_DEFAULT = ["npm"] as const satisfies readonly NonNullable<
  PreviewChipsOptions["types"]
>[number][];

const CONFIG_VERSION = 1;
const CONFIG_FORMAT_DEFAULT: PreviewOutputFormat = "svg";
const CONFIG_THEME_DEFAULT: PreviewTheme = "dark";
const CONFIG_ANIMATED_DEFAULT = false;
const CONFIG_TIMEZONE_DEFAULT = "UTC";
const CONFIG_OUTPUT_DIR_DEFAULT = "profile-bits";
const OUTPUT_ACTION_DEFAULT: ExportOutputAction = "commit";

const LANGUAGES_LIMIT_MIN = 1;
const LANGUAGES_LIMIT_MAX = 16;

const DEMO_OPTION_DEFAULTS: Required<
  Pick<PreviewDemoOptions, "text" | "animate">
> = {
  text: "profile-bits",
  animate: true,
};

const STATS_OPTION_DEFAULTS: {
  filename: string;
  include: PreviewStatsIncludeToken[];
  hide_rank: boolean;
  avatar: boolean;
  animate: boolean;
  include_private: boolean;
  include_forks: boolean;
  include_archived: boolean;
} = {
  filename: "stats",
  include: ["followers", "repos", "stars"],
  hide_rank: true,
  avatar: true,
  animate: false,
  include_private: false,
  include_forks: false,
  include_archived: false,
};

const LANGUAGES_OPTION_DEFAULTS: Required<PreviewLanguagesOptions> = {
  filename: "languages",
  limit: 8,
  min_pct: 1,
  exclude: [],
  animate: false,
  include_private: false,
  include_forks: false,
  include_archived: false,
};

const REPO_OPTION_DEFAULTS: {
  filename: string;
  include: PreviewRepoIncludeToken[];
  avatar: boolean;
  animate: boolean;
} = {
  filename: "repo",
  include: ["stars", "forks", "issues", "license"],
  avatar: true,
  animate: false,
};

/** Workflow expressions for the repository token and named secrets. */
const GITHUB_TOKEN_EXPR = `\${{ github.token }}`;
const ACCOUNT_TOKEN_EXPR = `\${{ secrets.PROFILE_BITS_GITHUB_TOKEN }}`;
const GITHUB_USER_EXPR = `\${{ github.repository_owner }}`;
const GIST_TOKEN_EXPR = `\${{ secrets.PROFILE_BITS_GIST_TOKEN }}`;
const GIST_ID_EXPR = `\${{ vars.PROFILE_BITS_GIST_ID }}`;
const WAKATIME_TOKEN_EXPR = `\${{ secrets.WAKATIME_TOKEN }}`;
const SPOTIFY_TOKEN_EXPR = `\${{ secrets.SPOTIFY_TOKEN }}`;
const SPOTIFY_CLIENT_ID_EXPR = `\${{ secrets.SPOTIFY_CLIENT_ID }}`;
const SPOTIFY_CLIENT_SECRET_EXPR = `\${{ secrets.SPOTIFY_CLIENT_SECRET }}`;
const STEAM_TOKEN_EXPR = `\${{ secrets.STEAM_TOKEN }}`;
const SCHEDULE_CRON = "0 0 * * *";

export type ExportWorkflowWidgets = {
  demo?: PreviewDemoOptions;
  stats?: PreviewStatsOptions;
  languages?: PreviewLanguagesOptions;
  repo?: PreviewRepoOptions;
  "top-repos"?: NonNullable<PreviewOptions["top-repos"]>;
  coding?: PreviewCodingOptions;
  feed?: PreviewFeedOptions;
  json?: PreviewJsonOptions;
  chips?: PreviewChipsOptions;
};

/**
 * Playground tuner state. Extra enumerable keys (tokens, zip, unknown plugins)
 * are ignored. `plugin` selects the yaml rail `plugins.<pack>`.
 */
export type ExportWorkflowState = {
  user: string;
  format: PreviewOutputFormat;
  theme: PreviewTheme;
  output_pair: boolean;
  animated?: boolean;
  output_action?: ExportOutputAction;
  dry_run?: boolean;
  workflow_trigger?: ExportWorkflowTrigger;
  timezone?: string;
  output_dir?: string;
  /** Route/selector pack. Omitted → github. */
  plugin?: PluginId;
  package?: string;
  latest_url?: string;
  /** Checkbox list. Omitted → keys present on widgets/options, else pack defaults. */
  enabled?: readonly WidgetId[];
  widgets?: ExportWorkflowWidgets;
  /** PreviewRequest.options alias when `widgets` is omitted. */
  options?: PreviewOptions;
};

export type ExportWorkflowResult = {
  workflowYml: string;
  configYml: string;
  outputDir: string;
  outputFiles: string[];
  outputPlan: (WidgetOutputFile & { ranking?: "pinned" | "stars" })[];
};

export function needsRssCompanionFeed(
  plugin: PluginId | undefined,
  enabled: readonly WidgetId[],
): boolean {
  return (
    plugin === "rss" && enabled.includes("latest") && !enabled.includes("feed")
  );
}

export function exportWorkflow(
  state: ExportWorkflowState,
): ExportWorkflowResult {
  const plugin = resolvePlugin(state.plugin);
  const requested = resolveSelection(state, plugin);
  const companionFeed = needsRssCompanionFeed(plugin, requested);
  const selection = companionFeed
    ? (["feed", ...requested] as const)
    : requested;
  const latestUrl =
    pickPublicHttpsUrl(state.latest_url) ?? EXPORT_FEED_SAMPLE_URL;
  const widgets = resolveWidgets(
    state,
    selection,
    companionFeed ? latestUrl : undefined,
  );
  const packConfig = packConfigLines(state, plugin);
  const basic = selection
    .filter(isCustomWidget)
    .filter((id) => widgets[id] !== undefined);
  const additional = selection.filter((id) => !isCustomWidget(id));
  const ranking =
    state.widgets?.["top-repos"]?.source ??
    state.options?.["top-repos"]?.source ??
    "stars";
  const widgetLines = [
    ...renderWidgetBlocks(plugin, widgets, basic),
    ...additional.map((id) => {
      if (id === "latest") {
        return `      latest: { url: ${yamlScalar(latestUrl)} }`;
      }
      if (id === "top-repos" && ranking === "pinned") {
        return "      top-repos: { source: pinned }";
      }
      return `      ${id}: {}`;
    }),
  ];
  const outputDir = state.output_dir?.trim() || CONFIG_OUTPUT_DIR_DEFAULT;
  const packLines =
    widgetLines.length === 0
      ? ["plugins: {}"]
      : [
          "plugins:",
          `  ${plugin}:`,
          ...packConfig,
          "    widgets:",
          ...widgetLines,
        ];
  const resolved =
    additional.length === 0
      ? {}
      : (parseConfig({ yaml: ["version: 1", ...packLines].join("\n") }).plugins[
          plugin
        ]?.widgets ?? {});
  const extraNames = new Map(
    Object.entries(resolved).map(([id, value]) => [
      id,
      value && typeof value.filename === "string" ? value.filename : id,
    ]),
  );
  const outputPlan = [...basic, ...additional].flatMap((id) => {
    const widget = isCustomWidget(id) ? widgets[id] : undefined;
    const filename =
      widget && "filename" in widget ? widget.filename : extraNames.get(id);
    const file = (polarity: "light" | "dark") =>
      widgetOutputFile({
        widget: id,
        filename,
        format: state.format,
        outputPair: state.output_pair,
        polarity,
      });
    return state.output_pair ? [file("light"), file("dark")] : [file("light")];
  });
  return {
    workflowYml: renderWorkflowYml(
      state,
      widgetLines.length > 0 ? plugin : undefined,
      plugin === "github" &&
        (selection.includes("contributions") ||
          widgets.stats?.include_private === true ||
          widgets.languages?.include_private === true ||
          widgets.stats?.include?.includes("contributions") === true),
    ),
    configYml: renderConfigYml(state, outputDir, packLines),
    outputDir,
    outputFiles: outputPlan.map(({ filename }) => filename),
    outputPlan: outputPlan.map((file) =>
      file.id === "top-repos" ? { ...file, ranking } : file,
    ),
  };
}

export type DashboardDelivery = {
  output_action: Exclude<ExportOutputAction, "gist">;
  workflow_trigger: ExportWorkflowTrigger;
  dry_run?: boolean;
};

export function dashboardWorkflowYml(
  plugins: readonly PluginId[],
  delivery: DashboardDelivery,
  privileged: boolean,
): string {
  // Dashboard identity and theme live in the configuration, independent of the runner.
  return renderWorkflowYml(
    {
      user: "",
      format: CONFIG_FORMAT_DEFAULT,
      theme: CONFIG_THEME_DEFAULT,
      output_pair: false,
      ...delivery,
    },
    undefined,
    privileged,
    plugins,
  );
}

function renderWorkflowYml(
  state: ExportWorkflowState,
  plugin: PluginId | undefined,
  privileged: boolean,
  plugins: readonly PluginId[] = plugin ? [plugin] : [],
): string {
  const outputAction = resolveOutputAction(state.output_action, state.format);
  const publishes = state.dry_run !== true;
  const writesGit =
    publishes && (outputAction === "commit" || outputAction === "pull-request");
  const withLines = renderWithLines(
    state,
    outputAction,
    plugins,
    privileged,
    plugin,
  );
  const permissionLines = [`  contents: ${writesGit ? "write" : "read"}`];
  if (writesGit && outputAction === "pull-request") {
    permissionLines.push("  pull-requests: write");
  }

  return [
    "name: Profile Bits",
    "on:",
    ...(state.workflow_trigger === "manual"
      ? []
      : ["  schedule:", `    - cron: ${quoteDouble(SCHEDULE_CRON)}`]),
    "  workflow_dispatch:",
    "permissions:",
    ...permissionLines,
    "jobs:",
    "  profile-bits:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7",
    "        with:",
    "          persist-credentials: false",
    ...(publishes && outputAction === "gist"
      ? [
          "      - name: Verify the existing Gist ID",
          "        shell: bash",
          "        env:",
          `          TARGET_GIST: ${GIST_ID_EXPR}`,
          "        run: |",
          '          if ! [[ "$TARGET_GIST" =~ ^[a-fA-F0-9]+$ ]]; then',
          '            echo "Set PROFILE_BITS_GIST_ID to the ID of an existing Gist." >&2',
          "            exit 1",
          "          fi",
        ]
      : []),
    `      # ${ACTION_PREREQUISITE}`,
    ...(privileged ? [`      # ${ACCOUNT_PREREQUISITE}`] : []),
    `      - uses: ${EXPORT_ACTION_USES}`,
    "        with:",
    ...withLines.map((line) => `          ${line}`),
    ...(plugins.includes("spotify")
      ? [
          "        env:",
          `          SPOTIFY_CLIENT_ID: ${SPOTIFY_CLIENT_ID_EXPR}`,
          `          SPOTIFY_CLIENT_SECRET: ${SPOTIFY_CLIENT_SECRET_EXPR}`,
        ]
      : []),
    "",
  ].join("\n");
}

function renderWithLines(
  state: ExportWorkflowState,
  outputAction: ExportOutputAction,
  plugins: readonly PluginId[],
  privileged: boolean,
  plugin?: PluginId,
): string[] {
  const writesGist = outputAction === "gist" && state.dry_run !== true;
  const user = githubUser(state.user);
  const lines: string[] = [
    ...(plugin === "github" || plugin === "http"
      ? [`user: ${user ? yamlScalar(user) : GITHUB_USER_EXPR}`]
      : []),
    `github_token: ${privileged ? ACCOUNT_TOKEN_EXPR : GITHUB_TOKEN_EXPR}`,
    `committer_token: ${writesGist ? GIST_TOKEN_EXPR : GITHUB_TOKEN_EXPR}`,
    `config: ${EXPORT_CONFIG_PATH}`,
    `output_action: ${outputAction}`,
  ];

  if (writesGist) {
    lines.push(`committer_gist: ${GIST_ID_EXPR}`);
  }
  if (plugins.includes("wakatime")) {
    lines.push(`wakatime_token: ${WAKATIME_TOKEN_EXPR}`);
  }
  if (plugins.includes("spotify"))
    lines.push(`spotify_token: ${SPOTIFY_TOKEN_EXPR}`);
  if (plugins.includes("steam")) lines.push(`steam_token: ${STEAM_TOKEN_EXPR}`);
  if (state.dry_run !== undefined) {
    lines.push(`dry_run: ${state.dry_run}`);
  }
  if (state.format !== CONFIG_FORMAT_DEFAULT) {
    lines.push(`format: ${state.format}`);
  }
  if (typeof state.theme === "string" && state.theme !== CONFIG_THEME_DEFAULT) {
    lines.push(`theme: ${state.theme}`);
  }

  return lines;
}

function renderThemeYaml(theme: PreviewTheme): string {
  if (typeof theme === "string") {
    return `theme: ${theme}`;
  }
  const roles = theme.custom;
  const lines = [
    "theme:",
    "  custom:",
    `    bg: ${yamlScalar(roles.bg)}`,
    `    card: ${yamlScalar(roles.card)}`,
    `    text: ${yamlScalar(roles.text)}`,
    `    muted: ${yamlScalar(roles.muted)}`,
    `    accent: ${yamlScalar(roles.accent)}`,
    `    border: ${yamlScalar(roles.border)}`,
  ];
  if (roles.pair !== undefined) {
    lines.push(`    pair: ${yamlScalar(roles.pair)}`);
  }
  return lines.join("\n");
}

function renderConfigYml(
  state: ExportWorkflowState,
  outputDir: string,
  packLines: readonly string[],
): string {
  const globals: string[] = [
    `version: ${CONFIG_VERSION}`,
    `format: ${state.format}`,
    renderThemeYaml(state.theme),
    `output_pair: ${state.output_pair}`,
    `animated: ${state.animated ?? CONFIG_ANIMATED_DEFAULT}`,
    `timezone: ${yamlScalar(state.timezone?.trim() || CONFIG_TIMEZONE_DEFAULT)}`,
    `output_dir: ${yamlScalar(outputDir)}`,
  ];

  return `${[...globals, ...packLines].join("\n")}\n`;
}

function renderWidgetBlocks(
  plugin: PluginId,
  widgets: ExportWorkflowWidgets,
  widgetIds: readonly (keyof ExportWorkflowWidgets)[],
): string[] {
  const lines: string[] = [];
  for (const id of widgetIds) {
    if (plugin === "github" && id === "demo" && widgets.demo !== undefined) {
      lines.push(...renderDemoBlock(widgets.demo));
    }
    if (plugin === "github" && id === "stats" && widgets.stats !== undefined) {
      lines.push(...renderStatsBlock(widgets.stats));
    }
    if (
      plugin === "github" &&
      id === "languages" &&
      widgets.languages !== undefined
    ) {
      lines.push(...renderLanguagesBlock(widgets.languages));
    }
    if (plugin === "github" && id === "repo" && widgets.repo !== undefined) {
      lines.push(...renderRepoBlock(widgets.repo));
    }
    if (
      plugin === "wakatime" &&
      id === "coding" &&
      widgets.coding !== undefined
    ) {
      lines.push(...renderCodingBlock(widgets.coding));
    }
    if (plugin === "rss" && id === "feed" && widgets.feed !== undefined) {
      lines.push(...renderFeedBlock(widgets.feed));
    }
    if (plugin === "http" && id === "json" && widgets.json !== undefined) {
      lines.push(...renderJsonBlock(widgets.json));
    }
    if (plugin === "http" && id === "chips" && widgets.chips !== undefined) {
      lines.push(...renderChipsBlock(widgets.chips));
    }
  }
  return lines;
}

export function githubUser(user: string): string | undefined {
  const trimmed = user.trim();
  if (
    !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(trimmed) ||
    containsGithubCredential(trimmed)
  ) {
    return undefined;
  }
  return trimmed;
}

function resolveOutputAction(
  value: ExportOutputAction | undefined,
  format: PreviewOutputFormat,
): ExportOutputAction {
  if (value === "gist" && format !== "svg") return "none";
  if (
    value !== undefined &&
    (EXPORT_OUTPUT_ACTIONS as readonly string[]).includes(value)
  ) {
    return value;
  }
  return OUTPUT_ACTION_DEFAULT;
}

function resolvePlugin(plugin: PluginId | undefined): PluginId {
  const result = PluginIdSchema.safeParse(plugin);
  return result.success ? result.data : "github";
}

function isCustomWidget(id: WidgetId): id is (typeof CUSTOM_WIDGETS)[number] {
  return CUSTOM_WIDGET_IDS.has(id);
}

/** The board has no implicit repository-owner fallback or sample substitution. */
export function validProviderIdentifier({
  plugin,
  user,
  package: packageName,
}: DashboardSource): boolean {
  if (plugin in ACCOUNT_SOURCES)
    return (
      !!user &&
      ACCOUNT_SOURCES[plugin as keyof typeof ACCOUNT_SOURCES].normalize(
        user,
      ) === user
    );
  if (plugin in PACKAGE_SOURCES)
    return (
      !!packageName &&
      PACKAGE_SOURCES[plugin as keyof typeof PACKAGE_SOURCES].normalize(
        packageName,
      ) === packageName
    );
  return true;
}

function packConfigLines(
  state: ExportWorkflowState,
  plugin: PluginId,
): string[] {
  if (plugin in PACKAGE_SOURCES) {
    const source = PACKAGE_SOURCES[plugin as keyof typeof PACKAGE_SOURCES];
    const name = source.normalize(state.package?.trim() ?? "");
    const selected =
      name && !containsGithubCredential(name) ? name : source.sample;
    return [`    package: ${quoteDouble(selected)}`];
  }
  if (plugin in ACCOUNT_SOURCES) {
    const source = ACCOUNT_SOURCES[plugin as keyof typeof ACCOUNT_SOURCES];
    const user = source.normalize(state.user.trim());
    const selected =
      user && !containsGithubCredential(user) ? user : source.sample;
    // Even a numeric Steam ID is a string. Never let YAML round or coerce it.
    return [`    user: ${quoteDouble(selected)}`];
  }
  return [];
}

function defaultEnabledForPlugin(
  state: ExportWorkflowState,
  plugin: PluginId,
): readonly string[] {
  if (plugin === "github") {
    return GITHUB_PACK_DEFAULT_WIDGETS;
  }
  if (plugin === "wakatime") {
    return ["coding"];
  }
  if (plugin === "rss") {
    return ["feed"];
  }
  if (plugin === "http") return ["chips"];
  const config = parseConfig({
    yaml: [
      "version: 1",
      "plugins:",
      `  ${plugin}: ${packConfigLines(state, plugin).length === 0 ? "{}" : ""}`,
      ...packConfigLines(state, plugin),
    ].join("\n"),
  });
  return Object.keys(config.plugins[plugin]?.widgets ?? {});
}

function resolveSelection(
  state: ExportWorkflowState,
  plugin: PluginId,
): readonly WidgetId[] {
  const allowed = registeredWidgetsForPack(plugin);
  const present = allowed.filter(
    (id) =>
      (isCustomWidget(id) || id === "top-repos") &&
      (state.widgets?.[id] !== undefined || state.options?.[id] !== undefined),
  );
  const requested =
    state.enabled ??
    (present.length > 0 ? present : defaultEnabledForPlugin(state, plugin));
  return allowed.filter((id) => requested.includes(id));
}

function resolveWidgets(
  state: ExportWorkflowState,
  enabled: readonly WidgetId[],
  companionFeedUrl: string | undefined,
): ExportWorkflowWidgets {
  const source: ExportWorkflowWidgets = {
    ...(state.options?.demo !== undefined ? { demo: state.options.demo } : {}),
    ...(state.options?.stats !== undefined
      ? { stats: state.options.stats }
      : {}),
    ...(state.options?.languages !== undefined
      ? { languages: state.options.languages }
      : {}),
    ...(state.options?.repo !== undefined ? { repo: state.options.repo } : {}),
    ...(state.options?.coding !== undefined
      ? { coding: state.options.coding }
      : {}),
    ...(state.options?.feed !== undefined ? { feed: state.options.feed } : {}),
    ...(state.options?.json !== undefined ? { json: state.options.json } : {}),
    ...(state.options?.chips !== undefined
      ? { chips: state.options.chips }
      : {}),
    ...state.widgets,
  };

  const out: ExportWorkflowWidgets = {};
  for (const id of enabled) {
    if (id === "demo") {
      out.demo = mergeDemo(source.demo);
    } else if (id === "stats") {
      out.stats = mergeStats(source.stats);
    } else if (id === "languages") {
      out.languages = mergeLanguages(source.languages);
    } else if (id === "repo") {
      const repo = mergeRepo(source.repo);
      if (repo !== undefined) {
        out.repo = repo;
      }
    } else if (id === "coding") {
      out.coding = mergeCoding(source.coding);
    } else if (id === "feed") {
      out.feed = mergeFeed(
        companionFeedUrl === undefined
          ? source.feed
          : { url: companionFeedUrl },
      );
    } else if (id === "json") {
      const json = mergeJson(source.json);
      if (json !== undefined) {
        out.json = json;
      }
    } else if (id === "chips") {
      out.chips = mergeChips(source.chips);
    }
  }
  return out;
}

function mergeDemo(
  options: PreviewDemoOptions | undefined,
): PreviewDemoOptions {
  const out: PreviewDemoOptions = {
    text: options?.text ?? DEMO_OPTION_DEFAULTS.text,
    animate: options?.animate ?? DEMO_OPTION_DEFAULTS.animate,
  };
  if (options?.subtitle !== undefined) {
    out.subtitle = options.subtitle;
  }
  return out;
}

function mergeStats(
  options: PreviewStatsOptions | undefined,
): PreviewStatsOptions {
  const include = options?.include
    ? options.include.filter(isPreviewStatsIncludeToken)
    : [...STATS_OPTION_DEFAULTS.include];
  return {
    filename: options?.filename ?? STATS_OPTION_DEFAULTS.filename,
    include,
    hide_rank: options?.hide_rank ?? STATS_OPTION_DEFAULTS.hide_rank,
    avatar: options?.avatar ?? STATS_OPTION_DEFAULTS.avatar,
    animate: options?.animate ?? STATS_OPTION_DEFAULTS.animate,
    include_private:
      options?.include_private ?? STATS_OPTION_DEFAULTS.include_private,
    include_forks:
      options?.include_forks ?? STATS_OPTION_DEFAULTS.include_forks,
    include_archived:
      options?.include_archived ?? STATS_OPTION_DEFAULTS.include_archived,
  };
}

function mergeLanguages(
  options: PreviewLanguagesOptions | undefined,
): PreviewLanguagesOptions {
  const limitRaw = options?.limit ?? LANGUAGES_OPTION_DEFAULTS.limit;
  const limit = Math.min(
    LANGUAGES_LIMIT_MAX,
    Math.max(LANGUAGES_LIMIT_MIN, Math.trunc(limitRaw)),
  );
  return {
    filename: options?.filename ?? LANGUAGES_OPTION_DEFAULTS.filename,
    limit,
    min_pct: options?.min_pct ?? LANGUAGES_OPTION_DEFAULTS.min_pct,
    exclude: options?.exclude
      ? [...options.exclude]
      : [...LANGUAGES_OPTION_DEFAULTS.exclude],
    animate: options?.animate ?? LANGUAGES_OPTION_DEFAULTS.animate,
    include_private:
      options?.include_private ?? LANGUAGES_OPTION_DEFAULTS.include_private,
    include_forks:
      options?.include_forks ?? LANGUAGES_OPTION_DEFAULTS.include_forks,
    include_archived:
      options?.include_archived ?? LANGUAGES_OPTION_DEFAULTS.include_archived,
  };
}

function mergeRepo(
  options: PreviewRepoOptions | undefined,
): PreviewRepoOptions | undefined {
  const repo = options?.repo?.trim() ?? "";
  if (repo === "") {
    return undefined;
  }
  const include = options?.include
    ? options.include.filter(isPreviewRepoIncludeToken)
    : [...REPO_OPTION_DEFAULTS.include];
  return {
    filename: options?.filename ?? REPO_OPTION_DEFAULTS.filename,
    repo,
    include,
    avatar: options?.avatar ?? REPO_OPTION_DEFAULTS.avatar,
    animate: options?.animate ?? REPO_OPTION_DEFAULTS.animate,
  };
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === "https:" &&
      parsed.username === "" &&
      parsed.password === ""
    );
  } catch {
    return false;
  }
}

function mergeCoding(
  options: PreviewCodingOptions | undefined,
): PreviewCodingOptions {
  const include = options?.include
    ? options.include.filter(isPreviewCodingIncludeToken)
    : [...CODING_OPTION_DEFAULTS.include];
  const range =
    options?.range !== undefined && isPreviewCodingRange(options.range)
      ? options.range
      : CODING_OPTION_DEFAULTS.range;
  const domain = options?.api_domain?.trim() ?? "";
  const api_domain =
    domain !== "" && !isForbiddenApiDomain(domain)
      ? domain
      : CODING_OPTION_DEFAULTS.api_domain;
  return {
    filename: options?.filename ?? CODING_OPTION_DEFAULTS.filename,
    range,
    include: include.length > 0 ? include : [...CODING_OPTION_DEFAULTS.include],
    limit: clampInt(
      options?.limit ?? CODING_OPTION_DEFAULTS.limit,
      CODING_LIMIT_MIN,
      CODING_LIMIT_MAX,
    ),
    api_domain,
    animate: options?.animate ?? CODING_OPTION_DEFAULTS.animate,
  };
}

function mergeFeed(
  options: PreviewFeedOptions | undefined,
): PreviewFeedOptions {
  const url = pickPublicHttpsUrl(options?.url) ?? EXPORT_FEED_SAMPLE_URL;
  return {
    filename: options?.filename ?? FEED_FILENAME_DEFAULT,
    url,
    limit: clampInt(
      options?.limit ?? FEED_LIMIT_DEFAULT,
      FEED_LIMIT_MIN,
      FEED_LIMIT_MAX,
    ),
    animate: options?.animate ?? FEED_ANIMATE_DEFAULT,
  };
}

function mergeJson(
  options: PreviewJsonOptions | undefined,
): PreviewJsonOptions | undefined {
  const raw = options?.url?.trim() ?? "";
  const url = isSafeHttpsUrl(raw) ? raw : EXPORT_JSON_SAMPLE_URL;
  if (!isSafeHttpsUrl(url)) {
    return undefined;
  }
  return {
    filename: options?.filename ?? JSON_OPTION_DEFAULTS.filename,
    url,
    jmespath: options?.jmespath ?? JSON_OPTION_DEFAULTS.jmespath,
    timeout_ms: clampInt(
      options?.timeout_ms ?? JSON_OPTION_DEFAULTS.timeout_ms,
      JSON_TIMEOUT_MS_MIN,
      JSON_TIMEOUT_MS_MAX,
    ),
    animate: options?.animate ?? JSON_OPTION_DEFAULTS.animate,
  };
}

function mergeChips(
  options: PreviewChipsOptions | undefined,
): PreviewChipsOptions {
  const types = options?.types
    ? options.types.filter(isPreviewChipType)
    : [...CHIPS_TYPES_DEFAULT];
  const preset =
    options?.preset !== undefined && isPreviewChipPreset(options.preset)
      ? options.preset
      : CHIPS_PRESET_DEFAULT;
  const out: PreviewChipsOptions = {
    filename: options?.filename ?? CHIPS_OPTION_DEFAULTS.filename,
    preset,
    types: types.length > 0 ? types : [...CHIPS_TYPES_DEFAULT],
    workflow: options?.workflow ?? CHIPS_OPTION_DEFAULTS.workflow,
    timeout_ms: clampInt(
      options?.timeout_ms ?? CHIPS_OPTION_DEFAULTS.timeout_ms,
      JSON_TIMEOUT_MS_MIN,
      JSON_TIMEOUT_MS_MAX,
    ),
    animate: options?.animate ?? CHIPS_OPTION_DEFAULTS.animate,
  };
  if (options?.package !== undefined) {
    out.package = options.package;
  }
  if (options?.repo !== undefined) {
    out.repo = options.repo;
  }
  return out;
}

function renderDemoBlock(options: PreviewDemoOptions): string[] {
  const lines = [
    "      demo:",
    `        text: ${yamlScalar(options.text ?? DEMO_OPTION_DEFAULTS.text)}`,
  ];
  if (options.subtitle !== undefined) {
    lines.push(`        subtitle: ${yamlScalar(options.subtitle)}`);
  }
  lines.push(
    `        animate: ${options.animate ?? DEMO_OPTION_DEFAULTS.animate}`,
  );
  return lines;
}

function renderStatsBlock(options: PreviewStatsOptions): string[] {
  const include = options.include ?? STATS_OPTION_DEFAULTS.include;
  return [
    "      stats:",
    `        filename: ${yamlScalar(options.filename ?? STATS_OPTION_DEFAULTS.filename)}`,
    `        include: ${yamlFlowSeq(include)}`,
    `        hide_rank: ${options.hide_rank ?? STATS_OPTION_DEFAULTS.hide_rank}`,
    `        avatar: ${options.avatar ?? STATS_OPTION_DEFAULTS.avatar}`,
    `        animate: ${options.animate ?? STATS_OPTION_DEFAULTS.animate}`,
    `        include_private: ${options.include_private ?? STATS_OPTION_DEFAULTS.include_private}`,
    `        include_forks: ${options.include_forks ?? STATS_OPTION_DEFAULTS.include_forks}`,
    `        include_archived: ${options.include_archived ?? STATS_OPTION_DEFAULTS.include_archived}`,
  ];
}

function renderLanguagesBlock(options: PreviewLanguagesOptions): string[] {
  const exclude = options.exclude ?? LANGUAGES_OPTION_DEFAULTS.exclude;
  return [
    "      languages:",
    `        filename: ${yamlScalar(options.filename ?? LANGUAGES_OPTION_DEFAULTS.filename)}`,
    `        limit: ${options.limit ?? LANGUAGES_OPTION_DEFAULTS.limit}`,
    `        min_pct: ${options.min_pct ?? LANGUAGES_OPTION_DEFAULTS.min_pct}`,
    `        exclude: ${yamlFlowSeq(exclude)}`,
    `        animate: ${options.animate ?? LANGUAGES_OPTION_DEFAULTS.animate}`,
    `        include_private: ${options.include_private ?? LANGUAGES_OPTION_DEFAULTS.include_private}`,
    `        include_forks: ${options.include_forks ?? LANGUAGES_OPTION_DEFAULTS.include_forks}`,
    `        include_archived: ${options.include_archived ?? LANGUAGES_OPTION_DEFAULTS.include_archived}`,
  ];
}

function renderRepoBlock(options: PreviewRepoOptions): string[] {
  const include = options.include ?? REPO_OPTION_DEFAULTS.include;
  return [
    "      repo:",
    `        filename: ${yamlScalar(options.filename ?? REPO_OPTION_DEFAULTS.filename)}`,
    `        repo: ${yamlScalar(options.repo ?? "")}`,
    `        include: ${yamlFlowSeq(include)}`,
    `        avatar: ${options.avatar ?? REPO_OPTION_DEFAULTS.avatar}`,
    `        animate: ${options.animate ?? REPO_OPTION_DEFAULTS.animate}`,
  ];
}

function renderCodingBlock(options: PreviewCodingOptions): string[] {
  const include = options.include ?? CODING_OPTION_DEFAULTS.include;
  return [
    "      coding:",
    `        filename: ${yamlScalar(options.filename ?? CODING_OPTION_DEFAULTS.filename)}`,
    `        range: ${options.range ?? CODING_OPTION_DEFAULTS.range}`,
    `        include: ${yamlFlowSeq(include)}`,
    `        limit: ${options.limit ?? CODING_OPTION_DEFAULTS.limit}`,
    `        api_domain: ${yamlScalar(options.api_domain ?? CODING_OPTION_DEFAULTS.api_domain)}`,
    `        animate: ${options.animate ?? CODING_OPTION_DEFAULTS.animate}`,
  ];
}

function renderFeedBlock(options: PreviewFeedOptions): string[] {
  return [
    "      feed:",
    `        filename: ${yamlScalar(options.filename ?? FEED_FILENAME_DEFAULT)}`,
    `        url: ${yamlScalar(options.url ?? EXPORT_FEED_SAMPLE_URL)}`,
    `        limit: ${options.limit ?? FEED_LIMIT_DEFAULT}`,
    `        animate: ${options.animate ?? FEED_ANIMATE_DEFAULT}`,
  ];
}

function renderJsonBlock(options: PreviewJsonOptions): string[] {
  return [
    "      json:",
    `        filename: ${yamlScalar(options.filename ?? JSON_OPTION_DEFAULTS.filename)}`,
    `        url: ${yamlScalar(options.url ?? EXPORT_JSON_SAMPLE_URL)}`,
    `        jmespath: ${yamlScalar(options.jmespath ?? JSON_OPTION_DEFAULTS.jmespath)}`,
    `        timeout_ms: ${options.timeout_ms ?? JSON_OPTION_DEFAULTS.timeout_ms}`,
    `        animate: ${options.animate ?? JSON_OPTION_DEFAULTS.animate}`,
  ];
}

function renderChipsBlock(options: PreviewChipsOptions): string[] {
  const types = options.types ?? CHIPS_TYPES_DEFAULT;
  const lines = [
    "      chips:",
    `        filename: ${yamlScalar(options.filename ?? CHIPS_OPTION_DEFAULTS.filename)}`,
    `        preset: ${options.preset ?? CHIPS_PRESET_DEFAULT}`,
    `        types: ${yamlFlowSeq(types)}`,
  ];
  if (options.package !== undefined) {
    lines.push(`        package: ${yamlScalar(options.package)}`);
  }
  if (options.repo !== undefined) {
    lines.push(`        repo: ${yamlScalar(options.repo)}`);
  }
  lines.push(
    `        workflow: ${yamlScalar(options.workflow ?? CHIPS_OPTION_DEFAULTS.workflow)}`,
    `        timeout_ms: ${options.timeout_ms ?? CHIPS_OPTION_DEFAULTS.timeout_ms}`,
    `        animate: ${options.animate ?? CHIPS_OPTION_DEFAULTS.animate}`,
  );
  return lines;
}

function yamlFlowSeq(items: readonly string[]): string {
  return `[${items.map((item) => yamlScalar(item)).join(", ")}]`;
}

function yamlScalar(value: string): string {
  if (value === "" || needsYamlQuotes(value)) {
    return quoteDouble(value);
  }
  return value;
}

function needsYamlQuotes(value: string): boolean {
  return (
    Number.isFinite(Number(value)) ||
    /[\r\n\t]/.test(value) ||
    /[:#{}[\],&*!|>'"%@`]/.test(value) ||
    /^(?:true|false|null|yes|no|on|off)$/i.test(value) ||
    /^[\s-]/.test(value) ||
    /\s$/.test(value)
  );
}

function quoteDouble(value: string): string {
  return JSON.stringify(value);
}
