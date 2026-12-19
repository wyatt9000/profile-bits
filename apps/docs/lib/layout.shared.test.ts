import { isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { baseOptions } from "./layout.shared";

describe("baseOptions", () => {
  it("keeps the home link name alongside a decorative 20px brand mark", () => {
    const { nav } = baseOptions();
    expect(nav?.url).toBe("/");
    if (!isValidElement(nav?.title)) throw new Error("Missing brand wordmark");
    const html = renderToStaticMarkup(nav.title);
    const image = html.match(/<img\b[^>]*>/)?.[0];
    expect(image).toContain('src="/brand/profile-bits.svg"');
    expect(image).toContain('alt=""');
    expect(image).toContain('width="20"');
    expect(image).toContain('height="20"');
    expect(html).toContain("/>Profile Bits</span>");
    expect(html).not.toContain("<a ");
  });

  it("uses one Playground entry and gives both links decorative icons", () => {
    const options = baseOptions();
    const links = (options.links ?? []).flatMap((link) =>
      "url" in link && "text" in link
        ? [{ url: link.url, html: renderToStaticMarkup(link.text) }]
        : [],
    );
    expect(links.map(({ url }) => url)).toEqual(["/docs", "/generate"]);
    expect(links[0]?.html).toContain("</svg>Docs</span>");
    expect(links[1]?.html).toContain("</svg>Playground</span>");
    for (const { html } of links) {
      expect(html).toContain('<svg aria-hidden="true" focusable="false"');
      expect(html).toContain('stroke="currentColor"');
    }
  });
});
