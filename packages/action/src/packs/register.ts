import type { WidgetId } from "@profile-bits/core";
import { renderCard } from "@profile-bits/renderer";
import type {
  EnabledWidget,
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "../engine.ts";
import { mapRenderError } from "../map-render-error.ts";
import { RenderSnapshots } from "../render-snapshots.ts";
import { logWorkflowWarning } from "../workflow-log.ts";
import { blueskyPack } from "./bluesky.ts";
import { codeforcesPack } from "./codeforces.ts";
import { codewarsPack } from "./codewars.ts";
import { cratesPack } from "./crates.ts";
import { devtoPack } from "./devto.ts";
import { hackernewsPack } from "./hackernews.ts";
import { lobstersPack } from "./lobsters.ts";
import { npmPack } from "./npm.ts";
import { pypiPack } from "./pypi.ts";
import { redditPack } from "./reddit.ts";
import type { CatalogPackModule } from "./shape.ts";

export class UnhandledCatalogWidgetError extends Error {
  override readonly name = "UnhandledCatalogWidgetError";

  constructor(id: string) {
    super(`catalog register does not handle widget ${id}`);
  }
}

/** Ten built packs. Auth is none. One client per pack per run. */
export const CATALOG_PACKS: readonly CatalogPackModule[] = [
  hackernewsPack,
  codewarsPack,
  lobstersPack,
  cratesPack,
  redditPack,
  npmPack,
  pypiPack,
  blueskyPack,
  devtoPack,
  codeforcesPack,
];

const CATALOG_WIDGETS = new Set<WidgetId>(
  CATALOG_PACKS.flatMap((pack) => [...pack.widgetIds]),
);

export function isCatalogWidget(id: WidgetId): boolean {
  return CATALOG_WIDGETS.has(id);
}

export function catalogEnabledWidgets(config: ConfigFromPack): EnabledWidget[] {
  const enabled: EnabledWidget[] = [];
  for (const pack of CATALOG_PACKS) {
    enabled.push(...pack.enabledWidgets(config));
  }
  return enabled;
}

type ConfigFromPack = Parameters<CatalogPackModule["enabledWidgets"]>[0];

/**
 * `allow_skipped: false` fails the job only when every enabled widget of a
 * new pack failed and no other widget rendered.
 */
export function catalogPackRunFailure(input: {
  outcomes: readonly { id: WidgetId; outcome: string }[];
  renderedAny: boolean;
  allowSkipped: boolean;
}): string | undefined {
  if (input.renderedAny || input.allowSkipped) {
    return undefined;
  }
  for (const pack of CATALOG_PACKS) {
    const mine = input.outcomes.filter((outcome) =>
      pack.widgetIds.includes(outcome.id),
    );
    if (mine.length === 0) {
      continue;
    }
    if (mine.every((outcome) => outcome.outcome === "fail_widget")) {
      return `${pack.id} widgets did not render; set allow_skipped: true to succeed without widget files`;
    }
  }
  return undefined;
}

export function createCatalogRenderWidget(): RenderWidget {
  const renders = new Map<WidgetId, RenderWidget>();
  for (const pack of CATALOG_PACKS) {
    const render = bindCatalogPack(pack);
    for (const id of pack.widgetIds) {
      renders.set(id, render);
    }
  }
  return (request) => {
    const render = renders.get(request.id);
    if (render === undefined) {
      throw new UnhandledCatalogWidgetError(request.id);
    }
    return render(request);
  };
}

function bindCatalogPack(pack: CatalogPackModule): RenderWidget {
  let client: ReturnType<CatalogPackModule["createClient"]> | undefined;
  const snapshots = new RenderSnapshots<unknown>();
  return async (request) => {
    request.signal?.throwIfAborted();
    if (!pack.widgetIds.includes(request.id)) {
      throw new UnhandledCatalogWidgetError(request.id);
    }
    const identity = pack.identity(request.config, request.inputs).trim();
    if (identity === "") {
      logWorkflowWarning({
        message: `${pack.id} ${request.id} fail_widget`,
        group: `${pack.id} ${request.id}`,
      });
      return { id: request.id, outcome: "fail_widget" };
    }
    try {
      client ??= pack.createClient();
      const demand = pack.dataDemand?.(request.id);
      const active = client;
      const dump = await snapshots.get(
        JSON.stringify([identity, demand]),
        request.signal,
        (signal) =>
          demand !== undefined || signal !== undefined
            ? active.fetchDump(identity, {
                widget: request.id,
                ...(signal === undefined ? {} : { signal }),
              })
            : active.fetchDump(identity),
      );
      request.signal?.throwIfAborted();
      const card = await pack.buildCard(request.id, dump, request.theme);
      request.signal?.throwIfAborted();
      const animated =
        request.inputs.animated ??
        (request.config.animated ||
          ("animate" in request.options && request.options.animate === true));
      const { contents, extension } = await renderCard(
        card,
        request.config.format,
        { animated, signal: request.signal },
      );
      return rendered(request.id, filenameOf(request), extension, contents);
    } catch (error: unknown) {
      request.signal?.throwIfAborted();
      const mapped = mapRenderError(error);
      logWorkflowWarning({
        message: `${pack.id} ${request.id} fail_widget`,
        group: `${pack.id} ${request.id}`,
      });
      return { id: request.id, ...mapped };
    }
  };
}

function filenameOf(request: WidgetRenderRequest): string {
  const { options } = request;
  if (
    "filename" in options &&
    typeof options.filename === "string" &&
    options.filename.trim() !== ""
  ) {
    return options.filename;
  }
  return request.id;
}

function rendered(
  id: WidgetId,
  filename: string,
  extension: string,
  contents: string | Uint8Array,
): WidgetRenderResult {
  return {
    id,
    outcome: "render",
    files: [
      {
        path: `${filename}.${extension}`,
        contents,
      },
    ],
  };
}
