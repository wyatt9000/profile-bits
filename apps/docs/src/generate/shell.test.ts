import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GenerateShell } from "./shell";

const navigation = vi.hoisted(() => ({
  path: "/generate/github/stats",
  query: "",
}));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.path,
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => ({ push: vi.fn() }),
}));

function render(path: string, query = "") {
  navigation.path = path;
  navigation.query = query;
  return renderToStaticMarkup(
    createElement(
      GenerateShell,
      null,
      createElement("p", null, "Route content"),
    ),
  );
}

describe("generator workspace entry", () => {
  it("mounts the shared editor in Image mode on widget pages", () => {
    const html = render("/generate/github/stats");
    expect(html).toContain('data-editor-mode="image"');
    expect(html).toContain('data-slot="preview-stage"');
    expect(html).toContain("Repository setup");
    expect(html).toContain("Route content");
    expect(html).not.toContain('data-slot="code-rail"');
  });

  it("allows a repository-mode deep link on the same widget path", () => {
    const html = render("/generate/rss/feed", "mode=repository");
    expect(html).toContain('data-editor-mode="repository"');
    expect(html).toContain('data-plugin="rss"');
    expect(html).toContain('data-slot="preview-stage"');
  });

  it.each([
    "/generate/catalog",
    "/generate/themes",
    "/generate/bits/Bar",
    "/generate/showcase",
  ])("does not mount a widget editor on %s", (path) => {
    const html = render(path);
    expect(html).toContain("Route content");
    expect(html).not.toContain('data-slot="playground-shell"');
    expect(html).not.toContain("Repository setup");
  });
});
