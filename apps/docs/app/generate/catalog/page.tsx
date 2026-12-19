import { discoveryMetadata } from "@/lib/discovery";
import { GENERATE_PATH_PREFIX } from "@/src/preview/permalink";
import {
  PREVIEW_PLUGIN_IDS,
  PREVIEW_WIDGET_IDS,
  PREVIEW_WIDGETS_BY_PLUGIN,
  type PreviewPluginId,
  type PreviewWidgetId,
} from "@/src/preview/types";
import { CatalogFilter } from "./catalog-filter";

/** Landing pack remains github (`PREVIEW_PLUGIN_IDS[0]`). */
export const CATALOG_PLUGIN_ID: PreviewPluginId = PREVIEW_PLUGIN_IDS[0];

/** First-party packs listed on `/generate/catalog`. */
export const CATALOG_PLUGIN_IDS = PREVIEW_PLUGIN_IDS;

/** Per-pack lists come from `PREVIEW_WIDGETS_BY_PLUGIN`. */
export const CATALOG_WIDGET_IDS = PREVIEW_WIDGET_IDS;

export const CATALOG_HREF = `${GENERATE_PATH_PREFIX}/catalog`;
export const GITHUB_HREF = `${GENERATE_PATH_PREFIX}/github`;
export const WAKATIME_HREF = `${GENERATE_PATH_PREFIX}/wakatime`;
export const RSS_HREF = `${GENERATE_PATH_PREFIX}/rss`;
export const HTTP_HREF = `${GENERATE_PATH_PREFIX}/http`;
export const WIDGETS_HREF = `${GENERATE_PATH_PREFIX}/widgets`;
export const BITS_HREF = `${GENERATE_PATH_PREFIX}/bits`;
export const SHOWCASE_HREF = `${GENERATE_PATH_PREFIX}/showcase`;

export const CATALOG_INDEX_HREFS = [
  GITHUB_HREF,
  WAKATIME_HREF,
  RSS_HREF,
  HTTP_HREF,
  WIDGETS_HREF,
  BITS_HREF,
] as const;

export type CatalogEntryKind = "plugin" | "widget";

export type CatalogEntry = {
  id: PreviewPluginId | PreviewWidgetId;
  plugin: PreviewPluginId;
  kind: CatalogEntryKind;
  href: string;
  label: string;
  description?: string;
  thumbnail?: string;
};

const SAMPLE_THUMBNAILS: Readonly<Partial<Record<PreviewWidgetId, string>>> = {
  repo: "/showcase/readme-showcase-repo.png",
  latest: "/showcase/readme-showcase-latest.png",
  contributions: "/showcase/readme-showcase-contributions.png",
  coding: "/showcase/readme-showcase-coding.png",
};

const WIDGET_DESCRIPTIONS = {
  stats: "GitHub profile statistics, stars and activity",
  languages: "Programming language breakdown",
  repo: "Featured open-source project and repository metrics",
  "top-repos": "Popular or pinned GitHub projects",
  contributions: "Contribution calendar and activity streaks",
  coding: "Coding time by language, editor or project",
  latest: "Latest article from an RSS feed",
  feed: "Recent posts from an RSS feed",
  json: "Data or metrics from a public JSON endpoint",
  "now-playing": "Currently playing track on Spotify",
} as Readonly<Partial<Record<PreviewWidgetId, string>>>;

export function packHref(plugin: PreviewPluginId): string {
  return `${GENERATE_PATH_PREFIX}/${plugin}`;
}

export function catalogWidgetHref(
  plugin: PreviewPluginId,
  widget: PreviewWidgetId,
): string {
  return `${GENERATE_PATH_PREFIX}/${plugin}/${widget}`;
}

export function catalogEntries(): CatalogEntry[] {
  return [
    ...CATALOG_PLUGIN_IDS.map(
      (plugin): CatalogEntry => ({
        id: plugin,
        plugin,
        kind: "plugin",
        href: packHref(plugin),
        label: `${plugin} pack`,
      }),
    ),
    ...CATALOG_PLUGIN_IDS.flatMap((plugin) =>
      PREVIEW_WIDGETS_BY_PLUGIN[plugin].map(
        (widget): CatalogEntry => ({
          id: widget,
          plugin,
          kind: "widget",
          href: catalogWidgetHref(plugin, widget),
          label: widget,
          ...(SAMPLE_THUMBNAILS[widget]
            ? { thumbnail: SAMPLE_THUMBNAILS[widget] }
            : {}),
          ...(WIDGET_DESCRIPTIONS[widget]
            ? { description: WIDGET_DESCRIPTIONS[widget] }
            : {}),
        }),
      ),
    ),
  ];
}

export const metadata = discoveryMetadata(
  CATALOG_HREF,
  "Widget catalog for cards and dashboards",
  "Browse GitHub projects, coding activity, feeds and JSON metrics. Choose a widget to customize or arrange several cards on a dashboard.",
);

const CATALOG_CSS = `
[data-slot="generate-catalog"] {
  display: grid;
  gap: 0.75rem;
}
[data-slot="generate-catalog-heading"] {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.3;
}
[data-slot="generate-catalog-lede"] {
  margin: 0;
  color: var(--color-fd-muted-foreground);
  font-size: 0.875rem;
}
[data-slot="generate-catalog-indexes"],
[data-slot="generate-catalog-list"] {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
[data-slot="generate-catalog-index"],
[data-slot="generate-catalog-link"] {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--color-fd-border);
  border-radius: 999px;
  background: var(--color-fd-muted);
  color: var(--color-fd-foreground);
  padding: 0.25rem 0.75rem;
  font-size: 0.875rem;
  line-height: 1.25rem;
  text-decoration: none;
}
[data-slot="generate-catalog-index"]:hover,
[data-slot="generate-catalog-index"]:focus-visible,
[data-slot="generate-catalog-link"]:hover,
[data-slot="generate-catalog-link"]:focus-visible {
  background: var(--color-fd-accent);
  color: var(--color-fd-accent-foreground);
}
[data-slot="generate-catalog-index"]:focus-visible,
[data-slot="generate-catalog-link"]:focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
[data-slot="generate-catalog-filter"] {
  display: grid;
  gap: 0.5rem;
  margin-block-start: 0.25rem;
}
[data-slot="generate-catalog-filter"] label {
  font-size: 0.875rem;
  font-weight: 600;
}
[data-slot="generate-catalog-filter"] input {
  width: min(100%, 28rem);
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.5rem;
  background: var(--color-fd-background);
  color: var(--color-fd-foreground);
}
[data-slot="generate-catalog-filter"] input:focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
[data-slot="generate-catalog-count"] {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-fd-muted-foreground);
}
[data-slot="generate-catalog-link"] {
  gap: 0.375rem;
}
[data-slot="generate-catalog-pack"] {
  color: var(--color-fd-muted-foreground);
  font-size: 0.75rem;
}
`;

const INDEX_LABELS: Record<(typeof CATALOG_INDEX_HREFS)[number], string> = {
  [GITHUB_HREF]: "github",
  [WAKATIME_HREF]: "wakatime",
  [RSS_HREF]: "rss",
  [HTTP_HREF]: "http",
  [WIDGETS_HREF]: "widgets",
  [BITS_HREF]: "bits",
};

export default function GenerateCatalogPage() {
  const entries = catalogEntries();

  return (
    <nav
      data-slot="generate-catalog"
      data-plugins={CATALOG_PLUGIN_IDS.join(" ")}
      data-href={CATALOG_HREF}
      aria-labelledby="generate-catalog-heading"
    >
      <style href="profile-bits-generate-catalog" precedence="default">
        {CATALOG_CSS}
      </style>
      <h2 data-slot="generate-catalog-heading" id="generate-catalog-heading">
        Catalog
      </h2>
      <p data-slot="generate-catalog-lede">
        Browse widgets for cards and dashboards. Choose a widget to customize a
        480×160 card or open a pack to see its related widgets.
      </p>
      <ul data-slot="generate-catalog-indexes" aria-label="Starting points">
        <li>
          <a data-slot="generate-catalog-index" href={SHOWCASE_HREF}>
            Profile card showcase
          </a>
        </li>
        <li>
          <a
            data-slot="generate-catalog-index"
            href="/generate/github?dashboard=portfolio"
          >
            Portfolio dashboard
          </a>
        </li>
        <li>
          <a
            data-slot="generate-catalog-index"
            href="/generate/http/json?dashboard=metric"
          >
            Use local JSON
          </a>
        </li>
      </ul>
      <ul data-slot="generate-catalog-indexes">
        {CATALOG_INDEX_HREFS.map((href) => (
          <li key={href}>
            <a data-slot="generate-catalog-index" href={href}>
              {INDEX_LABELS[href]}
            </a>
          </li>
        ))}
      </ul>
      <CatalogFilter entries={entries} />
    </nav>
  );
}
