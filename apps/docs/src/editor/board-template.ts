import {
  type DashboardCard,
  type DashboardSource,
  isForbiddenApiDomain,
  type LayoutDocument,
  parseLayout,
  sampleSource,
} from "@profile-bits/core";
import { isGithubOwnedHost } from "../../../../packages/integrations/src/rss/hosts";
import { validProviderIdentifier } from "../codegen/export-workflow";
import { pickPublicHttpsUrl } from "../preview/permalink";
import { containsGithubCredential } from "../preview/types";
import { MAX_IMPORT_BYTES, SAMPLE_METRICS } from "./local-data";

export const LAYOUT_MAX_BYTES = MAX_IMPORT_BYTES;
const TEMPLATE = "profile-bits-template";
const FIELDS = Object.keys(SAMPLE_METRICS);
// These fields have bounded numeric, boolean or enum values after parseLayout.
// Free text, filters, custom domains, workflow filenames and paths stay private.
const STYLE_OPTIONS = [
  "avatar",
  "hide_rank",
  "include",
  "include_forks",
  "include_archived",
  "limit",
  "min_pct",
  "source",
  "range",
  "types",
  "preset",
];

export function safeSource(source: DashboardSource) {
  if (
    containsGithubCredential(JSON.stringify(source)) ||
    !validProviderIdentifier(source)
  )
    return false;
  if (!source.url) return true;
  const url = pickPublicHttpsUrl(source.url);
  if (!url) return false;
  const host = new URL(url).hostname;
  return (
    !isForbiddenApiDomain(host) &&
    !/\.(example|test|invalid)$/i.test(host) &&
    !(source.plugin === "rss" && isGithubOwnedHost(host))
  );
}

/** Each opt-in displays the entire proposed identity, never a private source ID. */
export function reviewableSources(document: LayoutDocument) {
  return document.dashboard.sources.flatMap((source) => {
    const { id, plugin, user, repo, url } = source;
    const binding = document.bindings[id];
    if (
      binding === "local" ||
      (binding !== "remote" && !(plugin === "github" && repo))
    )
      return [];
    if (
      !safeSource(source) ||
      document.dashboard.cards.some(
        (c) => c.source === id && c.options?.include_private,
      )
    )
      return [];
    if (url && (new URL(url).search || /[%\\]/.test(url))) return [];
    const identity = [user, repo, source.package, url]
      .filter(Boolean)
      .join(" · ");
    return identity ? [{ id, label: plugin + " · " + identity }] : [];
  });
}

function publicSource(source: DashboardSource, id: string): DashboardSource {
  return {
    id,
    plugin: source.plugin,
    ...(source.user ? { user: source.user } : {}),
    ...(source.repo ? { repo: source.repo } : {}),
    ...(source.package ? { package: source.package } : {}),
    ...(source.url ? { url: source.url } : {}),
  };
}

/** Start with an empty schema. Never redact or spread the original document. */
export function makeTemplate(
  layout: LayoutDocument,
  include: readonly string[] = [],
) {
  const valid = parseLayout(layout);
  const allowed = new Set(reviewableSources(valid).map((source) => source.id));
  if (include.some((id) => !allowed.has(id)))
    throw new Error("Check the selected public sources.");
  const ids = new Map<string, string>();
  const publicSources: string[] = [];
  const sources = valid.dashboard.sources.map((source, index) => {
    const id = "source-" + (index + 1);
    ids.set(source.id, id);
    if (include.includes(source.id)) {
      publicSources.push(id);
      return publicSource(source, id);
    }
    const first = valid.dashboard.cards.find((c) => c.source === source.id);
    if (!first) throw new Error("Source has no card.");
    return sampleSource(source.plugin, first.widget, id);
  });
  const roles = new Map<string, Map<string, string>>();
  const cards = valid.dashboard.cards.map((card, index): DashboardCard => {
    const { x, y, w, h, widget, theme } = card;
    const source = ids.get(card.source);
    if (!source) throw new Error("Missing card source.");
    const id = "card-" + (index + 1);
    const options: Record<string, unknown> = {};
    for (const key of STYLE_OPTIONS) {
      if (card.options && Object.hasOwn(card.options, key))
        options[key] = structuredClone(card.options[key]);
    }
    let label: string | undefined;
    if (widget === "json") {
      const selectors = roles.get(source) ?? new Map<string, string>();
      const key = String(card.options?.jmespath ?? "@").trim();
      const role = selectors.get(key) ?? FIELDS[selectors.size];
      if (!role) throw new Error("No sample field available for this card.");
      selectors.set(key, role);
      roles.set(source, selectors);
      options.jmespath = role;
      label = role[0].toUpperCase() + role.slice(1).replace(/(\d+)$/, " $1");
    }
    return {
      id,
      filename: id,
      source,
      widget,
      x,
      y,
      w,
      h,
      ...(label ? { label } : {}),
      ...(theme ? { theme } : {}),
      ...(Object.keys(options).length ? { options } : {}),
    };
  });
  const clean = parseLayout({
    version: 1,
    theme: valid.theme,
    format: valid.format,
    output_pair: valid.output_pair,
    output_dir: "profile-bits",
    dashboard: {
      columns: valid.dashboard.columns,
      filename: "dashboard",
      sources,
      cards,
    },
    bindings: Object.fromEntries(
      sources.map(({ id }) => [
        id,
        publicSources.includes(id) ? "remote" : "sample",
      ]),
    ),
  });
  return { kind: TEMPLATE, publicSources, layout: clean };
}

function checkCredentials(document: LayoutDocument) {
  if (
    containsGithubCredential(JSON.stringify(document)) ||
    document.dashboard.sources.some(
      (source) => source.url && !pickPublicHttpsUrl(source.url),
    )
  ) {
    throw new Error("Remove credentials from the layout.");
  }
}

export function saveLayout(layout: LayoutDocument) {
  const valid = parseLayout(layout);
  checkCredentials(valid);
  const text = JSON.stringify(valid, null, 2);
  if (new TextEncoder().encode(text).byteLength > LAYOUT_MAX_BYTES)
    throw new Error("Layout exceeds 1 MiB.");
  return text;
}

export function openLayout(text: string): LayoutDocument {
  if (new TextEncoder().encode(text).byteLength > LAYOUT_MAX_BYTES)
    throw new Error("Layout exceeds 1 MiB.");
  const value: unknown = JSON.parse(text);
  if (value && typeof value === "object" && "kind" in value) {
    if (
      value.kind !== TEMPLATE ||
      !("layout" in value) ||
      !("publicSources" in value) ||
      !Array.isArray(value.publicSources) ||
      !value.publicSources.every((id) => typeof id === "string") ||
      Object.keys(value).length !== 3
    )
      throw new Error("Unrecognized template.");
    const layout = parseLayout(value.layout);
    const expected = makeTemplate(layout, value.publicSources);
    if (
      JSON.stringify(layout) !== JSON.stringify(expected.layout) ||
      JSON.stringify(value.publicSources) !==
        JSON.stringify(expected.publicSources)
    )
      throw new Error("Template contains unreviewed fields.");
    // A recipient must independently opt in before using a public connection.
    for (const source of expected.layout.dashboard.sources)
      expected.layout.bindings[source.id] = "sample";
    return expected.layout;
  }
  const layout = parseLayout(value);
  checkCredentials(layout);
  return layout;
}
