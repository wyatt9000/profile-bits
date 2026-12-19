import type {
  CodingIncludeToken,
  CodingOptions,
  EditorsOptions,
  SkipFailOutcome,
} from "@profile-bits/core";
import {
  type WakatimeClient,
  WakatimeClientError,
} from "@profile-bits/integrations";
import {
  type Node,
  renderCard,
  resolveWidgetTheme,
} from "@profile-bits/renderer";
import { buildSliceCard } from "../../plugins/src/wakatime/slice-render.ts";
import { buildCodingCard } from "../../plugins/src/wakatime/widgets/coding/render.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "./engine.ts";
import { mapRenderError } from "./map-render-error.ts";
import { RenderSnapshots } from "./render-snapshots.ts";
import { logWorkflowWarning } from "./workflow-log.ts";

const MAPPED_WAKATIME_OUTCOMES = [
  "fail_widget",
  "fail_run",
  "fail_after_backoff",
  "fail_job",
] as const satisfies readonly SkipFailOutcome[];

type MappedWakatimeOutcome = (typeof MAPPED_WAKATIME_OUTCOMES)[number];

function isMappedWakatimeOutcome(
  outcome: SkipFailOutcome,
): outcome is MappedWakatimeOutcome {
  return (MAPPED_WAKATIME_OUTCOMES as readonly SkipFailOutcome[]).includes(
    outcome,
  );
}

export class UnhandledWakatimeWidgetError extends Error {
  override readonly name = "UnhandledWakatimeWidgetError";

  constructor(id: string) {
    super(`wakatime render adapter does not handle widget ${id}`);
  }
}

export function createWakatimeRenderWidget(input: {
  client: WakatimeClient;
}): RenderWidget {
  const snapshots = new RenderSnapshots<
    Awaited<ReturnType<WakatimeClient["fetchStats"]>>
  >();
  // The provider returns a complete range. Include and limit select it locally.
  const client: WakatimeClient = {
    fetchStats: (demand) =>
      snapshots.get(demand.range, demand.signal, (signal) =>
        input.client.fetchStats(signal ? { ...demand, signal } : demand),
      ),
  };
  return async (request) => renderWakatimeWidget(client, request);
}

const SLICE_INCLUDE = {
  editors: ["editors"],
  projects: ["projects"],
  os: ["os"],
  langs: ["languages"],
} as const satisfies Record<
  "editors" | "projects" | "os" | "langs",
  readonly CodingIncludeToken[]
>;

async function renderWakatimeWidget(
  client: WakatimeClient,
  request: WidgetRenderRequest,
): Promise<WidgetRenderResult> {
  if (
    request.id === "editors" ||
    request.id === "projects" ||
    request.id === "os" ||
    request.id === "langs"
  ) {
    return renderSlice(client, request);
  }
  if (request.id !== "coding") {
    throw new UnhandledWakatimeWidgetError(request.id);
  }
  const options = codingOptions(request);
  try {
    const payload = await client.fetchStats({
      range: options.range,
      include: options.include,
      limit: options.limit,
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    });
    const node = await buildCodingCard({
      payload,
      include: options.include,
      limit: options.limit,
      theme: resolveWidgetTheme(request.theme),
    });
    return await renderWakatimeCard(request, options, node);
  } catch (error: unknown) {
    request.signal?.throwIfAborted();
    if (
      error instanceof WakatimeClientError &&
      isMappedWakatimeOutcome(error.outcome)
    ) {
      if (error.outcome === "fail_widget") {
        logWorkflowWarning({
          message: "wakatime coding fail_widget",
          group: "wakatime coding",
        });
      }
      return { id: request.id, outcome: error.outcome };
    }
    const mapped = mapRenderError(error);
    logWorkflowWarning({
      message: "wakatime coding fail_widget",
      group: "wakatime coding",
    });
    return { id: request.id, ...mapped };
  }
}

async function renderSlice(
  client: WakatimeClient,
  request: WidgetRenderRequest,
): Promise<WidgetRenderResult> {
  const id = request.id;
  if (id !== "editors" && id !== "projects" && id !== "os" && id !== "langs") {
    throw new UnhandledWakatimeWidgetError(id);
  }
  const options = sliceOptions(request);
  try {
    const payload = await client.fetchStats({
      range: options.range,
      include: SLICE_INCLUDE[id],
      limit: options.limit,
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    });
    const node = await buildSliceCard({
      id,
      payload,
      limit: options.limit,
      theme: resolveWidgetTheme(request.theme),
    });
    return await renderWakatimeCard(request, options, node);
  } catch (error: unknown) {
    request.signal?.throwIfAborted();
    if (
      error instanceof WakatimeClientError &&
      isMappedWakatimeOutcome(error.outcome)
    ) {
      if (error.outcome === "fail_widget") {
        logWorkflowWarning({
          message: `wakatime ${id} fail_widget`,
          group: `wakatime ${id}`,
        });
      }
      return { id, outcome: error.outcome };
    }
    const mapped = mapRenderError(error);
    logWorkflowWarning({
      message: `wakatime ${id} fail_widget`,
      group: `wakatime ${id}`,
    });
    return { id, ...mapped };
  }
}

async function renderWakatimeCard(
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

function codingOptions(request: WidgetRenderRequest): CodingOptions {
  const options = request.options;
  if (!isCodingOptions(options)) {
    throw new UnhandledWakatimeWidgetError(request.id);
  }
  return options;
}

function sliceOptions(request: WidgetRenderRequest): EditorsOptions {
  const options = request.options;
  if (
    !("range" in options) ||
    !("limit" in options) ||
    "include" in options ||
    "url" in options
  ) {
    throw new UnhandledWakatimeWidgetError(request.id);
  }
  return options as EditorsOptions;
}

function isCodingOptions(
  options: WidgetRenderRequest["options"],
): options is CodingOptions {
  return (
    "filename" in options &&
    "range" in options &&
    "include" in options &&
    "limit" in options
  );
}
