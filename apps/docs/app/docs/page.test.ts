import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/docs-source", async () => {
  const { loader } = await import("fumadocs-core/source");
  const githubPageData = {
    title: "GitHub pack",
    description: "Configure the GitHub widgets.",
    async load() {
      return {
        body: () => createElement("h2", { id: "widgets" }, "Widgets"),
        toc: [{ title: "Widgets", url: "#widgets", depth: 2 }],
        structuredData: {
          headings: [{ id: "widgets", content: "Widgets" }],
          contents: [{ heading: "widgets", content: "Contribution calendar" }],
        },
      };
    },
  };

  return {
    docsSource: loader({
      baseUrl: "/docs",
      source: {
        files: [
          {
            type: "page",
            path: "index.mdx",
            data: {
              title: "Profile Bits documentation",
              description: "Create widgets for a GitHub profile.",
              structuredData: { headings: [], contents: [] },
            },
          },
          {
            type: "page",
            path: "github.mdx",
            data: githubPageData,
          },
        ],
      },
    }),
  };
});

vi.mock("fumadocs-ui/layouts/docs/page", async (importOriginal) => ({
  ...(await importOriginal<typeof import("fumadocs-ui/layouts/docs/page")>()),
  DocsPage: ({
    children,
    toc,
  }: {
    children: ReactNode;
    toc: { url: string }[];
  }) => createElement("article", { "data-toc": toc[0]?.url }, children),
  EditOnGitHub: ({ href }: { href: string }) => createElement("a", { href }),
}));

vi.mock("next/navigation", () => ({
  notFound() {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
  },
}));

import { GET as getSearchResults } from "../api/search/route";
import DocumentationPage, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
} from "./[[...slug]]/page";

describe("documentation routes", () => {
  it("builds the docs index and named pages from the content source", async () => {
    expect(dynamicParams).toBe(false);
    expect(generateStaticParams()).toEqual(
      expect.arrayContaining([{ slug: [] }, { slug: ["github"] }]),
    );

    await expect(
      generateMetadata({ params: Promise.resolve({}) }),
    ).resolves.toEqual({
      title: "Profile Bits documentation",
      description: "Create widgets for a GitHub profile.",
    });
    await expect(
      generateMetadata({ params: Promise.resolve({ slug: ["github"] }) }),
    ).resolves.toEqual({
      title: "GitHub pack",
      description: "Configure the GitHub widgets.",
    });
  });

  it("renders source content, its table of contents, and the GitHub edit link", async () => {
    const html = renderToStaticMarkup(
      await DocumentationPage({
        params: Promise.resolve({ slug: ["github"] }),
      }),
    );

    expect(html).toContain("GitHub pack</h1>");
    expect(html).toContain('data-toc="#widgets"');
    expect(html).toContain('<h2 id="widgets">Widgets</h2>');
    expect(html).toContain(
      'href="https://github.com/wyatt9000/profile-bits/edit/main/apps/docs/content/docs/github.mdx"',
    );
  });

  it("returns not found for an unregistered slug", async () => {
    const params = Promise.resolve({ slug: ["missing"] });

    await expect(DocumentationPage({ params })).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK;404",
    );
    await expect(generateMetadata({ params })).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK;404",
    );
  });
});

describe("GET /api/search", () => {
  it("indexes lazily loaded MDX text under its heading URL", async () => {
    const response = await getSearchResults(
      new Request("http://localhost/api/search?query=contribution%20calendar"),
    );

    expect(response.ok).toBe(true);
    await expect(response.json()).resolves.toContainEqual(
      expect.objectContaining({ url: "/docs/github#widgets" }),
    );
  });

  it("returns an empty result when no search query is supplied", async () => {
    const response = await getSearchResults(
      new Request("http://localhost/api/search"),
    );

    await expect(response.json()).resolves.toEqual([]);
  });
});
