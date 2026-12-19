import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const README_PATH = join(ROOT, "README.md");
const ASSETS_DIR = join(ROOT, ".github/assets");

const WIDGET_STILLS = [
  "github-demo",
  "github-stats",
  "github-languages",
  "github-repo",
  "wakatime-coding",
  "rss-feed",
  "http-json",
  "http-chips",
] as const;

const SHOWCASE_STILLS = [
  "readme-showcase-repo",
  "readme-showcase-latest",
  "readme-showcase-contributions",
  "readme-showcase-coding",
] as const;

function readme(): string {
  return readFileSync(README_PATH, "utf8");
}

function expectPicturePairs(markdown: string, ids: readonly string[]): void {
  const pictures = Array.from(
    markdown.matchAll(/<picture>[\s\S]*?<\/picture>/g),
    ([picture]) => picture,
  );
  for (const id of ids) {
    const picture = pictures.find((markup) =>
      markup.includes(`src=".github/assets/${id}.png"`),
    );
    expect(picture, id).toContain(
      `media="(prefers-color-scheme: light)" srcset=".github/assets/${id}-light.png"`,
    );
    expect(picture, id).toMatch(/<img\b[^>]*\balt="[^"]+"/);
  }
}

describe("root README", () => {
  it("shares the actual editor export with the sample slide", () => {
    const sample = "apps/docs/public/showcase/portfolio.png";
    expect(readme()).toContain(`src="${sample}"`);
    const slide = readFileSync(join(ROOT, "examples/slide.html"), "utf8");
    expect(slide).toContain(`src="../${sample}"`);
    for (const name of [sample, sample.replace(".png", "-dark.png")]) {
      const file = readFileSync(join(ROOT, name));
      expect(file.readUInt32BE(0)).toBe(0x89504e47);
      expect([file.readUInt32BE(16), file.readUInt32BE(20)]).toEqual([
        968, 328,
      ]);
    }
  });

  it("pins wyatt9000/profile-bits@v1 and never uses @main", () => {
    const body = readme();
    expect(body).toContain("wyatt9000/profile-bits@v1");
    expect(body).toMatch(/uses:\s+wyatt9000\/profile-bits@v1/);
    expect(body).not.toMatch(/uses:\s+\S+@main\b/);
    expect(body).not.toContain("profile-bits@main");
  });

  it("shows the decorative project mark in the README title", () => {
    const brand = "apps/docs/public/brand/profile-bits-32.png";
    expect(readme()).toContain(
      `# <img src="${brand}" alt="" width="32" height="32"> Profile Bits`,
    );
    expect(existsSync(join(ROOT, brand))).toBe(true);
  });

  it("embeds stills from .github/assets and not docs/assets/readme/", () => {
    const body = readme();
    expect(body).not.toContain("docs/assets/readme");
    expectPicturePairs(body, WIDGET_STILLS);
  });

  it("shows all four paired showcase cards before the expandable examples", () => {
    const gallery = readme().split("\n## Widgets\n")[1]?.split("<details>")[0];
    expect(gallery).toBeDefined();
    expectPicturePairs(gallery ?? "", SHOWCASE_STILLS);
  });

  it("keeps the showcase and widget still pairs on disk", () => {
    for (const id of [...SHOWCASE_STILLS, ...WIDGET_STILLS]) {
      expect(existsSync(join(ASSETS_DIR, `${id}.png`)), `${id}.png`).toBe(true);
      expect(
        existsSync(join(ASSETS_DIR, `${id}-light.png`)),
        `${id}-light.png`,
      ).toBe(true);
    }
  });

  it("keeps the docs fixture images aligned with the checked-in README images", () => {
    const docsAssets = join(ROOT, "apps/docs/public/showcase");
    for (const id of SHOWCASE_STILLS) {
      for (const suffix of [".png", "-light.png"]) {
        const file = `${id}${suffix}`;
        expect(
          readFileSync(join(docsAssets, file)).equals(
            readFileSync(join(ASSETS_DIR, file)),
          ),
          file,
        ).toBe(true);
      }
    }
    expect(
      readFileSync(join(docsAssets, "github-stats.png")).equals(
        readFileSync(join(ASSETS_DIR, "github-stats.png")),
      ),
    ).toBe(true);
  });

  it("documents output_pair: false as the selected flavor, not always-dark", () => {
    const body = readme();
    expect(body).toMatch(
      /With `output_pair: false` \(default\), `stats\.svg` is the \*\*selected flavor\*\*/,
    );
    expect(body).toContain(
      "`stats.svg` for light mode and `stats-dark.svg` for dark mode",
    );
    expect(body).not.toMatch(
      /With `output_pair: false` \(default\), `stats\.svg` is the \*\*dark\*\* card/,
    );
    expect(body).not.toMatch(/always-dark|always dark/i);
  });
});
