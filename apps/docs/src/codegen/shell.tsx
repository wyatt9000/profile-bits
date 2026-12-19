"use client";

import { themeMembersFor } from "@profile-bits/core";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { PLAYGROUND_PLUGIN } from "@/src/codegen/constants";
import type { RepositorySources } from "@/src/codegen/repository-panel";
import type { WorkflowSettingsValue } from "@/src/codegen/workflow-settings";
import {
  editorHref,
  editorMode,
  editorRequest,
  editorRoute,
  editorSettingsQuery,
} from "@/src/editor/route-state";
import { PaletteLink, PaletteProvider } from "@/src/generate/palette-link";
import { CopyButton } from "@/src/preview/copy-button";
import {
  FixturePill,
  isVisibleFixtureProvenance,
} from "@/src/preview/fixture-pill";
import { GlobalBar, type GlobalBarValue } from "@/src/preview/global-bar";
import { serialize } from "@/src/preview/permalink";
import { PreviewStage } from "@/src/preview/preview-stage";
import { PROFILE_BITS_REPOSITORY } from "@/src/preview/profile-bits-example";
import { SchemaForm, type SchemaFormValue } from "@/src/preview/schema-form";
import {
  isPreviewPluginId,
  isWidgetIdForPlugin,
  type PluginPreviewRequest,
  PREVIEW_PLUGIN_IDS,
  type PreviewPluginId,
  type PreviewWidgetId,
  type WidgetPreviewRequest,
  widgetsForPlugin,
} from "@/src/preview/types";
import { isAutoPreviewScope, usePreview } from "@/src/preview/use-preview";

const RepositoryPanel = lazy(() => import("./repository-panel"));

export { PLAYGROUND_PLUGIN };
export const GENERATE_BUTTON_LABEL = "Generate";
const BoardWorkspace = lazy(() => import("../editor/board-workspace"));

/** Route pack. Unknown / missing plugin segments fall back to github. */
export function pluginFromPathname(pathname: string): PreviewPluginId {
  const parts = pathname.split("/").filter(Boolean);
  const plugin = parts[1];
  if (
    parts[0] === "playground" &&
    plugin !== undefined &&
    isPreviewPluginId(plugin)
  ) {
    return plugin;
  }
  return PLAYGROUND_PLUGIN;
}

export function playgroundHref(
  plugin: PreviewPluginId,
  widget?: PreviewWidgetId,
): string {
  if (widget !== undefined && isWidgetIdForPlugin(plugin, widget)) {
    return `/playground/${plugin}/${widget}`;
  }
  return `/playground/${plugin}`;
}

const PLAYGROUND_SHELL_CSS = `
[data-slot="playground-shell"] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  width: min(100%, 88rem);
  margin-inline: auto;
  gap: 1.25rem;
  padding: clamp(0.75rem, 2vw, 1.75rem) clamp(0.75rem, 3vw, 2.5rem) 3rem;
}
[data-editor-mode="image"][data-slot="playground-shell"] { width: min(100%, 73rem); }
[data-slot="playground-toolbar"] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.875rem 1.25rem;
  padding-block-end: 1rem;
  border-block-end: 1px solid var(--color-fd-border);
}
[data-slot="playground-toolbar"] h1 {
  margin: 0;
  font-size: clamp(1.4rem, 2.4vw, 2rem);
  font-weight: 680;
  line-height: 1.2;
  letter-spacing: -0.035em;
}
[data-slot="editor-extras"], [data-slot="editor-actions"] {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem 0.875rem;
}
[data-slot="editor-extras"] {
  border-block-start: 1px solid var(--color-fd-border);
  padding-block-start: 0.375rem;
}
[data-slot="editor-extras"] :is(a, button),
[data-slot="editor-actions"] > a {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
  color: var(--color-fd-muted-foreground);
  font-size: 0.875rem;
  text-underline-offset: 0.2em;
  text-decoration: underline;
}
[data-slot="editor-extras"] [data-slot="copy-button"] {
  padding: 0;
  border: 0;
  background: transparent;
  font-weight: inherit;
}
[data-slot="editor-extras"] :is(a, button):focus-visible,
[data-slot="editor-actions"] > a:focus-visible,
#repository-files:focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
[data-slot="editor-modes"] {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
[data-slot="editor-modes"] a {
  border: 1px solid var(--color-fd-border);
  border-radius: 0.375rem;
  padding: 0.375rem 0.625rem;
  font-size: 0.875rem;
}
[data-slot="editor-modes"] a[aria-current="page"] {
  background: var(--color-fd-primary);
  color: var(--color-fd-primary-foreground);
  font-weight: 600;
}
[data-slot="editor-modes"] a:focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
[data-slot="playground-columns"] {
  display: grid;
  grid-template-columns: minmax(16rem, 19rem) minmax(0, 1fr) minmax(16rem, 21rem);
  gap: 1.125rem;
  align-items: start;
}
[data-editor-mode="image"] [data-slot="playground-columns"] {
  grid-template-columns: minmax(16rem, 20rem) minmax(0, 1fr);
}
[data-slot="playground-tuners"],
[data-slot="playground-stage"],
[data-slot="playground-emit"] {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  min-width: 0;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.875rem;
  padding: clamp(0.875rem, 1.5vw, 1.125rem);
  background: var(--color-fd-card);
}
[data-slot="playground-tuners"] > *,
[data-slot="playground-stage"] > *,
[data-slot="playground-emit"] > * {
  min-width: 0;
  max-width: 100%;
}
[data-slot="playground-emit"] pre {
  max-width: 100%;
  overflow-x: auto;
}

[data-slot="playground-column-title"] {
  margin: 0;
  font-size: 1rem;
  font-weight: 650;
  letter-spacing: -0.02em;
}
[data-slot="playground-stage-header"] {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
}
[data-slot="playground-page"] {
  margin: 0;
  color: var(--color-fd-muted-foreground);
  font-size: 0.875rem;
}
[data-slot="playground-notice"] {
  margin: 0;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.5rem;
  background: var(--color-fd-muted);
  font-size: 0.875rem;
}
[data-slot="playground-page"] {
  border-block-start: 1px solid var(--color-fd-border);
  padding-block-start: 0.75rem;
}
[data-slot="playground-page"] summary { width: fit-content; cursor: pointer; }
[data-slot="playground-page"] > div { margin-block-start: 0.625rem; }
[data-slot="plugin-selector"] select {
  border: 1px solid var(--color-fd-border);
  border-radius: 0.375rem;
  background: var(--color-fd-background);
  color: var(--color-fd-foreground);
  padding: 0.25rem 0.5rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.875rem;
}
[data-slot="widget-checkboxes"] {
  display: grid;
  gap: 0.375rem;
  margin: 0;
  border: 0;
  padding: 0;
}
[data-slot="widget-checkboxes"] label {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.8125rem;
}
[data-slot="preview-generate"] {
  border: 1px solid transparent;
  border-radius: 0.5rem;
  background: var(--color-fd-primary);
  color: var(--color-fd-primary-foreground);
  padding: 0.5rem 0.875rem;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.25rem;
  cursor: pointer;
}
[data-slot="preview-generate"][data-ready="true"] {
  border-color: var(--color-fd-border);
  background: var(--color-fd-card);
  color: var(--color-fd-foreground);
}
[data-slot="preview-generate"]:disabled { opacity: 0.6; cursor: default; }
[data-slot="preview-generate"]:focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
[data-slot="playground-error"] {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-fd-destructive, var(--color-fd-foreground));
}
@media (max-width: 76rem) and (min-width: 56rem) {
  [data-editor-mode="repository"] [data-slot="playground-columns"] {
    grid-template-columns: minmax(16rem, 20rem) minmax(0, 1fr);
  }
  [data-editor-mode="repository"] [data-slot="playground-tuners"] { grid-row: span 2; }
  [data-editor-mode="repository"] [data-slot="playground-emit"] { grid-column: 2; }
}
@media (min-width: 56rem) {
  [data-editor-mode="image"] [data-slot="playground-tuners"] { order: -1; }
}
@media (max-width: 55.999rem) {
  [data-slot="playground-columns"],
  [data-editor-mode="image"] [data-slot="playground-columns"] {
    grid-template-columns: minmax(0, 1fr);
  }
  [data-editor-mode="image"] [data-slot="playground-toolbar"] {gap:.55rem; padding-bottom:.6rem}
  [data-editor-mode="image"] [data-slot="playground-stage"] {gap:.5rem; padding:.75rem}
  [data-editor-mode="image"] [data-slot="editor-actions"] {gap:.45rem}
}
[data-slot="quick-edit"] button {
  min-height: 2.75rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.5rem;
  background: #6535be;
  color: white;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}
[data-slot="editor-extras"] button { cursor: pointer; }
#repository-files {
  scroll-margin-top: 4.5rem;
}
`;

export type PlaygroundShellProps = {
  children?: ReactNode;
  className?: string;
};

type PlaygroundRequest = PluginPreviewRequest | WidgetPreviewRequest;

export function widgetFromPathname(
  pathname: string,
): PreviewWidgetId | undefined {
  const parts = pathname.split("/").filter(Boolean);
  const plugin = parts[1];
  const widget = parts[2];
  if (
    parts[0] === "playground" &&
    plugin !== undefined &&
    isPreviewPluginId(plugin) &&
    widget !== undefined &&
    isWidgetIdForPlugin(plugin, widget)
  ) {
    return widget;
  }
  return undefined;
}

export function requestFromLocation(
  search: URLSearchParams | string,
  pathname: string,
): PlaygroundRequest {
  const request = editorRequest(pathname, search.toString());
  if (!request) throw new Error("Expected a registered editor route");
  return request;
}

function requestWithEnabled(
  request: PlaygroundRequest,
  enabled: readonly PreviewWidgetId[],
  plugin: PreviewPluginId,
): PluginPreviewRequest {
  return {
    scope: "plugin",
    plugin,
    enabled,
    options: request.options,
    format: request.format,
    theme: request.theme,
    output_pair: request.output_pair,
    user: request.user,
  };
}

function toggleWidget(
  enabled: readonly PreviewWidgetId[],
  widget: PreviewWidgetId,
  plugin: PreviewPluginId,
): PreviewWidgetId[] {
  const order = widgetsForPlugin(plugin);
  if (enabled.includes(widget)) {
    return order.filter((id) => id !== widget && enabled.includes(id));
  }
  return order.filter((id) => id === widget || enabled.includes(id));
}

function applyGlobalBarValue(
  request: PlaygroundRequest,
  value: GlobalBarValue,
): PlaygroundRequest {
  return {
    ...request,
    format: value.format,
    theme: value.theme,
    output_pair: value.output_pair,
    user: value.user,
  };
}

/**
 * Shared entry for Image and Repository setup. Keep the current editor
 * mounted when changing modes so selections and rendered bytes survive.
 */
export function PlaygroundShell({ children, className }: PlaygroundShellProps) {
  const pathname = usePathname();
  const params = useSearchParams();
  if (!editorRoute(pathname)) return children;
  const board = params.get("dashboard");
  if (board === "portfolio" || board === "metric")
    return (
      <Suspense fallback={<p role="status">Opening the dashboard…</p>}>
        <BoardWorkspace key={board} example={board} pathname={pathname} />
      </Suspense>
    );
  return (
    <ActivePlaygroundShell pathname={pathname} className={className}>
      {children}
    </ActivePlaygroundShell>
  );
}

function ActivePlaygroundShell({
  children,
  className,
  pathname,
}: PlaygroundShellProps & { pathname: string }) {
  const search = useSearchParams().toString();
  const router = useRouter();
  const mode = editorMode(pathname, new URLSearchParams(search));
  const repository = mode === "repository";
  // The prerendered controls cannot handle a click until React attaches.
  const [interactive, setInteractive] = useState(false);
  useEffect(() => setInteractive(true), []);
  const settingsQuery = editorSettingsQuery(search);
  const entry = editorRoute(pathname)?.entry ?? "playground";
  const { plugin = PLAYGROUND_PLUGIN } = editorRoute(pathname) ?? {};
  const packWidgets = widgetsForPlugin(plugin);
  const request = useMemo(
    () => requestFromLocation(settingsQuery, pathname),
    [settingsQuery, pathname],
  );
  const [workflowSettings, setWorkflowSettings] =
    useState<WorkflowSettingsValue>();
  const [sources, setSources] = useState<
    Partial<Record<PreviewPluginId, RepositorySources>>
  >({});
  const draftKey = `${pathname}?${serialize(request)}`;
  const [draft, setDraft] = useState<{ key: string; value: GlobalBarValue }>();
  const invalidDraft = draft?.key === draftKey ? draft.value : undefined;
  const enabled = useMemo(
    () =>
      request.scope === "widget" ? [request.widget] : (request.enabled ?? []),
    [request],
  );
  const samplePreview =
    entry === "generate" && plugin === "github" && !request.user.trim();
  const preview = usePreview(
    request,
    enabled.length > 0 && invalidDraft === undefined,
    samplePreview,
  );

  const permalink = editorHref(pathname, request, mode);
  const autoPreview = isAutoPreviewScope(request);
  const projectSnapshot =
    request.widget === "repo" &&
    request.options.repo?.repo === PROFILE_BITS_REPOSITORY;
  const feedSourceFailed =
    Boolean(request.options.feed?.url) &&
    preview.files.some(
      ({ widget, source }) => widget === "feed" && source === "fixture",
    );
  const jsonSourceFailed =
    Boolean(request.options.json?.url) &&
    preview.files.some(
      ({ widget, source }) => widget === "json" && source === "fixture",
    );
  const sampleProvenance =
    preview.files.length > 0 &&
    !feedSourceFailed &&
    !jsonSourceFailed &&
    preview.provenance &&
    isVisibleFixtureProvenance(preview.provenance)
      ? preview.provenance
      : undefined;
  let emptyMessage: string | null | undefined;
  if (preview.error || invalidDraft || enabled.length === 0) {
    emptyMessage = null;
  } else if (autoPreview || samplePreview) {
    emptyMessage = preview.settingsChanged
      ? "Updating the preview…"
      : "Preparing the preview…";
  } else if (preview.settingsChanged) {
    emptyMessage = "Settings changed. Select Generate to update the preview.";
  }

  const replaceSettings = useCallback(
    (next: PlaygroundRequest) => {
      window.history.replaceState(null, "", editorHref(pathname, next, mode));
    },
    [pathname, mode],
  );

  const formValue: SchemaFormValue = {
    format: request.format,
    theme: request.theme,
    output_pair: request.output_pair,
    user: request.user,
    animated: request.options.animated,
    options: request.options,
  };

  const handleSchemaChange = useCallback(
    (next: SchemaFormValue) => {
      replaceSettings({
        ...request,
        user: next.user ?? request.user,
        format: next.format ?? request.format,
        theme: next.theme ?? request.theme,
        output_pair: next.output_pair ?? request.output_pair,
        options: {
          ...(next.options ?? request.options),
          ...(next.animated !== undefined ? { animated: next.animated } : {}),
        },
      });
    },
    [replaceSettings, request],
  );

  const onWidgetsChange = useCallback(
    (widget: PreviewWidgetId) => {
      const next = requestWithEnabled(
        request,
        toggleWidget(enabled, widget, plugin),
        plugin,
      );
      const href = editorHref(`/${entry}/${plugin}`, next, mode);
      if (request.scope === "widget") {
        router.push(href);
      } else {
        window.history.pushState(null, "", href);
      }
    },
    [enabled, entry, mode, plugin, request, router],
  );

  const onPluginChange = useCallback(
    (nextPlugin: string) => {
      if (isPreviewPluginId(nextPlugin)) {
        const nextPath = `/${entry}/${nextPlugin}`;
        const params = serialize(request);
        params.delete("enabled");
        params.delete("options");
        params.delete("user");
        const next = editorRequest(nextPath, params.toString());
        if (next) router.push(editorHref(nextPath, next, mode));
      }
    },
    [entry, mode, request, router],
  );

  // Keep the same settings subtree when switching which panel comes first.
  const settings = (
    <aside
      key="settings"
      id="image-settings"
      data-slot="playground-tuners"
      aria-label="Tuners"
    >
      <h2 data-slot="playground-column-title">Card settings</h2>
      <Field data-slot="plugin-selector" data-plugin={plugin}>
        <FieldLabel htmlFor="playground-plugin">Plugin</FieldLabel>
        <select
          id="playground-plugin"
          name="plugin"
          value={plugin}
          aria-label="Plugin"
          onChange={(event) => onPluginChange(event.target.value)}
        >
          {PREVIEW_PLUGIN_IDS.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      </Field>
      <fieldset data-slot="widget-checkboxes">
        <legend>Widgets</legend>
        {packWidgets.map((widget) => (
          <label key={widget} htmlFor={`playground-widget-${widget}`}>
            <input
              id={`playground-widget-${widget}`}
              name="widgets"
              type="checkbox"
              value={widget}
              checked={enabled.includes(widget)}
              onChange={() => onWidgetsChange(widget)}
            />
            {widget}
          </label>
        ))}
      </fieldset>
      {plugin === "github" && enabled.includes("top-repos") ? (
        <label>
          Project selection{" "}
          <select
            value={request.options["top-repos"]?.source ?? "stars"}
            onChange={(event) => {
              const source =
                event.currentTarget.value === "pinned" ? "pinned" : "stars";
              replaceSettings({
                ...request,
                options: { ...request.options, "top-repos": { source } },
              });
            }}
          >
            <option value="stars">Most stars</option>
            <option value="pinned">Pinned on GitHub</option>
          </select>
        </label>
      ) : null}
      <SchemaForm
        plugin={plugin}
        enabledWidgets={enabled}
        value={formValue}
        onChange={handleSchemaChange}
      />
      <GlobalBar
        showUser={plugin !== "rss" && plugin !== "http"}
        value={
          invalidDraft ?? {
            format: request.format,
            theme: request.theme,
            output_pair: request.output_pair,
            user: request.user,
          }
        }
        onChange={(value) => {
          try {
            themeMembersFor(value);
          } catch {
            setDraft({ key: draftKey, value });
            return;
          }
          setDraft(undefined);
          replaceSettings(applyGlobalBarValue(request, value));
        }}
      />
      {invalidDraft ? (
        <p role="status">
          Finish the palette or turn off theme pairing to generate and export.
        </p>
      ) : null}
    </aside>
  );

  return (
    <>
      <style href="profile-bits-playground-shell" precedence="default">
        {PLAYGROUND_SHELL_CSS}
      </style>
      <div
        data-slot="playground-shell"
        inert={!interactive}
        data-plugin={plugin}
        data-editor-mode={mode}
        className={cn(className)}
      >
        <header data-slot="playground-toolbar">
          <h1>
            {request.widget === "stats"
              ? "GitHub profile stats card"
              : request.widget === "repo"
                ? "GitHub repository card"
                : `Playground · ${request.widget ?? plugin}`}
          </h1>
          <div data-slot="editor-actions">
            <nav aria-label="Editor mode" data-slot="editor-modes">
              {(["image", "repository"] as const).map((item) => (
                <a
                  key={item}
                  href={editorHref(pathname, request, item)}
                  aria-current={mode === item ? "page" : undefined}
                  onClick={(event) => {
                    if (
                      event.button !== 0 ||
                      event.metaKey ||
                      event.ctrlKey ||
                      event.shiftKey ||
                      event.altKey
                    )
                      return;
                    event.preventDefault();
                    if (mode !== item)
                      window.history.pushState(
                        null,
                        "",
                        editorHref(pathname, request, item),
                      );
                  }}
                >
                  {item === "image" ? "Image" : "Repository setup"}
                </a>
              ))}
            </nav>
            {repository && !invalidDraft ? (
              <a href="#repository-files">Jump to repository files</a>
            ) : null}
          </div>
        </header>
        <div data-slot="playground-columns">
          {repository && settings}
          <section data-slot="playground-stage" aria-label="Preview">
            <div data-slot="playground-stage-header">
              <h2 data-slot="playground-column-title">Preview</h2>
              {sampleProvenance ? (
                <FixturePill
                  provenance={sampleProvenance}
                  fixtureLabel={
                    projectSnapshot ? "Project snapshot" : undefined
                  }
                />
              ) : null}
              {autoPreview && !preview.error ? null : (
                <button
                  type="button"
                  data-slot="preview-generate"
                  data-ready={preview.files.length > 0}
                  disabled={
                    preview.loading ||
                    invalidDraft !== undefined ||
                    enabled.length === 0
                  }
                  onClick={() => {
                    preview.generate();
                  }}
                >
                  {preview.loading
                    ? "Rendering…"
                    : preview.error
                      ? "Retry preview"
                      : GENERATE_BUTTON_LABEL}
                </button>
              )}
            </div>
            {feedSourceFailed || jsonSourceFailed ? (
              <p data-slot="playground-notice" role="status">
                {feedSourceFailed
                  ? "Couldn’t load articles from your feed. Showing sample articles instead."
                  : "Couldn’t load your data source. Showing sample data instead."}{" "}
                Check the URL and try again.
              </p>
            ) : null}
            {enabled.length === 0 ? (
              <p role="status">
                Select at least one widget to generate a preview.
              </p>
            ) : null}
            {preview.missing.length ? (
              <p role="status">
                Requested files unavailable: {preview.missing.join(", ")}.
              </p>
            ) : null}
            <PreviewStage
              files={preview.files}
              loading={preview.loading}
              output_pair={request.output_pair}
              format={request.format}
              motion={request.format === "webp"}
              reducedMotion={preview.reducedMotion}
              inspection={repository}
              showSource={!sampleProvenance}
              emptyMessage={emptyMessage}
              editAction={
                repository ? null : (
                  <div data-slot="quick-edit">
                    <button
                      type="button"
                      onClick={() => {
                        const control = document.querySelector<HTMLElement>(
                          "#image-settings input[name$='.filename'], #image-settings input[name='demo.text']",
                        );
                        const target =
                          control ??
                          document.getElementById("playground-plugin");
                        target?.focus({ preventScroll: true });
                        target?.scrollIntoView({ block: "center" });
                      }}
                    >
                      Edit image
                    </button>
                  </div>
                )
              }
            />
            {preview.error ? (
              <p data-slot="playground-error" role="alert">
                {preview.error.message}
              </p>
            ) : null}
            <div data-slot="editor-extras">
              {!repository && plugin === "github" ? (
                <button
                  type="button"
                  onClick={() =>
                    replaceSettings({
                      ...request,
                      theme: request.theme === "light" ? "dark" : "light",
                    })
                  }
                >
                  {request.theme === "light" ? "Try dark" : "Try light"}
                </button>
              ) : null}
              <CopyButton
                value={permalink}
                label="Copy editor link"
                absoluteUrl
              />
              {repository ? (
                <Link href="/docs/playground">Repository setup guide</Link>
              ) : (
                <>
                  <Link
                    prefetch={false}
                    href="/generate/github?dashboard=portfolio"
                  >
                    Try portfolio
                  </Link>
                  <Link
                    prefetch={false}
                    href="/generate/http/json?dashboard=metric"
                  >
                    Use local JSON
                  </Link>
                  <Link href="/docs/generator">Playground guide</Link>
                </>
              )}
              <PaletteProvider theme={request.theme}>
                <PaletteLink href="/generate/catalog">
                  Browse catalog
                </PaletteLink>
              </PaletteProvider>
            </div>
            {children ? (
              <details data-slot="playground-page">
                <summary>
                  {request.scope === "widget"
                    ? "About this widget"
                    : "About this pack"}
                </summary>
                <div>{children}</div>
              </details>
            ) : null}
          </section>
          {!repository && settings}
          {repository && !invalidDraft ? (
            <Suspense fallback={<p role="status">Loading repository files…</p>}>
              <RepositoryPanel
                request={request}
                enabled={enabled}
                settings={workflowSettings}
                onSettingsChange={setWorkflowSettings}
                sources={sources[plugin]}
                onSourcesChange={(value) =>
                  setSources((previous) => ({ ...previous, [plugin]: value }))
                }
              />
            </Suspense>
          ) : null}
        </div>
      </div>
    </>
  );
}
