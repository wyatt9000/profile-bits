import {
  prepareRenderImages,
  render,
  renderSvg,
  renderWasmLayout,
} from "@profile-bits/renderer";
import { expect, it, vi } from "vitest";
import { fitCardText } from "../../../card-text.js";
import { buildRepoCard } from "./render.js";

it("fits by advance and marks missing glyphs without splitting graphemes", () => {
  expect(fitCardText("iiiiiiiiii", 80, 16)).toBe("iiiiiiiiii");
  expect(fitCardText("WWWWWWWWWW", 80, 16)).toBe("WWWW…");
  expect(fitCardText("Cafe\u0301 👩‍💻東京 мир", 250, 16)).toBe("Café [?] мир");
});

it("preserves the full name, keeps both halves visible and handles unavailable avatars", async () => {
  const fullName = `${"W".repeat(39)}/project-${"W".repeat(65)}`;
  const description = "Café 👩‍💻東京 мир";
  const { node } = await buildRepoCard({
    payload: {
      repository: {
        fullName,
        description,
        ownerAvatarUrl: "https://example.org/avatar",
        openIssuesCount: 0,
      },
    },
  });
  const labels = JSON.stringify(node);
  expect(labels).toContain("…/project-");
  expect(labels).toContain("Café [?] мир");
  expect(labels).toContain(`"aria-label":"${fullName}"`);
  expect(labels).toContain(`"aria-label":"${description}"`);
  expect(labels).toContain('"text":"0"');
  const svg = await renderSvg(node);
  expect(svg).toContain(fullName);
  expect(svg).toContain(description);
  const load = vi.fn(async () => undefined);
  const images = await prepareRenderImages(node, load);
  expect(load).toHaveBeenCalledOnce();
  expect(images).toEqual([]);
  expect(labels).toContain('"text":"W"');
  expect((await render(node, "png", { images })).length).toBeGreaterThan(0);
  expect((await renderWasmLayout(node, { images })).length).toBeGreaterThan(0);
});

it("renders all six requested metrics even with long words and a zero count", async () => {
  const repository = {
    fullName: "owner/name",
    stargazersCount: 1200,
    forksCount: 420,
    subscribersCount: 83,
    license: "MIT",
    language: "TypeScript",
    openIssuesCount: 0,
    description: "W".repeat(90),
  };
  const options = {
    include: [
      "stars",
      "forks",
      "watchers",
      "issues",
      "license",
      "language",
    ] as const,
  };
  const card = async (fields: object) =>
    (
      await buildRepoCard({
        payload: { repository: { ...repository, ...fields } },
        options: { include: [...options.include] },
      })
    ).node;
  const node = await card({});
  const baseline = Buffer.from(await render(node, "png"));
  for (const field of [
    { stargazersCount: 201 },
    { forksCount: 202 },
    { subscribersCount: 203 },
    { openIssuesCount: 204 },
    { license: "Unlicense" },
    { language: "Rust" },
  ]) {
    expect(
      baseline.equals(await render(await card(field), "png")),
      JSON.stringify(field),
    ).toBe(false);
  }
});
