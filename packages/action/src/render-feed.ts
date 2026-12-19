import type { FeedOptions, LatestOptions } from "@profile-bits/core";
import type { RssClient, RssFeedDump } from "@profile-bits/integrations";
import { renderCard, resolveWidgetTheme } from "@profile-bits/renderer";
import {
  feedTemplate,
  sliceFeedItems,
} from "../../plugins/src/rss/widgets/feed/index.ts";
import { buildLatestCard } from "../../plugins/src/rss/widgets/latest/render.ts";
import type {
  RenderWidget,
  WidgetRenderRequest,
  WidgetRenderResult,
} from "./engine.ts";
import { mapRenderError } from "./map-render-error.ts";
import { RenderSnapshots } from "./render-snapshots.ts";
import { logWorkflowWarning } from "./workflow-log.ts";

export class UnhandledFeedWidgetError extends Error {
  override readonly name = "UnhandledFeedWidgetError";

  constructor(id: string) {
    super(`rss render adapter does not handle widget ${id}`);
  }
}

export function createFeedRenderWidget(input: {
  client: RssClient;
}): RenderWidget {
  const snapshots = new RenderSnapshots<RssFeedDump>();
  return (request) =>
    renderFeedWidget(
      {
        fetchFeed: (url) =>
          snapshots.get(url, request.signal, () => input.client.fetchFeed(url)),
      },
      request,
    );
}

async function renderFeedWidget(
  client: RssClient,
  request: WidgetRenderRequest,
): Promise<WidgetRenderResult> {
  if (request.id !== "feed" && request.id !== "latest") {
    throw new UnhandledFeedWidgetError(request.id);
  }
  const options =
    request.id === "latest" ? latestOptions(request) : feedOptions(request);
  try {
    const dump = await client.fetchFeed(options.url);
    const theme = resolveWidgetTheme(request.theme);
    const { node, stylesheets } =
      request.id === "latest"
        ? await buildLatestCard({
            items: dump,
            limit: options.limit,
            theme,
            timezone: request.config.timezone,
          })
        : {
            node: feedTemplate(sliceFeedItems(dump, options.limit), theme),
            stylesheets: [],
          };
    const animated =
      request.inputs.animated ?? (request.config.animated || options.animate);
    const { contents, extension } = await renderCard(
      node,
      request.config.format,
      { animated, stylesheets, signal: request.signal },
    );
    return {
      id: request.id,
      outcome: "render",
      files: [{ path: `${options.filename}.${extension}`, contents }],
    };
  } catch (error: unknown) {
    request.signal?.throwIfAborted();
    const mapped = mapRenderError(error);
    const group = `rss ${request.id}`;
    logWorkflowWarning({
      message: `${group} fail_widget`,
      group,
    });
    return { id: request.id, ...mapped };
  }
}

function latestOptions(request: WidgetRenderRequest): LatestOptions {
  const options = request.options;
  if (request.id !== "latest" || !("url" in options) || !("limit" in options)) {
    throw new UnhandledFeedWidgetError(request.id);
  }
  return options as LatestOptions;
}

function feedOptions(request: WidgetRenderRequest): FeedOptions {
  const options = request.options;
  if (!("url" in options) || !("limit" in options)) {
    throw new UnhandledFeedWidgetError(request.id);
  }
  return options;
}
