import { parse, pickOptions, serialize } from "../preview/permalink";
import {
  defaultWidgetsForPlugin,
  isPreviewPluginId,
  isWidgetIdForPlugin,
  type PluginPreviewRequest,
  pluginScopeWidgets,
  type WidgetPreviewRequest,
  widgetsForPlugin,
} from "../preview/types";

export type EditorRequest = PluginPreviewRequest | WidgetPreviewRequest;
export type EditorMode = "image" | "repository";

export function editorRoute(pathname: string) {
  const [entry, plugin, widget, extra] = pathname.split("/").filter(Boolean);
  if (
    (entry !== "generate" && entry !== "playground") ||
    plugin === undefined ||
    extra !== undefined ||
    !isPreviewPluginId(plugin) ||
    (widget !== undefined && !isWidgetIdForPlugin(plugin, widget))
  )
    return undefined;
  return { entry, plugin, widget } as const;
}

export function editorMode(
  pathname: string,
  params: URLSearchParams,
): EditorMode {
  const mode = params.get("mode");
  if (mode === "image" || mode === "repository") return mode;
  return editorRoute(pathname)?.entry === "playground" ? "repository" : "image";
}

/** Exclude presentation state before comparing requests or updating the preview. */
export function editorSettingsQuery(search: string): string {
  const params = new URLSearchParams(search);
  params.delete("mode");
  return params.toString();
}

export function editorHref(
  pathname: string,
  request: EditorRequest,
  mode: EditorMode,
): string {
  const params = serialize(request);
  if (mode !== editorMode(pathname, new URLSearchParams()))
    params.set("mode", mode);
  return `${pathname}?${params}`;
}

export function editorRequest(
  pathname: string,
  search: string,
): EditorRequest | undefined {
  const route = editorRoute(pathname);
  if (!route) return undefined;
  const { entry, plugin, widget } = route;
  const params = new URLSearchParams(search);
  params.set("plugin", plugin);
  params.set("scope", widget === undefined ? "plugin" : "widget");
  if (widget === undefined) params.delete("widget");
  else params.set("widget", widget);
  const parsed = parse(params);
  const packWidgets = widgetsForPlugin(plugin);
  const options = pickOptions(
    Object.fromEntries(
      Object.entries(parsed.options).filter(
        ([key]) =>
          key === "animated" ||
          (widget ? key === widget : packWidgets.some((id) => id === key)),
      ),
    ),
  );
  const globals = {
    format: parsed.format,
    theme: parsed.theme,
    output_pair: parsed.output_pair,
    user: parsed.user,
    options,
  };
  if (widget !== undefined)
    return { ...globals, scope: "widget", plugin, widget };
  const fromOptions = packWidgets.filter((id) => Object.hasOwn(options, id));
  const enabled =
    (parsed.scope === "plugin" ? parsed.enabled : undefined) ??
    (entry === "generate"
      ? pluginScopeWidgets(plugin)
      : fromOptions.length > 0
        ? fromOptions
        : defaultWidgetsForPlugin(plugin));
  return { ...globals, scope: "plugin", plugin, enabled };
}
