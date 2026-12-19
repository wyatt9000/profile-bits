import {
  type ChipsOptions,
  checkOutputPath,
  findWidgetOutputPathConflict,
  GithubRepoFullNameSchema,
  parseConfig,
  planWidgetOutputFiles,
  themeMembersFor,
  type WidgetId,
} from "@profile-bits/core";
import { expandChipsRequest } from "../../../../packages/integrations/src/http/presets";
import { normalizeNpmPackageName } from "../../../../packages/integrations/src/npm/package";
import { pickPublicHttpsUrl } from "../preview/permalink";
import {
  type ExportWorkflowState,
  exportWorkflow,
  githubUser,
  needsRssCompanionFeed,
} from "./export-workflow";

/** Validate the emitted config with the provider's offline URL builder. */
export function chipIssues(chips: ChipsOptions, user: string): string[] {
  const repo = chips.repo?.trim() ?? "";
  const owner = githubUser(user);
  const fullName = repo.includes("/") ? repo : `${owner ?? ""}/${repo}`;
  return chips.types.flatMap((type) => {
    const issue =
      type === "npm"
        ? "Enter an npm package name or @scope/name for the npm chip."
        : `Check the repository (owner/name) and workflow for the ${type} chip.`;
    if (
      type === "npm"
        ? !normalizeNpmPackageName(chips.package ?? "")
        : !GithubRepoFullNameSchema.safeParse(fullName).success
    ) {
      return [issue];
    }
    try {
      expandChipsRequest({
        preset: chips.preset,
        type,
        user: owner,
        repo,
        packageName: chips.package,
        workflow: chips.workflow,
      });
      return [];
    } catch {
      return [issue];
    }
  });
}

export function prepareRepositoryExport(
  state: ExportWorkflowState & { enabled: readonly WidgetId[] },
) {
  const issues: string[] = [];
  const { enabled, plugin = "github" } = state;
  if (enabled.length === 0) issues.push("Select at least one widget.");
  const options = { ...state.options, ...state.widgets };
  if (enabled.includes("repo") && !options.repo?.repo?.trim()) {
    issues.push("Enter the GitHub repository as owner/name.");
  }
  if (enabled.includes("latest") && !pickPublicHttpsUrl(state.latest_url)) {
    issues.push(
      "Enter a public HTTPS address in Latest article feed URL; the example uses a sample source.",
    );
  }
  if (enabled.includes("feed") && !pickPublicHttpsUrl(options.feed?.url)) {
    issues.push(
      "Set your public RSS feed URL in the configuration; the example uses a sample source.",
    );
  }
  if (enabled.includes("json") && !pickPublicHttpsUrl(options.json?.url)) {
    issues.push(
      "Enter your public HTTPS JSON source; the example uses a sample source.",
    );
  }
  if (plugin === "github" && state.user.trim() && !githubUser(state.user)) {
    issues.push(
      "Check the GitHub user. Leave it blank to use the repository owner.",
    );
  }
  try {
    const files = exportWorkflow(state);
    const config = parseConfig({ yaml: files.configYml });
    const pack = config.plugins[plugin];
    const chips = config.plugins.http?.widgets?.chips;
    if (chips) issues.push(...chipIssues(chips, state.user));
    const widgets = pack?.widgets ?? {};
    const expected = needsRssCompanionFeed(plugin, enabled)
      ? (["feed", ...enabled] as const)
      : enabled;
    if (
      expected.some((id) => !Object.hasOwn(widgets, id)) ||
      Object.keys(widgets).length !== expected.length
    ) {
      issues.push("The example does not include every selected widget yet.");
    }
    if (pack && "package" in pack && pack.package !== state.package?.trim()) {
      issues.push(
        "Enter a valid package name. The example uses a sample package.",
      );
    }
    if (pack && "user" in pack && pack.user !== state.user.trim()) {
      issues.push(
        `Enter a valid ${plugin} provider account. The example uses a sample account.`,
      );
    }
    const polarity = themeMembersFor(config)[0]?.polarity ?? "dark";
    const outputPlan = planWidgetOutputFiles({
      widgets: files.outputPlan
        .filter((file) => !config.output_pair || file.polarity === "light")
        .map(({ id: widget }) => {
          const value: unknown = Object.getOwnPropertyDescriptor(
            widgets,
            widget,
          )?.value;
          const filename =
            value &&
            typeof value === "object" &&
            "filename" in value &&
            typeof value.filename === "string"
              ? value.filename
              : undefined;
          return { widget, ...(filename === undefined ? {} : { filename }) };
        }),
      polarity,
      format: config.format,
      outputPair: config.output_pair,
    });
    checkOutputPath(config.output_dir);
    const paths = outputPlan.map(({ filename }) => {
      const path = filename.startsWith(config.output_dir + "/")
        ? filename
        : config.output_dir + "/" + filename;
      checkOutputPath(path);
      return path;
    });
    if (
      findWidgetOutputPathConflict(paths) ||
      (state.output_action === "gist" &&
        findWidgetOutputPathConflict(
          paths.map((path) => path.slice(path.lastIndexOf("/") + 1)),
        ))
    ) {
      throw new Error("Conflicting output files");
    }
    return {
      files: {
        ...files,
        outputPlan: outputPlan.map((file) =>
          file.id === "top-repos"
            ? {
                ...file,
                ranking: config.plugins.github?.widgets?.["top-repos"]?.source,
              }
            : file,
        ),
        outputFiles: outputPlan.map(({ filename }) => filename),
      },
      issues,
    };
  } catch {
    return {
      files: undefined,
      issues: [
        ...issues,
        "Check the theme, widget settings, and output filenames for invalid or conflicting values.",
      ],
    };
  }
}
