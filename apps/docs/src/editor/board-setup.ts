import {
  CODING_API_DOMAIN_DEFAULT,
  type LayoutDocument,
  layoutYaml,
  type PlannedCard,
  parseLayout,
  planLayout,
} from "@profile-bits/core";
import {
  type DashboardDelivery,
  dashboardWorkflowYml,
} from "../codegen/export-workflow";
import { chipIssues } from "../codegen/readiness";
import { readmeImage } from "../codegen/readme-mode";
import { containsGithubCredential } from "../preview/types";
import { safeSource } from "./board-template";
import { isFieldPath } from "./local-data";

export const DEFAULT_DELIVERY: DashboardDelivery = {
  output_action: "commit",
  workflow_trigger: "manual",
};

function describe({ card, source, config }: PlannedCard) {
  const account = source.repo ?? source.user ?? source.package;
  const widget = card.widget;
  if (widget === "json") return card.label || "JSON metric " + card.id;
  const name =
    widget === "top-repos"
      ? config.plugins.github?.widgets?.["top-repos"]?.source === "pinned"
        ? "Pinned GitHub repositories"
        : "Top GitHub repositories by stars"
      : widget === "repo"
        ? "GitHub repository"
        : widget === "demo"
          ? "Example card"
          : source.plugin + " " + widget.replaceAll("-", " ");
  return account ? name + " for " + account : name;
}

function filesForBoard(
  layout: LayoutDocument,
  delivery: DashboardDelivery,
  plan: ReturnType<typeof planLayout>,
  privileged: boolean,
) {
  const dir = layout.output_dir;
  const configYml = layoutYaml(layout);
  const plugins = [...new Set(plan.cards.map(({ source }) => source.plugin))];
  const workflowYml = dashboardWorkflowYml(plugins, delivery, privileged);
  const images = plan.cards.map((entry) =>
    readmeImage(entry.files, dir, describe(entry)),
  );
  const summary = plan.cards.map(describe).join(", ");
  const readmeMd = readmeImage(plan.files, dir, summary);
  if (!readmeMd || images.some((image) => !image))
    throw new Error("Invalid image path");
  const paths = [
    ...plan.cards.flatMap((entry) => entry.files),
    ...plan.files,
  ].map((file) => dir + "/" + file.filename);
  const secrets = Array.from(
    workflowYml.matchAll(/secrets\.([A-Z_]+)/g),
    (match) => match[1],
  );
  return {
    configYml,
    workflowYml,
    readmeMd: readmeMd + "\n",
    cardsMd: images.join("\n\n") + "\n",
    paths,
    secrets,
  };
}

export function prepareBoardSetup(
  layout: LayoutDocument,
  delivery: DashboardDelivery = DEFAULT_DELIVERY,
): {
  issues: string[];
  files?: ReturnType<typeof filesForBoard>;
} {
  try {
    const valid = parseLayout(layout);
    const issues: string[] = [];
    if (containsGithubCredential(JSON.stringify(valid)))
      issues.push("Remove credentials from the layout before copying files.");
    for (const source of valid.dashboard.sources) {
      const cards = valid.dashboard.cards.filter(
        (card) => card.source === source.id,
      );
      if (cards.every((card) => card.widget === "demo")) continue;
      if (valid.bindings[source.id] !== "remote") {
        issues.push(
          "Reconnect " +
            source.id +
            ". Select " +
            cards[0].id +
            " and choose Use for setup. " +
            (valid.bindings[source.id] === "local"
              ? "Replace local data with a repeatable public HTTPS URL and check each field."
              : "Check the source before exporting."),
        );
      } else if (!safeSource(source)) {
        issues.push(
          "Check the " +
            source.plugin +
            " source for " +
            source.id +
            ". Use a valid account, package or public HTTPS address without credentials.",
        );
      }
    }
    const domains = new Set<string>();
    const privileged = new Set<string>();
    const plan = planLayout(valid);
    for (const { config, card, source } of plan.cards) {
      const { github, http, wakatime } = config.plugins;
      const widgets = github?.widgets;
      if (
        source.user &&
        (widgets?.contributions ||
          widgets?.languages?.include_private ||
          widgets?.stats?.include_private ||
          widgets?.stats?.include.includes("contributions"))
      )
        privileged.add(source.user.toLowerCase());
      const chips = http?.widgets?.chips;
      if (chips)
        issues.push(
          ...chipIssues(chips, "").map((issue) => card.id + " – " + issue),
        );
      if (
        http?.widgets?.json &&
        !isFieldPath(http.widgets.json.jmespath.trim())
      )
        issues.push("Choose a valid JSON field for " + card.id + ".");
      if (wakatime)
        domains.add(
          wakatime.widgets?.coding?.api_domain ?? CODING_API_DOMAIN_DEFAULT,
        );
    }
    if (domains.size > 1)
      issues.push("Use one API domain for the WakaTime token.");
    if (privileged.size > 1)
      issues.push(
        "Use one GitHub account for all private and contribution cards. Each workflow uses one GitHub data token.",
      );
    if (issues.length) return { issues };
    return {
      issues,
      files: filesForBoard(valid, delivery, plan, privileged.size === 1),
    };
  } catch {
    return {
      issues: [
        "Check source bindings, card options, positions and filenames. Each image needs a distinct portable path.",
      ],
    };
  }
}
