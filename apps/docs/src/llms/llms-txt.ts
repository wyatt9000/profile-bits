import {
  ACTION_CONFIG_PATH_DEFAULT,
  PluginsConfigSchema,
  THIN_ACTION_INPUT_NAMES,
} from "@profile-bits/core";
import { discoverySettings } from "@/lib/discovery";

/** URL served by the schema-derived Next.js route. */
export const LLMS_TXT_URL = "/llms.txt";

type ZodUnwrappable = {
  shape?: Record<string, unknown>;
  unwrap?: () => unknown;
};

function zodObjectShape(schema: unknown): Record<string, unknown> {
  if (schema === null || typeof schema !== "object") {
    return {};
  }

  const candidate = schema as ZodUnwrappable;
  if (typeof candidate.unwrap === "function") {
    return zodObjectShape(candidate.unwrap());
  }
  if (candidate.shape !== undefined && typeof candidate.shape === "object") {
    return candidate.shape;
  }
  return {};
}

export type PluginWidgetEntry = {
  plugin: string;
  widgets: string[];
};

export function pluginWidgetEntriesFromSchemas(): PluginWidgetEntry[] {
  return Object.entries(zodObjectShape(PluginsConfigSchema)).map(
    ([plugin, pluginSchema]) => {
      const widgetsSchema = zodObjectShape(pluginSchema).widgets;
      return {
        plugin,
        widgets: Object.keys(zodObjectShape(widgetsSchema)),
      };
    },
  );
}

export function pluginIdsFromSchemas(): string[] {
  return pluginWidgetEntriesFromSchemas().map((entry) => entry.plugin);
}

export function githubWidgetIdsFromSchemas(): string[] {
  return (
    pluginWidgetEntriesFromSchemas().find((entry) => entry.plugin === "github")
      ?.widgets ?? []
  );
}

/**
 * llms.txt: widget ids from plugin/widget option schemas, yaml SSOT,
 * thin Action, no flattened inputs. Distinguishes Action delivery, local
 * CLI, playground, catalog, gist, and first-party customization. Names
 * named catalog theme vs custom yaml object and the generate picker. Not
 * a dump of widget option fields or catalog flavor ids.
 */
export function renderLlmsTxt(): string {
  const entries = pluginWidgetEntriesFromSchemas();
  const inputNames = THIN_ACTION_INPUT_NAMES.map((name) => `\`${name}\``).join(
    ", ",
  );
  const pluginSections = entries
    .map((entry) => {
      const widgetList = entry.widgets.map((id) => `- \`${id}\``).join("\n");
      return `### \`${entry.plugin}\`\n\n${widgetList}`;
    })
    .join("\n\n");

  const { origin } = discoverySettings();
  const href = (path: string) => (origin ? new URL(path, origin).href : path);

  return `# Profile Bits

> Turn data into images you can reuse. Make cards and dashboards for a README, website or slide.

A plugin is a pack of widgets plus declared integrations. The Playground's Image mode downloads a rendered card or dashboard. Repository setup exports workflow YAML, config YAML and README Markdown. The editor uses sample data unless you supply a supported source. Review any shared template before including a public account or URL. Local JSON values stay in the open tab and need reconnecting after you reopen a saved layout.

- [Quick start](${href("/docs/quickstart")}) — download a sample or render GitHub cards locally
- [Playground guide](${href("/docs/generator")}) — customize and download a card, map a field or share a template
- [Portfolio dashboard](${href("/generate/github?dashboard=portfolio")}) — arrange two projects and two metrics
- [Local JSON metric](${href("/generate/http/json?dashboard=metric")}) — paste JSON or choose a file
- [Repository setup guide](${href("/docs/playground")}) — reconnect repeatable sources and export repository files
- [Configuration](${href("/docs/configuration")}) — YAML, output formats and delivery permissions
- [Widget catalog](${href("/generate/catalog")}) — \`/generate/catalog\` lists registered packs and widgets
- [Card examples](${href("/generate/showcase")}) — see labeled samples and configure them
- [GitHub widgets](${href("/docs/github")}) — check account access, repository ranking and contribution settings
- [GitHub stats example](${href("/generate/github/stats")}) — preview account and repository counters
- [Contributor workbench](${href("/docs/contributing")}) — author in a checkout or fork and run offline checks

## Rendering and delivery

Use \`pnpm render\` or \`just render\` in a checkout. The local CLI (\`profile-bits render\`) runs the same engine as the Action and defaults to \`output_action: none\`. All CLI and Action runs require an authenticated GitHub token.

Verify that \`wyatt9000/profile-bits@v1\` points to a published, packaged release before enabling a workflow. The Action defaults to \`commit\` and can also open a pull request or render without publishing. Gist is an optional \`output_action\` for standalone SVG files in an existing Gist. Add links to the published files to your README yourself.

## Widgets

The configured packs and their widget IDs come from the Action schema. Live provider access depends on the pack's credential and account requirements.

${pluginSections}

## Configuration

Configure first-party widgets in repository YAML at \`${ACTION_CONFIG_PATH_DEFAULT}\` (\`additionalProperties: false\`). Choose \`plugins\` for standalone widgets or \`dashboard\` for a set of sources, cards and a composite. A dashboard uses still PNG or SVG. With pairing enabled, the base filename is light and the \`-dark\` suffix marks the dark file. Consumer YAML cannot load custom code.

Root \`action.yml\` supports these thin workflow inputs. ${inputNames}.

## Theme

YAML \`theme\` takes a named catalog ID or a custom object \`theme: { custom: { bg, card, text, muted, accent, border, pair? } }\`. The default is \`dark\`. The Action accepts a named override only (\`theme: custom\` as an Action input fails). Save a custom mix in YAML as \`theme.custom\`.

\`/generate\` provides a family-grouped picker and a mixer. Standalone editor links use \`theme=<id>\` or \`theme=custom\` with color references.

## Preview

Docs \`POST /api/preview\` serves layout and time-axis previews for the same-origin docs UI. GitHub previews use fixtures by default. When a server App token is configured, live GitHub previews use public-only data. Embed the resulting image files directly.
`;
}
