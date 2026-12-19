import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { createElement } from "react";

// The Fumadocs desktop header renders the text node but omits a main link's icon prop.
function navLabel(text: string, path: string) {
  return createElement(
    "span",
    { className: "inline-flex items-center gap-2 whitespace-nowrap" },
    createElement(
      "svg",
      {
        "aria-hidden": true,
        focusable: "false",
        className: "size-4 shrink-0",
        width: 16,
        height: 16,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
      },
      createElement("path", { d: path }),
    ),
    text,
  );
}

/** Shared site navigation; both editor modes live under one Playground entry. */
export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: createElement(
        "span",
        { className: "inline-flex items-center gap-2 whitespace-nowrap" },
        createElement("img", {
          src: "/brand/profile-bits.svg",
          alt: "",
          width: 20,
          height: 20,
          className: "size-5 shrink-0",
        }),
        "Profile Bits",
      ),
      url: "/",
    },
    githubUrl: "https://github.com/wyatt9000/profile-bits",
    links: [
      {
        text: navLabel(
          "Docs",
          "M12 7v14M3 4h4a5 5 0 0 1 5 5 5 5 0 0 1 5-5h4v14h-4a5 5 0 0 0-5 3 5 5 0 0 0-5-3H3z",
        ),
        url: "/docs",
      },
      {
        text: navLabel(
          "Playground",
          "M9 3h6m-5 0v7l-5 8a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-8V3M8 15h8",
        ),
        url: "/generate",
      },
    ],
  };
}
