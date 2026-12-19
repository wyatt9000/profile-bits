import type { ChipsOptions, JsonOptions } from "@profile-bits/core";
import {
  ChipsExpandError,
  type HttpClient,
  HttpClientError,
} from "@profile-bits/integrations";
import {
  type Node,
  renderCard,
  resolveWidgetTheme,
} from "@profile-bits/renderer";
import { restCacheKey } from "../../integrations/src/cache.ts";
import {
  buildChipsCardFromClient,
  ChipsWidgetError,
} from "../../plugins/src/http/widgets/chips/index.ts";
import { buildJsonCardFromClient } from "../../plugins/src/http/widgets/json/index.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "./engine.ts";
import { mapRenderError } from "./map-render-error.ts";
import { RenderSnapshots } from "./render-snapshots.ts";
import { logWorkflowWarning } from "./workflow-log.ts";

export class UnhandledHttpWidgetError extends Error {
  override readonly name = "UnhandledHttpWidgetError";

  constructor(id: string) {
    super(`http render adapter does not handle widget ${id}`);
  }
}

export function createHttpRenderWidget(input: {
  client: HttpClient;
}): RenderWidget {
  const snapshots = new RenderSnapshots<unknown>();
  return (request) =>
    renderHttpWidget(
      {
        fetchJson: (demand) => {
          const key = restCacheKey({
            method: "GET",
            url: new URL(demand.url).href,
            params: {},
            auth: demand.auth ?? "bearer",
            headers: demand.headers,
          });
          return snapshots.get(key, request.signal, () =>
            input.client.fetchJson(demand),
          );
        },
      },
      request,
    );
}

async function renderHttpWidget(
  client: HttpClient,
  request: WidgetRenderRequest,
): Promise<WidgetRenderResult> {
  const chips = chipsOptions(request);
  if (chips !== undefined) {
    try {
      const node = await buildChipsCardFromClient(client, chips, {
        user: request.inputs.user ?? "",
        theme: request.theme,
      });
      return await renderHttpCard(request, chips, node);
    } catch (error: unknown) {
      request.signal?.throwIfAborted();
      const mapped = mapRenderError(error);
      logHttpFailWidget("chips", error);
      return { id: request.id, ...mapped };
    }
  }
  if (request.id !== "json") {
    throw new UnhandledHttpWidgetError(request.id);
  }
  const options = jsonOptions(request);
  try {
    const node = await buildJsonCardFromClient(client, {
      url: options.url,
      jmespath: options.jmespath,
      requireMapping: request.instanceId !== undefined,
      label: request.label,
      timeout_ms: options.timeout_ms,
      ...(options.headers !== undefined ? { headers: options.headers } : {}),
      theme: resolveWidgetTheme(request.theme),
    });
    return await renderHttpCard(request, options, node);
  } catch (error: unknown) {
    request.signal?.throwIfAborted();
    const mapped = mapRenderError(error);
    logHttpFailWidget("json", error);
    return { id: request.id, ...mapped };
  }
}

async function renderHttpCard(
  request: WidgetRenderRequest,
  options: { filename: string; animate: boolean },
  node: Node,
): Promise<WidgetRenderResult> {
  const animated =
    request.inputs.animated ?? (request.config.animated || options.animate);
  const { contents, extension } = await renderCard(
    node,
    request.config.format,
    { animated, signal: request.signal },
  );
  return {
    id: request.id,
    outcome: "render",
    files: [{ path: `${options.filename}.${extension}`, contents }],
  };
}

function logHttpFailWidget(widget: "json" | "chips", error: unknown): void {
  logWorkflowWarning({
    message: formatHttpFailWidgetLine(widget, error),
    group: `http ${widget}`,
  });
}

function formatHttpFailWidgetLine(
  widget: "json" | "chips",
  error: unknown,
): string {
  const parts = [`http ${widget} fail_widget`];
  const expandCode = chipsExpandCodeFromCause(error);
  const clientError = httpClientErrorFromCause(error);
  if (expandCode !== undefined) {
    parts.push(`code=${expandCode}`);
  } else if (clientError === undefined) {
    return parts.join(" ");
  }
  if (expandCode === undefined && clientError?.code !== undefined) {
    parts.push(`code=${clientError.code}`);
  }
  if (clientError === undefined) {
    return parts.join(" ");
  }
  if (clientError.status !== undefined) {
    parts.push(`status=${clientError.status}`);
  }
  const host = hostnameField(clientError.host);
  if (host !== undefined) {
    parts.push(`host=${host}`);
  }
  if (clientError.attempt !== undefined) {
    parts.push(`attempt=${clientError.attempt}`);
  }
  return parts.join(" ");
}

function chipsExpandCodeFromCause(error: unknown): string | undefined {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current != null && !seen.has(current)) {
    seen.add(current);
    if (current instanceof ChipsExpandError) {
      return current.code;
    }
    if (current instanceof ChipsWidgetError && current.code !== undefined) {
      return current.code;
    }
    if (current instanceof Error) {
      current = current.cause;
      continue;
    }
    break;
  }
  return undefined;
}

function httpClientErrorFromCause(error: unknown): HttpClientError | undefined {
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current != null && !seen.has(current)) {
    seen.add(current);
    if (current instanceof HttpClientError) {
      return current;
    }
    if (current instanceof Error) {
      current = current.cause;
      continue;
    }
    break;
  }
  return undefined;
}

function hostnameField(host: string | undefined): string | undefined {
  if (host === undefined || host === "") {
    return undefined;
  }
  if (
    host.includes("/") ||
    host.includes("?") ||
    host.includes("#") ||
    host.includes("@")
  ) {
    return undefined;
  }
  return host;
}

function chipsOptions(request: WidgetRenderRequest): ChipsOptions | undefined {
  const options = request.options;
  if (request.id === "chips" && "preset" in options) {
    return options;
  }
  return undefined;
}

function jsonOptions(request: WidgetRenderRequest): JsonOptions {
  const options = request.options;
  if (!("jmespath" in options) || !("url" in options)) {
    throw new UnhandledHttpWidgetError(request.id);
  }
  return options;
}
