import {
  DashboardCardSchema,
  DashboardSourceSchema,
  type ThemeConfig,
  ThemeSchema,
  themeMembersFor,
} from "@profile-bits/core";
import { TakumiRenderError, TakumiTreeError } from "@profile-bits/renderer";
import { isFieldPath } from "../../../src/editor/local-data";
import { pickOptions, pickPreviewUser } from "../../../src/preview/permalink";
import { validateEnabledWidgets } from "../../../src/preview/preview-registry";
import {
  assertPreviewOrigin,
  isPreviewOriginError,
} from "../../../src/preview/server/origin";
import { renderPreview } from "../../../src/preview/server/render-preview";
import {
  encodePreviewJson,
  readPreviewJson,
} from "../../../src/preview/server/request-budget";
import {
  type BitPreviewRequest,
  containsGithubCredential,
  type DashboardMetric,
  type DashboardPreviewRequest,
  DEFAULT_PREVIEW_REQUEST,
  isPreviewOutputFormat,
  isPreviewPluginId,
  isPreviewScope,
  isPreviewTheme,
  isPreviewWidgetId,
  isTokenQueryKey,
  isWidgetIdForPlugin,
  type PluginPreviewRequest,
  PREVIEW_RESPONSE_HEADERS,
  type PreviewPluginId,
  type PreviewRequest,
  type PreviewTheme,
  type PreviewWidgetId,
  type WidgetPreviewRequest,
  widgetsForPlugin,
} from "../../../src/preview/types";

export const runtime = "nodejs";
// Leave time for the route to return its own render-timeout response.
export const maxDuration = 30;
const MAX_ACTIVE_PREVIEWS = 4;
const RENDER_TIMEOUT_MS = 25_000;
let activePreviews = 0;

/** POST is layout preview for first-party packs. Not an embed API. */
function parsePreviewPlugin(value: unknown): PreviewPluginId | undefined {
  if (typeof value !== "string" || !isPreviewPluginId(value)) {
    return undefined;
  }
  return value;
}

function parsePreviewWidget(
  value: unknown,
  plugin: PreviewPluginId | undefined,
): PreviewWidgetId | undefined {
  if (typeof value !== "string" || !isPreviewWidgetId(value)) {
    return undefined;
  }
  if (plugin !== undefined && !isWidgetIdForPlugin(plugin, value)) {
    return undefined;
  }
  return value;
}

function parseDashboardMetrics(value: unknown, output_pair: boolean) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 32)
    return undefined;
  const metrics: DashboardMetric[] = [];
  for (const metric of value) {
    if (
      !metric ||
      typeof metric !== "object" ||
      Object.keys(metric).some(
        (key) => !["path", "label", "theme"].includes(key),
      )
    )
      return undefined;
    const theme = ThemeSchema.safeParse(metric.theme);
    const label = DashboardCardSchema.shape.label
      .unwrap()
      .safeParse(metric.label);
    if (
      !theme.success ||
      !label.success ||
      typeof metric.path !== "string" ||
      !isFieldPath(metric.path) ||
      containsGithubCredential(metric.path) ||
      containsGithubCredential(label.data)
    )
      return undefined;
    try {
      themeMembersFor({ theme: theme.data, output_pair });
    } catch {
      return undefined;
    }
    metrics.push({ path: metric.path, theme: theme.data, label: label.data });
  }
  return metrics;
}

function parsePreviewRequest(
  value: unknown,
): PreviewRequest | DashboardPreviewRequest | undefined {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const rec: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).filter(
      ([key]) => !isTokenQueryKey(key) && key !== "zip",
    ),
  );

  const scope = rec.scope;
  if (typeof scope !== "string" || !isPreviewScope(scope)) {
    return undefined;
  }
  const format = rec.format;
  if (typeof format !== "string" || !isPreviewOutputFormat(format)) {
    return undefined;
  }
  const theme = rec.theme;
  if (!isPreviewTheme(theme)) {
    return undefined;
  }
  const user = rec.user;
  if (typeof user !== "string") {
    return undefined;
  }

  let plugin: PreviewPluginId | undefined;
  if (rec.plugin !== undefined) {
    plugin = parsePreviewPlugin(rec.plugin);
    if (plugin === undefined) {
      return undefined;
    }
  }

  let widget: PreviewWidgetId | undefined;
  if (rec.widget !== undefined) {
    widget = parsePreviewWidget(rec.widget, plugin);
    if (widget === undefined) {
      return undefined;
    }
  }

  let enabled: PreviewWidgetId[] | undefined;
  if (rec.enabled !== undefined) {
    if (scope !== "plugin" || plugin === undefined || widget !== undefined) {
      return undefined;
    }
    enabled = validateEnabledWidgets(widgetsForPlugin(plugin), rec.enabled);
    if (enabled === undefined) {
      return undefined;
    }
  }

  const output_pair = rec.output_pair === true;
  try {
    themeMembersFor({
      theme: toThemeConfig(theme),
      output_pair,
    });
  } catch {
    return undefined;
  }
  const options = pickOptions(rec.options);
  // Private crawl flags belong to the consumer's Action configuration only.
  if (options.stats?.include_private === true) {
    options.stats.include_private = false;
  }
  if (options.languages?.include_private === true) {
    options.languages.include_private = false;
  }
  const globals = {
    options,
    format,
    theme,
    output_pair,
    user: pickPreviewUser(user),
  };

  if ("dashboardMetrics" in rec) {
    if (
      scope !== "widget" ||
      plugin !== "http" ||
      widget !== "json" ||
      user !== "" ||
      (format !== "png" && format !== "svg")
    )
      return undefined;
    // The source comes only from this request's JSON URL. The individual
    // mappings cannot change its origin, headers or authentication.
    const raw = rec.options;
    if (
      !raw ||
      typeof raw !== "object" ||
      !("json" in raw) ||
      Object.keys(raw).length !== 1 ||
      !raw.json ||
      typeof raw.json !== "object" ||
      Object.keys(raw.json).length !== 1
    )
      return undefined;
    const url = options.json?.url;
    if (!url || !DashboardSourceSchema.shape.url.safeParse(url).success)
      return undefined;
    const dashboardMetrics = parseDashboardMetrics(
      rec.dashboardMetrics,
      output_pair,
    );
    if (!dashboardMetrics) return undefined;
    return {
      ...globals,
      scope,
      plugin,
      widget,
      format,
      options: { json: { url } },
      dashboardMetrics,
    };
  }

  if (scope === "plugin") {
    if (plugin === undefined) {
      return undefined;
    }
    const request: PluginPreviewRequest = {
      ...globals,
      scope,
      plugin,
    };
    if (widget !== undefined) {
      request.widget = widget;
    }
    if (enabled !== undefined) {
      request.enabled = enabled;
    }
    return request;
  }

  if (scope === "widget") {
    if (widget === undefined) {
      return undefined;
    }
    const request: WidgetPreviewRequest = {
      ...globals,
      scope,
      widget,
    };
    if (plugin !== undefined) {
      request.plugin = plugin;
    }
    return request;
  }

  if (typeof rec.bit !== "string" || rec.bit.trim() === "") {
    return undefined;
  }
  const request: BitPreviewRequest = {
    ...globals,
    scope: "bit",
    bit: rec.bit,
  };
  if (plugin !== undefined) {
    request.plugin = plugin;
  }
  if (widget !== undefined) {
    request.widget = widget;
  }
  return request;
}

function toThemeConfig(theme: PreviewTheme): ThemeConfig {
  return theme as ThemeConfig;
}

function previewResponse(
  body: unknown,
  init: { status?: number } = {},
): Response {
  return Response.json(body, {
    status: init.status,
    headers: PREVIEW_RESPONSE_HEADERS,
  });
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertPreviewOrigin(request);
  } catch (error) {
    if (isPreviewOriginError(error)) {
      return error.toResponse();
    }
    throw error;
  }

  if (activePreviews >= MAX_ACTIVE_PREVIEWS) {
    return Response.json(
      { error: "Preview is busy. Try again shortly." },
      {
        status: 503,
        headers: { ...PREVIEW_RESPONSE_HEADERS, "Retry-After": "1" },
      },
    );
  }
  activePreviews++;
  return renderRequest(request).finally(() => {
    activePreviews--;
  });
}

async function renderRequest(request: Request): Promise<Response> {
  const input = await readPreviewJson(request);
  if ("error" in input) {
    return previewResponse({ error: input.error }, { status: input.status });
  }

  const body = parsePreviewRequest(input.value);
  if (body === undefined) {
    return previewResponse({ error: "Invalid preview body" }, { status: 400 });
  }

  const signal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(RENDER_TIMEOUT_MS),
  ]);
  try {
    signal.throwIfAborted();
    const preview =
      body.user.trim() === ""
        ? await renderPreview(
            { ...body, user: DEFAULT_PREVIEW_REQUEST.user },
            { signal, fixturesOnly: !hasSelectedPublicSource(body) },
          )
        : await renderPreview(body, { signal });
    signal.throwIfAborted();
    const encoded = encodePreviewJson(preview);
    if (encoded === undefined) {
      return previewResponse(
        {
          error:
            "Preview is too large. Select fewer widgets or use a smaller format.",
        },
        { status: 422 },
      );
    }
    return new Response(encoded, {
      headers: {
        ...PREVIEW_RESPONSE_HEADERS,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    if (signal.aborted) {
      return previewResponse(
        { error: "Preview render interrupted" },
        { status: request.signal.aborted ? 408 : 504 },
      );
    }
    if (
      error instanceof TakumiRenderError ||
      error instanceof TakumiTreeError
    ) {
      return previewResponse(
        { error: "Preview render failed" },
        { status: 422 },
      );
    }
    throw error;
  }
}

function hasSelectedPublicSource(body: PreviewRequest): boolean {
  if (body.scope === "bit") return false;
  if (body.widget !== undefined) {
    return (
      (body.widget === "feed" && body.options.feed?.url !== undefined) ||
      (body.widget === "json" && body.options.json?.url !== undefined)
    );
  }
  if (body.scope !== "plugin") return false;
  return (
    (body.plugin === "rss" &&
      body.options.feed?.url !== undefined &&
      (body.enabled?.includes("feed") ?? true)) ||
    (body.plugin === "http" &&
      body.options.json?.url !== undefined &&
      (body.enabled?.includes("json") ?? true))
  );
}

export function GET(_request: Request): Response {
  return new Response(null, {
    status: 405,
    headers: {
      ...PREVIEW_RESPONSE_HEADERS,
      Allow: "POST",
    },
  });
}
