import {
  applyPolarityFilename,
  checkOutputPath,
  findWidgetOutputPathConflict,
} from "./output-plan.js";
import { type ThemeMember, themeMembersFor } from "./themes-for.js";
import {
  CARD_SIZE,
  type Config,
  type DashboardCard,
  DashboardSchema,
  type DashboardSource,
  GithubRepoFullNameSchema,
  PluginsConfigSchema,
} from "./types.js";

export type DashboardFile = {
  filename: string;
  width: number;
  height: number;
  polarity: ThemeMember["polarity"];
};
export const GRID_GAP = 8;
const stepX = (CARD_SIZE.width + GRID_GAP) / 2;
const stepY = CARD_SIZE.height + GRID_GAP;
export function cardFrame(card: Pick<DashboardCard, "x" | "y" | "w" | "h">) {
  return {
    x: card.x * stepX,
    y: card.y * stepY,
    width: card.w * stepX - GRID_GAP,
    height: card.h * stepY - GRID_GAP,
  };
}

function assertBinding(source: DashboardSource, card: DashboardCard) {
  const { plugin, user, repo, url } = source;
  const { widget } = card;
  const kinds: (keyof DashboardSource)[] =
    plugin === "github"
      ? widget === "repo"
        ? ["repo"]
        : widget === "demo"
          ? []
          : ["user"]
      : plugin === "http" && widget === "chips"
        ? ["repo", "package"]
        : plugin === "http" || plugin === "rss"
          ? ["url"]
          : plugin === "spotify" || plugin === "wakatime"
            ? []
            : ["npm", "pypi", "crates"].includes(plugin)
              ? ["package"]
              : ["user"];
  for (const key of ["repo", "user", "package", "url"] as const) {
    if (source[key] !== undefined && !kinds.includes(key))
      throw new Error("Unexpected source field " + key);
    if (kinds.includes(key) && widget !== "chips" && !source[key])
      throw new Error("Missing " + key + " for " + widget);
  }
  if (
    user &&
    plugin === "github" &&
    !/^[a-z0-9](?:[a-z0-9]|-(?=[a-z0-9])){0,38}$/i.test(user)
  )
    throw new Error("Invalid GitHub login");
  if (user?.includes("/")) throw new Error("Invalid provider account");
  if (repo && !GithubRepoFullNameSchema.safeParse(repo).success)
    throw new Error("Invalid repository");
  if (url && !url.startsWith("https://")) throw new Error("HTTPS required");
  if (
    source.package &&
    (plugin === "http" || plugin === "npm") &&
    !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(source.package)
  )
    throw new Error("Invalid npm package");
}

function resolveCard(
  root: Config,
  source: DashboardSource,
  card: DashboardCard,
): Config {
  assertBinding(source, card);
  const { plugin, user, package: packageName, url, repo } = source;
  const { widget, options = {} } = card;
  if (card.label !== undefined && widget !== "json")
    throw new Error("Only JSON metrics support a label");
  for (const field of [
    "user",
    "repo",
    "package",
    "url",
    "filename",
    "headers",
    "token_env",
  ]) {
    if (Object.hasOwn(options, field))
      throw new Error("Unexpected widget binding " + field);
  }
  if (options.animate === true)
    throw new Error("Dashboard images must be still");
  const fields = {
    ...options,
    ...(widget === "demo" ? {} : { filename: card.filename }),
    ...(url ? { url } : {}),
    ...(repo ? { repo } : {}),
    ...(widget === "chips" && packageName ? { package: packageName } : {}),
  };
  const pack = {
    ...(user && plugin !== "github" ? { user } : {}),
    ...(packageName && plugin !== "http" ? { package: packageName } : {}),
    widgets: {
      ...(widget === "latest" ? { feed: { url } } : {}),
      [widget]: fields,
    },
  };
  const result = PluginsConfigSchema.safeParse({ [plugin]: pack });
  if (!result.success)
    throw new Error(
      "Invalid " +
        plugin +
        "/" +
        widget +
        " settings: " +
        result.error.issues
          .map((i) => i.path.join(".") + " " + i.message)
          .join(", "),
    );
  const chips = result.data.http?.widgets?.chips;
  if (chips) {
    if (chips.types.includes("npm") && !chips.package)
      throw new Error("Missing package for npm chip");
    if (chips.types.some((t) => t !== "npm") && !chips.repo)
      throw new Error("Missing repository for GitHub chips");
    if (!/^[\w.-]+\.ya?ml$/i.test(chips.workflow))
      throw new Error("Invalid workflow filename");
  }
  const { dashboard: _, ...globals } = root;
  return { ...globals, plugins: result.data, theme: card.theme ?? root.theme };
}

function planFiles(
  stem: string,
  format: "svg" | "png",
  members: ThemeMember[],
  size: { width: number; height: number },
): DashboardFile[] {
  checkOutputPath(stem);
  return members.map(({ polarity }) => ({
    filename: applyPolarityFilename(
      stem + "." + format,
      polarity,
      members.length === 2,
    ),
    width: size.width,
    height: size.height,
    polarity,
  }));
}

export type DashboardPlan = ReturnType<typeof planDashboard>;
export type PlannedCard = DashboardPlan["cards"][number];

/** Validate the complete set before any provider call. Positions never change reading order. */
export function planDashboard(config: Config) {
  const { format } = config;
  if (!config.dashboard || Object.keys(config.plugins).length)
    throw new Error("Provide a dashboard in place of plugins");
  const dashboard = DashboardSchema.parse(config.dashboard);
  if (config.animated || (format !== "png" && format !== "svg"))
    throw new Error("Choose still PNG or SVG for a dashboard");
  checkOutputPath(config.output_dir);
  const members = themeMembersFor(config);
  const sources = new Map(dashboard.sources.map((s) => [s.id, s]));
  if (sources.size !== dashboard.sources.length)
    throw new Error("Duplicate source ID");
  const ids = new Set<string>();
  const occupied = new Set<number>();
  const cards = dashboard.cards.map((card) => {
    try {
      if (ids.has(card.id)) throw new Error("Duplicate card ID");
      ids.add(card.id);
      const source = sources.get(card.source);
      if (!source) throw new Error("Unknown source " + card.source);
      if (card.x + card.w > dashboard.columns || card.y + card.h > 24)
        throw new Error("Card outside grid");
      for (let y = card.y; y < card.y + card.h; y++)
        for (let x = card.x; x < card.x + card.w; x++) {
          const key = y * dashboard.columns + x;
          if (occupied.has(key)) throw new Error("Cards overlap");
          occupied.add(key);
        }
      const request = resolveCard(config, source, card);
      const files = planFiles(
        card.filename,
        format,
        themeMembersFor(request),
        CARD_SIZE,
      );
      return { card, source, config: request, rect: cardFrame(card), files };
    } catch (error) {
      throw new Error(
        "Card " +
          card.id +
          ": " +
          (error instanceof Error ? error.message : "invalid settings"),
        { cause: error },
      );
    }
  });
  const width = dashboard.columns * stepX - GRID_GAP;
  const height = Math.max(...cards.map(({ rect }) => rect.y + rect.height));
  if (width > 4096 || height > 4096 || width * height > 8_388_608)
    throw new Error("Dashboard exceeds canvas limits");
  const files = planFiles(dashboard.filename, format, members, {
    width,
    height,
  });
  const paths = [...files, ...cards.flatMap((entry) => entry.files)].map(
    (file) => file.filename,
  );
  for (const path of paths) {
    if (path.toLowerCase().startsWith(config.output_dir.toLowerCase() + "/"))
      throw new Error("Filenames are relative to the output directory");
    checkOutputPath(config.output_dir + "/" + path);
  }
  const conflict = findWidgetOutputPathConflict(paths);
  if (conflict) throw new Error("Dashboard output conflict: " + conflict);
  return {
    width,
    height,
    format: format as "svg" | "png",
    members,
    cards,
    files,
  };
}
