import type { NowPlayingOptions, TopOptions } from "@profile-bits/core";
import { renderCard } from "@profile-bits/renderer";
import type { SpotifyDumpRequest } from "../../../integrations/src/spotify/client.ts";
import { buildNowPlayingCard } from "../../../plugins/src/spotify/widgets/now-playing/render.ts";
import { buildTopCard } from "../../../plugins/src/spotify/widgets/top/render.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "../engine.ts";
import { mapRenderError } from "../map-render-error.ts";
import type { createActionCardMedia } from "../prepare-media.ts";
import { RenderSnapshots } from "../render-snapshots.ts";
import { logWorkflowWarning } from "../workflow-log.ts";

export class UnhandledSpotifyWidgetError extends Error {
  override readonly name = "UnhandledSpotifyWidgetError";

  constructor(id: string) {
    super(`spotify render adapter does not handle widget ${id}`);
  }
}

export type SpotifyDumpClient = {
  fetchDump: (request?: SpotifyDumpRequest) => Promise<unknown>;
};

type SpotifyWidget = NonNullable<SpotifyDumpRequest["widget"]>;

export function createSpotifyRenderWidget(input: {
  client: SpotifyDumpClient;
  prepareMedia?: ReturnType<typeof createActionCardMedia>;
}): RenderWidget {
  // The two Spotify demands each retain their own outcome for this run.
  const snapshots = new RenderSnapshots<unknown>({ cacheFailures: true });
  const load = (
    widget: SpotifyWidget,
    signal?: AbortSignal,
  ): Promise<unknown> => {
    return snapshots.get(widget, signal, (sharedSignal) =>
      input.client.fetchDump({
        widget,
        ...(sharedSignal === undefined ? {} : { signal: sharedSignal }),
      }),
    );
  };
  return async (request) =>
    renderSpotifyWidget(load, request, input.prepareMedia);
}

async function renderSpotifyWidget(
  load: (widget: SpotifyWidget, signal?: AbortSignal) => Promise<unknown>,
  request: WidgetRenderRequest,
  prepareMedia?: ReturnType<typeof createActionCardMedia>,
): Promise<WidgetRenderResult> {
  const options = spotifyOptions(request);
  const { signal } = request;
  try {
    signal?.throwIfAborted();
    const payload = await load(
      request.id === "top" ? "top" : "now-playing",
      signal,
    );
    signal?.throwIfAborted();
    const node =
      request.id === "top"
        ? await buildTopCard({
            payload,
            options,
            theme: request.theme,
          })
        : await buildNowPlayingCard({
            payload,
            theme: request.theme,
          });
    const animated =
      request.inputs.animated ?? (request.config.animated || options.animate);
    const images = await prepareMedia?.(node, signal);
    const { contents, extension } = await renderCard(
      node,
      request.config.format,
      {
        animated,
        ...(images === undefined ? {} : { images }),
        ...(signal === undefined ? {} : { signal }),
      },
    );
    return {
      id: request.id,
      outcome: "render",
      files: [{ path: `${options.filename}.${extension}`, contents }],
    };
  } catch (error: unknown) {
    signal?.throwIfAborted();
    const mapped = mapRenderError(error);
    logWorkflowWarning({
      message: `spotify ${request.id} fail_widget`,
      group: `spotify ${request.id}`,
    });
    return { id: request.id, ...mapped };
  }
}

function spotifyOptions(
  request: WidgetRenderRequest,
): NowPlayingOptions | TopOptions {
  if (request.id === "now-playing") {
    return nowPlayingOptions(request);
  }
  if (request.id === "top") {
    return topOptions(request);
  }
  throw new UnhandledSpotifyWidgetError(request.id);
}

function nowPlayingOptions(request: WidgetRenderRequest): NowPlayingOptions {
  const options = request.options;
  if (
    request.id !== "now-playing" ||
    !("filename" in options) ||
    "limit" in options
  ) {
    throw new UnhandledSpotifyWidgetError(request.id);
  }
  return options as NowPlayingOptions;
}

function topOptions(request: WidgetRenderRequest): TopOptions {
  const options = request.options;
  if (request.id !== "top" || !("limit" in options) || "range" in options) {
    throw new UnhandledSpotifyWidgetError(request.id);
  }
  return options as TopOptions;
}
