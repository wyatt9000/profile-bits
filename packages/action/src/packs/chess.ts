import type { GameOptions, RatingsOptions } from "@profile-bits/core";
import { renderCard } from "@profile-bits/renderer";
import type { ChesscomFetch } from "../../../integrations/src/chesscom/client.ts";
import {
  type ChessLoadedDump,
  loadChessDump,
} from "../../../plugins/src/chess/load.ts";
import { buildGameCard } from "../../../plugins/src/chess/widgets/game/render.ts";
import { buildRatingsCard } from "../../../plugins/src/chess/widgets/ratings/render.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "../engine.ts";
import { mapRenderError } from "../map-render-error.ts";
import { RenderSnapshots } from "../render-snapshots.ts";
import { logWorkflowWarning } from "../workflow-log.ts";

export class UnhandledChessWidgetError extends Error {
  override readonly name = "UnhandledChessWidgetError";

  constructor(id: string) {
    super(`chess render adapter does not handle widget ${id}`);
  }
}

export function createChessRenderWidget(
  input: {
    fetch?: ChesscomFetch;
    load?: (user: string) => Promise<ChessLoadedDump>;
  } = {},
): RenderWidget {
  const snapshots = new RenderSnapshots<ChessLoadedDump>();
  const load = (
    user: string,
    signal?: AbortSignal,
  ): Promise<ChessLoadedDump> => {
    return snapshots.get(user, signal, (sharedSignal) =>
      input.load !== undefined
        ? input.load(user)
        : loadChessDump(user, {
            ...(input.fetch === undefined ? {} : { fetch: input.fetch }),
            signal: sharedSignal,
          }),
    );
  };
  return async (request) => renderChessWidget(load, request);
}

async function renderChessWidget(
  load: (user: string, signal?: AbortSignal) => Promise<ChessLoadedDump>,
  request: WidgetRenderRequest,
): Promise<WidgetRenderResult> {
  if (request.id !== "ratings" && request.id !== "game") {
    throw new UnhandledChessWidgetError(request.id);
  }
  const options =
    request.id === "game" ? gameOptions(request) : ratingsOptions(request);
  const user = configuredUser(
    request.config.plugins.chess?.user,
    request.inputs.user,
  );
  if (user === "") {
    logWorkflowWarning({
      message: `chess ${request.id} fail_widget`,
      group: `chess ${request.id}`,
    });
    return { id: request.id, outcome: "fail_widget" };
  }
  try {
    const loaded = await load(user, request.signal);
    const node =
      request.id === "game"
        ? await buildGameCard({ payload: loaded, theme: request.theme })
        : await buildRatingsCard({ payload: loaded, theme: request.theme });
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
      message: `chess ${request.id} fail_widget`,
      group: `chess ${request.id}`,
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

function ratingsOptions(request: WidgetRenderRequest): RatingsOptions {
  const options = request.options;
  if (
    request.id !== "ratings" ||
    !("filename" in options) ||
    "limit" in options
  ) {
    throw new UnhandledChessWidgetError(request.id);
  }
  return options as RatingsOptions;
}

function gameOptions(request: WidgetRenderRequest): GameOptions {
  const options = request.options;
  if (request.id !== "game" || !("filename" in options) || "limit" in options) {
    throw new UnhandledChessWidgetError(request.id);
  }
  return options as GameOptions;
}
