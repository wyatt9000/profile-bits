import type { PlayerOptions, RecentOptions } from "@profile-bits/core";
import { renderCard } from "@profile-bits/renderer";
import { buildPlayerCard } from "../../../plugins/src/steam/widgets/player/render.ts";
import { buildRecentCard } from "../../../plugins/src/steam/widgets/recent/render.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "../engine.ts";
import { mapRenderError } from "../map-render-error.ts";
import type { createActionCardMedia } from "../prepare-media.ts";
import { RenderSnapshots } from "../render-snapshots.ts";
import { logWorkflowWarning } from "../workflow-log.ts";

export class UnhandledSteamWidgetError extends Error {
  override readonly name = "UnhandledSteamWidgetError";

  constructor(id: string) {
    super(`steam render adapter does not handle widget ${id}`);
  }
}

export type SteamDumpClient = {
  fetchDump: (user: string) => Promise<unknown>;
};

export function createSteamRenderWidget(input: {
  client: SteamDumpClient;
  prepareMedia?: ReturnType<typeof createActionCardMedia> | undefined;
}): RenderWidget {
  const { client } = input;
  const snapshots = new RenderSnapshots<unknown>();
  const load = (user: string, signal?: AbortSignal) =>
    snapshots.get(user, signal, () => client.fetchDump(user));
  return async (request) =>
    renderSteamWidget(load, request, input.prepareMedia);
}

async function renderSteamWidget(
  load: (user: string, signal?: AbortSignal) => Promise<unknown>,
  request: WidgetRenderRequest,
  prepareMedia?: ReturnType<typeof createActionCardMedia>,
): Promise<WidgetRenderResult> {
  if (request.id !== "player" && request.id !== "recent") {
    throw new UnhandledSteamWidgetError(request.id);
  }
  const options =
    request.id === "recent" ? recentOptions(request) : playerOptions(request);
  const user = configuredUser(
    request.config.plugins.steam?.user,
    request.inputs.user,
  );
  if (user === "") {
    logWorkflowWarning({
      message: `steam ${request.id} fail_widget`,
      group: `steam ${request.id}`,
    });
    return { id: request.id, outcome: "fail_widget" };
  }
  try {
    const payload = await load(user, request.signal);
    const node =
      request.id === "recent"
        ? await buildRecentCard({
            payload,
            options,
            theme: request.theme,
          })
        : await buildPlayerCard({ payload, theme: request.theme });
    const animated =
      request.inputs.animated ?? (request.config.animated || options.animate);
    const { contents, extension } = await renderCard(
      node,
      request.config.format,
      {
        animated,
        images: await prepareMedia?.(node, request.signal),
        signal: request.signal,
      },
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
      message: `steam ${request.id} fail_widget`,
      group: `steam ${request.id}`,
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

function playerOptions(request: WidgetRenderRequest): PlayerOptions {
  const options = request.options;
  if (
    request.id !== "player" ||
    !("filename" in options) ||
    "limit" in options
  ) {
    throw new UnhandledSteamWidgetError(request.id);
  }
  return options as PlayerOptions;
}

function recentOptions(request: WidgetRenderRequest): RecentOptions {
  const options = request.options;
  if (request.id !== "recent" || !("limit" in options) || "range" in options) {
    throw new UnhandledSteamWidgetError(request.id);
  }
  return options as RecentOptions;
}
