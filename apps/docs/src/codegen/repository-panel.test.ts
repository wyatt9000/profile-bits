import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EditorRequest } from "../editor/route-state";
import type { PreviewWidgetId } from "../preview/types";
import RepositoryPanel from "./repository-panel";

const request: EditorRequest = {
  scope: "plugin",
  plugin: "rss",
  user: "",
  format: "svg",
  theme: "dark",
  output_pair: true,
  options: { feed: { url: "https://example.org/feed.xml" } },
};
const latestUrl = "https://example.org/latest.xml";

function renderPanel(
  latest_url: string,
  enabled: readonly PreviewWidgetId[] = ["latest"],
) {
  return renderToStaticMarkup(
    createElement(RepositoryPanel, {
      request,
      enabled,
      sources: { latest_url },
      settings: undefined,
      onSourcesChange: () => {},
      onSettingsChange: () => {},
    }),
  );
}

function copyLabels(html: string) {
  return [
    ...html.matchAll(
      /<button[^>]*data-slot="copy-button"[^>]*aria-label="([^"]+)"/g,
    ),
  ].map(([, label]) => label);
}

describe("RSS repository panel", () => {
  it("discloses both outputs by the latest URL field before the copy rail", () => {
    const html = renderPanel(latestUrl);
    const input = html.match(/<input[^>]*name="latest_url"[^>]*>/)?.[0];
    expect(input).toContain(`value="${latestUrl}"`);
    const id = input?.match(/ id="([^"]+)"/)?.[1];
    const descriptionId = input?.match(/ aria-describedby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(descriptionId).toBeTruthy();
    expect(html).toContain(`for="${id}">Latest article feed URL</label>`);
    const description = html.slice(
      html.indexOf(`id="${descriptionId}"`),
      html.indexOf('data-slot="code-rail" aria-label='),
    );
    expect(description).toContain(
      "Latest article (latest) and the required RSS feed (feed) using this URL",
    );
    expect(description).toContain(
      "Output files: feed.svg, feed-dark.svg, latest.svg, latest-dark.svg.",
    );
    expect(copyLabels(html)).toEqual(["Copy", "Copy", "Copy"]);
    expect(html).not.toContain("Setup needs attention");
  });

  it.each(["", "http://example.org/latest.xml"])(
    "labels copies as examples when the latest URL is %j",
    (url) => {
      const html = renderPanel(url);
      expect(html).toContain("Setup needs attention:");
      expect(html).toContain(
        "Complete setup before using these example files.",
      );
      expect(copyLabels(html)).toEqual([
        "Copy example",
        "Copy example",
        "Copy example",
      ]);
    },
  );

  it("tells users that an explicitly selected feed keeps its own URL", () => {
    const html = renderPanel(latestUrl, ["feed", "latest"]);
    expect(html).toContain("The selected RSS feed (feed) keeps its own URL.");
    expect(html).not.toContain("the required RSS feed (feed) using this URL");
    expect(copyLabels(html)).toEqual(["Copy", "Copy", "Copy"]);
  });
});
