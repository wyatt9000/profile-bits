import type { HeatmapOptions, SolvedOptions } from "@profile-bits/core";
import { renderCard } from "@profile-bits/renderer";
import { buildHeatmapCard } from "../../../plugins/src/leetcode/widgets/heatmap/render.ts";
import { buildSolvedCard } from "../../../plugins/src/leetcode/widgets/solved/render.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "../engine.ts";
import { mapRenderError } from "../map-render-error.ts";
import { RenderSnapshots } from "../render-snapshots.ts";
import { logWorkflowWarning } from "../workflow-log.ts";

export class UnhandledLeetcodeWidgetError extends Error {
  override readonly name = "UnhandledLeetcodeWidgetError";

  constructor(id: string) {
    super(`leetcode render adapter does not handle widget ${id}`);
  }
}

export type LeetcodeDumpClient = {
  fetchDump: (user: string) => Promise<unknown>;
};

export function createLeetcodeRenderWidget(input: {
  client: LeetcodeDumpClient;
}): RenderWidget {
  const { client } = input;
  const snapshots = new RenderSnapshots<unknown>();
  const load = (user: string, signal?: AbortSignal) =>
    snapshots.get(user, signal, () => client.fetchDump(user));
  return async (request) => renderLeetcodeWidget(load, request);
}

async function renderLeetcodeWidget(
  load: (user: string, signal?: AbortSignal) => Promise<unknown>,
  request: WidgetRenderRequest,
): Promise<WidgetRenderResult> {
  if (request.id !== "solved" && request.id !== "heatmap") {
    throw new UnhandledLeetcodeWidgetError(request.id);
  }
  const options =
    request.id === "heatmap" ? heatmapOptions(request) : solvedOptions(request);
  const user = configuredUser(
    request.config.plugins.leetcode?.user,
    request.inputs.user,
  );
  if (user === "") {
    logWorkflowWarning({
      message: `leetcode ${request.id} fail_widget`,
      group: `leetcode ${request.id}`,
    });
    return { id: request.id, outcome: "fail_widget" };
  }
  try {
    const payload = await load(user, request.signal);
    const node =
      request.id === "heatmap"
        ? await buildHeatmapCard({ payload, theme: request.theme })
        : await buildSolvedCard({ payload, theme: request.theme });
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
  } catch (error: unknown) {
    request.signal?.throwIfAborted();
    const mapped = mapRenderError(error);
    logWorkflowWarning({
      message: `leetcode ${request.id} fail_widget`,
      group: `leetcode ${request.id}`,
    });
    return { id: request.id, ...mapped };
  }
}

function configuredUser(
  explicit: string | undefined,
  actionUser: string | undefined,
): string {
  const named = explicit?.trim() ?? "";
  if (named !== "") {
    return named;
  }
  return actionUser?.trim() ?? "";
}

function solvedOptions(request: WidgetRenderRequest): SolvedOptions {
  const options = request.options;
  if (
    request.id !== "solved" ||
    !("filename" in options) ||
    "limit" in options
  ) {
    throw new UnhandledLeetcodeWidgetError(request.id);
  }
  return options as SolvedOptions;
}

function heatmapOptions(request: WidgetRenderRequest): HeatmapOptions {
  const options = request.options;
  if (
    request.id !== "heatmap" ||
    !("filename" in options) ||
    "limit" in options
  ) {
    throw new UnhandledLeetcodeWidgetError(request.id);
  }
  return options as HeatmapOptions;
}
