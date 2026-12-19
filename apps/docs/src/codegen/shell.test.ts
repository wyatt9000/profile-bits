import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  pathname: "/playground/github",
  query: "",
  push: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string;
    children?: import("react").ReactNode;
    prefetch?: boolean | null;
  }) => createElement("a", { href, ...rest }, children),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => ({ push: navigation.push }),
}));

import {
  PLAYGROUND_PLUGIN,
  PlaygroundShell,
  playgroundHref,
  pluginFromPathname,
  requestFromLocation,
  widgetFromPathname,
} from "./shell";

const LAYOUT_URL = new URL("../../app/playground/layout.tsx", import.meta.url);

describe("playground layout (server)", () => {
  it("is a server layout with no client directive", async () => {
    const source = await readFile(LAYOUT_URL, "utf8");

    expect(source).not.toContain("use client");
    expect(source).toContain("PlaygroundShell");
    expect(source).toContain("HomeLayout");
    expect(source).toContain("baseOptions");
    expect(source).toContain('title: "Playground"');
    expect(source).not.toContain("app/generate");
    expect(source).not.toContain("/playground/generate");
    expect(source).not.toContain("source-drop");
  });
});

describe("pluginFromPathname", () => {
  it("honors the route pack and falls back to github", () => {
    expect(pluginFromPathname("/playground")).toBe("github");
    expect(pluginFromPathname("/playground/github")).toBe("github");
    expect(pluginFromPathname("/playground/wakatime")).toBe("wakatime");
    expect(pluginFromPathname("/playground/rss")).toBe("rss");
    expect(pluginFromPathname("/playground/http")).toBe("http");
    expect(pluginFromPathname("/playground/github/stats")).toBe("github");
    expect(pluginFromPathname("/playground/wakatime/coding")).toBe("wakatime");
    expect(pluginFromPathname("/playground/chess")).toBe("chess");
    expect(PLAYGROUND_PLUGIN).toBe("github");
  });
});

describe("playgroundHref", () => {
  it("builds pack and widget playground paths", () => {
    expect(playgroundHref("github")).toBe("/playground/github");
    expect(playgroundHref("wakatime")).toBe("/playground/wakatime");
    expect(playgroundHref("rss", "feed")).toBe("/playground/rss/feed");
    expect(playgroundHref("http", "chips")).toBe("/playground/http/chips");
    expect(playgroundHref("github", "coding")).toBe("/playground/github");
  });
});

describe("widgetFromPathname", () => {
  it("reads pack-local widget ids from the playground path", () => {
    expect(widgetFromPathname("/playground/github")).toBeUndefined();
    expect(widgetFromPathname("/playground/github/demo")).toBe("demo");
    expect(widgetFromPathname("/playground/github/stats")).toBe("stats");
    expect(widgetFromPathname("/playground/github/languages")).toBe(
      "languages",
    );
    expect(widgetFromPathname("/playground/github/repo")).toBe("repo");
    expect(widgetFromPathname("/playground/github/coding")).toBeUndefined();
    expect(widgetFromPathname("/playground/wakatime/coding")).toBe("coding");
    expect(widgetFromPathname("/playground/rss/feed")).toBe("feed");
    expect(widgetFromPathname("/playground/http/json")).toBe("json");
    expect(widgetFromPathname("/playground/http/chips")).toBe("chips");
    expect(widgetFromPathname("/playground/http/repo")).toBeUndefined();
  });
});

describe("playground request navigation", () => {
  it("uses the widget path even when query scope, pack, and widget disagree", () => {
    const query = new URLSearchParams({
      scope: "plugin",
      plugin: "github",
      enabled: '["stats"]',
      widget: "demo",
      theme: "catppuccin-mocha",
      options: JSON.stringify({ feed: { limit: 4 } }),
    });
    expect(requestFromLocation(query, "/playground/rss/feed")).toEqual({
      scope: "widget",
      plugin: "rss",
      widget: "feed",
      format: "svg",
      theme: "catppuccin-mocha",
      options: { feed: { limit: 4 } },
      output_pair: false,
      user: "",
    });
  });

  it("keeps pack scope and restores explicit selections from same-path history", () => {
    const path = "/playground/github";
    const packSearch = "scope=plugin&plugin=github";
    const conflicting = requestFromLocation(
      "scope=widget&plugin=github&widget=repo",
      path,
    );
    expect(conflicting).toMatchObject({ scope: "plugin", enabled: ["demo"] });
    expect(conflicting).not.toHaveProperty("widget");
    expect(
      requestFromLocation(`${packSearch}&enabled=["languages","stats"]`, path),
    ).toMatchObject({
      scope: "plugin",
      enabled: ["stats", "languages"],
    });
    expect(requestFromLocation(`${packSearch}&enabled=[]`, path)).toMatchObject(
      {
        scope: "plugin",
        enabled: [],
      },
    );
  });

  it("validates a selection against the path's pack even without a matching query pack", () => {
    const query = new URLSearchParams({
      scope: "widget",
      plugin: "github",
      widget: "stats",
      enabled: '["json"]',
    });
    expect(requestFromLocation(query, "/playground/http")).toMatchObject({
      scope: "plugin",
      plugin: "http",
      enabled: ["json"],
    });
    query.delete("plugin");
    expect(requestFromLocation(query, "/playground/rss")).toMatchObject({
      scope: "plugin",
      plugin: "rss",
      enabled: ["feed"],
    });
  });
});

describe("Playground editor entry", () => {
  it.each([
    ["/generate/github/stats", "", "image"],
    ["/playground/github/stats", "mode=image", "image"],
    ["/playground/github/stats", "", "repository"],
    ["/generate/github/stats", "mode=repository", "repository"],
  ])("orders keyboard stops for %s?%s", (pathname, query, mode) => {
    navigation.pathname = pathname;
    navigation.query = query;
    const html = renderToStaticMarkup(createElement(PlaygroundShell));
    const slots = Array.from(
      html.matchAll(
        /<(?:aside|section|div)\b[^>]*data-slot="(playground-tuners|playground-stage|quick-edit)"/g,
      ),
      (match) => match[1],
    );
    expect(slots).toEqual(
      mode === "image"
        ? ["playground-stage", "quick-edit", "playground-tuners"]
        : ["playground-tuners", "playground-stage"],
    );
  });

  it("uses the same editor in repository mode by default", () => {
    navigation.pathname = "/playground/github";
    navigation.query = "";
    const html = renderToStaticMarkup(createElement(PlaygroundShell));
    expect(html).toContain('data-editor-mode="repository"');
    expect(html).toContain('data-slot="preview-stage"');
    expect(html).toContain("<h1>Playground · github</h1>");
    expect(html).toContain("Repository setup");
    expect(html).not.toContain('data-slot="cross-link"');
    expect(html).not.toContain("source-drop");
  });

  it("keeps the selected pack when opening Image mode", () => {
    navigation.pathname = "/playground/chess/game";
    navigation.query = "mode=image";
    const html = renderToStaticMarkup(createElement(PlaygroundShell));
    expect(html).toContain('data-editor-mode="image"');
    expect(html).toContain('data-plugin="chess"');
    expect(html).not.toContain('data-slot="code-rail"');
  });
});
