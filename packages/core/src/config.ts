import { BlueskyWidgetsConfigSchema } from "./catalog/bluesky.ts";
import { CodeforcesWidgetsConfigSchema } from "./catalog/codeforces.ts";
import { CodewarsWidgetsConfigSchema } from "./catalog/codewars.ts";
import { CratesWidgetsConfigSchema } from "./catalog/crates.ts";
import { DevtoWidgetsConfigSchema } from "./catalog/devto.ts";
import { HackernewsWidgetsConfigSchema } from "./catalog/hackernews.ts";
import { LobstersWidgetsConfigSchema } from "./catalog/lobsters.ts";
import { NpmWidgetsConfigSchema } from "./catalog/npm.ts";
import { PypiWidgetsConfigSchema } from "./catalog/pypi.ts";
import { RedditWidgetsConfigSchema } from "./catalog/reddit.ts";
import {
  type ActionInputs,
  CHESS_PACK_DEFAULT_WIDGETS,
  type ChessWidgetsConfig,
  CONFIG_DEFAULTS,
  CONFIG_VERSION_DEFAULT,
  CodingOptionsSchema,
  type Config,
  ConfigSchema,
  DEMO_OPTION_DEFAULTS,
  dedupePreserveOrder,
  GITHUB_PACK_DEFAULT_WIDGETS,
  type GithubWidgetsConfig,
  LANGUAGES_OPTION_DEFAULTS,
  LanguagesOptionsSchema,
  LEETCODE_PACK_DEFAULT_WIDGETS,
  type LeetcodeWidgetsConfig,
  NowPlayingOptionsSchema,
  PlayerOptionsSchema,
  RatingsOptionsSchema,
  SolvedOptionsSchema,
  SPOTIFY_PACK_DEFAULT_WIDGETS,
  type SpotifyWidgetsConfig,
  STATS_OPTION_DEFAULTS,
  STEAM_PACK_DEFAULT_WIDGETS,
  StatsOptionsSchema,
  type SteamWidgetsConfig,
  type WakatimeWidgetsConfig,
} from "./types.js";

/** Serialize the editor's repeatable settings without leaking internal scheduling fields. */
export function configDocument(config: Config) {
  if (!config.dashboard) return config;
  const { plugins: _, ...document } = config;
  return document;
}

export {
  CONFIG_DEFAULTS,
  DEMO_OPTION_DEFAULTS,
  GITHUB_PACK_DEFAULT_WIDGETS,
  LANGUAGES_OPTION_DEFAULTS,
  STATS_OPTION_DEFAULTS,
};

/** Thin Action keys that overlay yaml / pack defaults when provided. */
export type ConfigOverrides = Pick<
  ActionInputs,
  "format" | "theme" | "output_pair" | "animated" | "timezone"
>;

/** Default committed `.github/profile-bits.yml` (plan yaml shape). */
export const DEFAULT_YAML = `version: 1
format: svg
theme: dark
output_pair: false
animated: false
timezone: UTC
output_dir: profile-bits
plugins:
  github:
    widgets:
      stats:
        filename: stats
        include: [followers, repos, stars]
        hide_rank: true
        avatar: true
        animate: false
        include_private: false
        include_forks: false
        include_archived: false
      languages:
        filename: languages
        limit: 8
        min_pct: 1
        exclude: []
        animate: false
        include_private: false
        include_forks: false
        include_archived: false
`;

/** JS object matching {@link DEFAULT_YAML}. */
export const DEFAULT_YAML_OBJECT = {
  ...CONFIG_DEFAULTS,
  plugins: {
    github: {
      widgets: {
        stats: { ...STATS_OPTION_DEFAULTS },
        languages: { ...LANGUAGES_OPTION_DEFAULTS },
      },
    },
  },
};

export function githubPackDefaultWidgets(): GithubWidgetsConfig {
  return {
    stats: StatsOptionsSchema.parse({}),
    languages: LanguagesOptionsSchema.parse({}),
  };
}

export function widgetListSpecified(
  widgets: GithubWidgetsConfig | undefined,
): boolean {
  if (widgets === undefined) {
    return false;
  }
  return Object.values(widgets).some((value) => value !== undefined);
}

/** Enable `stats` + `languages` when github is on and no widget list is set. */
export function applyGithubPackDefaults(config: Config): Config {
  const github = config.plugins.github;
  if (github === undefined || widgetListSpecified(github.widgets)) {
    return config;
  }
  return {
    ...config,
    plugins: {
      ...config.plugins,
      github: {
        ...github,
        widgets: githubPackDefaultWidgets(),
      },
    },
  };
}

/** Enable `coding` when wakatime is on and no widget list is set. */
export function wakatimePackDefaultWidgets(): WakatimeWidgetsConfig {
  return {
    coding: CodingOptionsSchema.parse({}),
  };
}

export function wakatimeWidgetListSpecified(
  widgets: WakatimeWidgetsConfig | undefined,
): boolean {
  if (widgets === undefined) {
    return false;
  }
  return Object.values(widgets).some((value) => value !== undefined);
}

export function applyWakatimePackDefaults(config: Config): Config {
  const wakatime = config.plugins.wakatime;
  if (wakatime === undefined || wakatimeWidgetListSpecified(wakatime.widgets)) {
    return normalizeWakatimeIncludes(config);
  }
  return normalizeWakatimeIncludes({
    ...config,
    plugins: {
      ...config.plugins,
      wakatime: {
        ...wakatime,
        widgets: wakatimePackDefaultWidgets(),
      },
    },
  });
}

function normalizeWakatimeIncludes(config: Config): Config {
  const coding = config.plugins.wakatime?.widgets?.coding;
  if (coding === undefined) {
    return config;
  }
  const include = dedupePreserveOrder(coding.include);
  if (include.length === coding.include.length) {
    return config;
  }
  const wakatime = config.plugins.wakatime;
  if (wakatime === undefined) {
    return config;
  }
  return {
    ...config,
    plugins: {
      ...config.plugins,
      wakatime: {
        ...wakatime,
        widgets: {
          ...wakatime.widgets,
          coding: { ...coding, include },
        },
      },
    },
  };
}

function unexpectedPackWidget(widgetId: never): never {
  throw new Error(`Unexpected pack default widget: ${String(widgetId)}`);
}

function widgetEntriesSpecified(widgets: object | undefined): boolean {
  if (widgets === undefined) {
    return false;
  }
  return Object.values(widgets).some((value) => value !== undefined);
}

export function spotifyPackDefaultWidgets(): SpotifyWidgetsConfig {
  const widgets: SpotifyWidgetsConfig = {};
  for (const widgetId of SPOTIFY_PACK_DEFAULT_WIDGETS) {
    switch (widgetId) {
      case "now-playing":
        widgets[widgetId] = NowPlayingOptionsSchema.parse({});
        break;
      default:
        unexpectedPackWidget(widgetId);
    }
  }
  return widgets;
}

export function spotifyWidgetListSpecified(
  widgets: SpotifyWidgetsConfig | undefined,
): boolean {
  return widgetEntriesSpecified(widgets);
}

/** Enable `now-playing` when spotify is on and no widget list is set. */
export function applySpotifyPackDefaults(config: Config): Config {
  const spotify = config.plugins.spotify;
  if (spotify === undefined || spotifyWidgetListSpecified(spotify.widgets)) {
    return config;
  }
  return {
    ...config,
    plugins: {
      ...config.plugins,
      spotify: {
        ...spotify,
        widgets: spotifyPackDefaultWidgets(),
      },
    },
  };
}

export function leetcodePackDefaultWidgets(): LeetcodeWidgetsConfig {
  const widgets: LeetcodeWidgetsConfig = {};
  for (const widgetId of LEETCODE_PACK_DEFAULT_WIDGETS) {
    switch (widgetId) {
      case "solved":
        widgets[widgetId] = SolvedOptionsSchema.parse({});
        break;
      default:
        unexpectedPackWidget(widgetId);
    }
  }
  return widgets;
}

export function leetcodeWidgetListSpecified(
  widgets: LeetcodeWidgetsConfig | undefined,
): boolean {
  return widgetEntriesSpecified(widgets);
}

/** Enable `solved` when leetcode is on and no widget list is set. */
export function applyLeetcodePackDefaults(config: Config): Config {
  const leetcode = config.plugins.leetcode;
  if (leetcode === undefined || leetcodeWidgetListSpecified(leetcode.widgets)) {
    return config;
  }
  return {
    ...config,
    plugins: {
      ...config.plugins,
      leetcode: {
        ...leetcode,
        widgets: leetcodePackDefaultWidgets(),
      },
    },
  };
}

export function chessPackDefaultWidgets(): ChessWidgetsConfig {
  const widgets: ChessWidgetsConfig = {};
  for (const widgetId of CHESS_PACK_DEFAULT_WIDGETS) {
    switch (widgetId) {
      case "ratings":
        widgets[widgetId] = RatingsOptionsSchema.parse({});
        break;
      default:
        unexpectedPackWidget(widgetId);
    }
  }
  return widgets;
}

export function chessWidgetListSpecified(
  widgets: ChessWidgetsConfig | undefined,
): boolean {
  return widgetEntriesSpecified(widgets);
}

/** Enable `ratings` when chess is on and no widget list is set. */
export function applyChessPackDefaults(config: Config): Config {
  const chess = config.plugins.chess;
  if (chess === undefined || chessWidgetListSpecified(chess.widgets)) {
    return config;
  }
  return {
    ...config,
    plugins: {
      ...config.plugins,
      chess: {
        ...chess,
        widgets: chessPackDefaultWidgets(),
      },
    },
  };
}

export function steamPackDefaultWidgets(): SteamWidgetsConfig {
  const widgets: SteamWidgetsConfig = {};
  for (const widgetId of STEAM_PACK_DEFAULT_WIDGETS) {
    switch (widgetId) {
      case "player":
        widgets[widgetId] = PlayerOptionsSchema.parse({});
        break;
      default:
        unexpectedPackWidget(widgetId);
    }
  }
  return widgets;
}

export function steamWidgetListSpecified(
  widgets: SteamWidgetsConfig | undefined,
): boolean {
  return widgetEntriesSpecified(widgets);
}

/** Enable `player` when steam is on and no widget list is set. */
export function applySteamPackDefaults(config: Config): Config {
  const steam = config.plugins.steam;
  if (steam === undefined || steamWidgetListSpecified(steam.widgets)) {
    return config;
  }
  return {
    ...config,
    plugins: {
      ...config.plugins,
      steam: {
        ...steam,
        widgets: steamPackDefaultWidgets(),
      },
    },
  };
}

/** Fill the default widget when a public pack is on and its widget map is empty. */
export function applyCatalogPackDefaults(config: Config): Config {
  const plugins = { ...config.plugins };
  const hackernews = plugins.hackernews;
  if (hackernews !== undefined && !widgetEntriesSpecified(hackernews.widgets)) {
    plugins.hackernews = {
      ...hackernews,
      widgets: HackernewsWidgetsConfigSchema.parse({ "hn-karma": {} }),
    };
  }
  const codewars = plugins.codewars;
  if (codewars !== undefined && !widgetEntriesSpecified(codewars.widgets)) {
    plugins.codewars = {
      ...codewars,
      widgets: CodewarsWidgetsConfigSchema.parse({ "codewars-honor": {} }),
    };
  }
  const lobsters = plugins.lobsters;
  if (lobsters !== undefined && !widgetEntriesSpecified(lobsters.widgets)) {
    plugins.lobsters = {
      ...lobsters,
      widgets: LobstersWidgetsConfigSchema.parse({ "lobsters-karma": {} }),
    };
  }
  const crates = plugins.crates;
  if (crates !== undefined && !widgetEntriesSpecified(crates.widgets)) {
    plugins.crates = {
      ...crates,
      widgets: CratesWidgetsConfigSchema.parse({ "crates-downloads": {} }),
    };
  }
  const reddit = plugins.reddit;
  if (reddit !== undefined && !widgetEntriesSpecified(reddit.widgets)) {
    plugins.reddit = {
      ...reddit,
      widgets: RedditWidgetsConfigSchema.parse({ "reddit-karma": {} }),
    };
  }
  const npm = plugins.npm;
  if (npm !== undefined && !widgetEntriesSpecified(npm.widgets)) {
    plugins.npm = {
      ...npm,
      widgets: NpmWidgetsConfigSchema.parse({ "npm-downloads": {} }),
    };
  }
  const pypi = plugins.pypi;
  if (pypi !== undefined && !widgetEntriesSpecified(pypi.widgets)) {
    plugins.pypi = {
      ...pypi,
      widgets: PypiWidgetsConfigSchema.parse({ "pypi-downloads": {} }),
    };
  }
  const bluesky = plugins.bluesky;
  if (bluesky !== undefined && !widgetEntriesSpecified(bluesky.widgets)) {
    plugins.bluesky = {
      ...bluesky,
      widgets: BlueskyWidgetsConfigSchema.parse({ "bsky-profile": {} }),
    };
  }
  const devto = plugins.devto;
  if (devto !== undefined && !widgetEntriesSpecified(devto.widgets)) {
    plugins.devto = {
      ...devto,
      widgets: DevtoWidgetsConfigSchema.parse({ "devto-articles": {} }),
    };
  }
  const codeforces = plugins.codeforces;
  if (codeforces !== undefined && !widgetEntriesSpecified(codeforces.widgets)) {
    plugins.codeforces = {
      ...codeforces,
      widgets: CodeforcesWidgetsConfigSchema.parse({ "codeforces-rating": {} }),
    };
  }
  return { ...config, plugins };
}

export function applyActionOverrides(
  config: Config,
  overrides: ConfigOverrides = {},
): Config {
  return {
    ...config,
    ...(overrides.format !== undefined ? { format: overrides.format } : {}),
    ...(overrides.theme !== undefined ? { theme: overrides.theme } : {}),
    ...(overrides.output_pair !== undefined
      ? { output_pair: overrides.output_pair }
      : {}),
    ...(overrides.animated !== undefined
      ? { animated: overrides.animated }
      : {}),
    ...(overrides.timezone !== undefined
      ? { timezone: overrides.timezone }
      : {}),
  };
}

/** Pack defaults when `plugin_github` is true and the config file is absent. */
export function createGithubPackDefaultConfig(): Config {
  return applyGithubPackDefaults(
    ConfigSchema.parse({
      version: CONFIG_VERSION_DEFAULT,
      plugins: { github: {} },
    }),
  );
}

/** No github widgets (`plugin_github` false / omitted and no config file). */
export function createEmptyPluginsConfig(): Config {
  return ConfigSchema.parse({
    version: CONFIG_VERSION_DEFAULT,
    plugins: {},
  });
}

export const DEFAULT_CONFIG: Config = ConfigSchema.parse(DEFAULT_YAML_OBJECT);
