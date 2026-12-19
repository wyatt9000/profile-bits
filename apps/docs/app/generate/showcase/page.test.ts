import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ProfileShowcasePage from "./page";

const examples = [
  {
    title: "Featured project",
    route: "github/repo",
    summary: /octocat\/Hello-World.*Stars: 2,000.*Forks: 1,400.*Open issues: 3/,
  },
  {
    title: "Latest article",
    route: "rss/latest",
    summary: /Atom Item 1.*example\.com.*2026-08-16.*Atom summary 1/,
  },
  {
    title: "Contribution activity",
    route: "github/contributions",
    summary:
      /2 calendar weeks.*Total reported by the fixture: 1,600 contributions/,
  },
  {
    title: "Coding activity",
    route: "wakatime/coding",
    summary: /Aug 19, 2026.*Aug 26, 2026.*3 hrs 25 mins.*TypeScript/,
  },
];

function renderShowcase() {
  return renderToStaticMarkup(createElement(ProfileShowcasePage));
}

describe("/generate/showcase", () => {
  it("serves one readable HTML summary before each illustrative image, with configuration links", () => {
    const html = renderShowcase();
    expect(html).toContain(
      '<h1 id="profile-card-showcase-title">Profile card showcase</h1>',
    );
    expect(html).toContain('href="/generate/catalog">All widgets</a>');

    const cards = Array.from(
      html.matchAll(/<article>(.*?)<\/article>/gs),
      ([, card]) => card,
    );
    expect(cards).toHaveLength(examples.length);
    for (const { title, route, summary } of examples) {
      const card =
        cards.find((markup) => markup.startsWith(`<h2>${title}</h2>`)) ?? "";
      const lead = card.match(/<\/h2><p>(.*?)<\/p><picture>/)?.[1] ?? "";
      expect(lead).toMatch(summary);

      const image = card.match(/<picture>(.*?)<\/picture>/)?.[1] ?? "";
      const widget = route.split("/")[1];
      const asset = `/showcase/readme-showcase-${widget}`;
      expect(image).toContain('media="(prefers-color-scheme: dark)"');
      expect(image).toContain(`srcSet="${asset}.png"`);
      expect(image).toContain(`src="${asset}-light.png"`);
      expect(image).toContain('alt=""');
      expect(image).toContain('width="480"');
      expect(image).toContain('height="160"');

      const name = title.toLowerCase();
      expect(card).toContain(`href="/generate/${route}">Customize ${name}</a>`);
      expect(card).toContain(
        `href="/generate/${route}?mode=repository">Set up ${name} in a repository</a>`,
      );
    }
  });

  it("distinguishes the reported contribution total from the sampled dates and streaks", () => {
    const summary = renderShowcase()
      .match(/<h2>Contribution activity<\/h2><p>(.*?)<\/p>/)?.[1]
      ?.replace(/\s+/g, " ");

    expect(summary).toContain(
      "Sample entries span Jan 4 – 11, 2026 across 2 calendar weeks.",
    );
    expect(summary).toContain(
      "Total reported by the fixture: 1,600 contributions.",
    );
    expect(summary).toContain(
      "Sample streaks as of Jan 11, 2026: 0 days current, 2 days longest.",
    );
    expect(summary).toContain(
      "Active dates: Jan 4, 2026 (3 contributions); Jan 5, 2026 (1 contribution).",
    );
  });
});
