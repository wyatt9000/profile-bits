import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FIRST_PARTY_PLUGIN_IDS,
  FIRST_PARTY_WIDGET_IDS,
} from "@profile-bits/core";
import { describe, expect, it } from "vitest";
import { catalogEntries } from "@/app/generate/catalog/page";
import { validateEnabledWidgets } from "@/src/preview/preview-registry";
import {
  PREVIEW_GITHUB_WIDGET_IDS,
  PREVIEW_PLUGIN_IDS,
  PREVIEW_WIDGET_IDS,
  PREVIEW_WIDGETS_BY_PLUGIN,
} from "@/src/preview/types";

const SRC_DIR = dirname(fileURLToPath(import.meta.url));
const DESIGN_MD = join(SRC_DIR, "../../../DESIGN.md");
const DOCS_AGENTS_MD = join(SRC_DIR, "../AGENTS.md");

const EMBED_CLAIM_RE =
  /POST \/api\/preview is (?:a |an )?(?:stable |public )?embed/i;

function loadHonestyDocs(): { design: string; agents: string } {
  return {
    design: readFileSync(DESIGN_MD, "utf8"),
    agents: readFileSync(DOCS_AGENTS_MD, "utf8"),
  };
}

describe("docs honesty (DESIGN.md + apps/docs/AGENTS.md)", () => {
  it("uses the registered catalog for playground and gallery links", () => {
    expect(PREVIEW_PLUGIN_IDS).toEqual(FIRST_PARTY_PLUGIN_IDS);
    expect(PREVIEW_WIDGET_IDS).toEqual(FIRST_PARTY_WIDGET_IDS);
    expect(Object.keys(PREVIEW_WIDGETS_BY_PLUGIN)).toEqual(
      FIRST_PARTY_PLUGIN_IDS,
    );

    const entries = catalogEntries();
    const packs = entries.filter(({ kind }) => kind === "plugin");
    const widgets = entries.filter(({ kind }) => kind === "widget");
    expect(packs.map(({ href }) => href)).toEqual(
      FIRST_PARTY_PLUGIN_IDS.map((id) => `/generate/${id}`),
    );
    expect(widgets.map(({ id }) => id).sort()).toEqual(
      [...FIRST_PARTY_WIDGET_IDS].sort(),
    );
    expect(widgets.map(({ href }) => href)).toEqual(
      FIRST_PARTY_PLUGIN_IDS.flatMap((id) =>
        PREVIEW_WIDGETS_BY_PLUGIN[id].map(
          (widget) => `/generate/${id}/${widget}`,
        ),
      ),
    );
  });

  it("accepts only GitHub widgets in the GitHub pack", () => {
    expect(PREVIEW_WIDGETS_BY_PLUGIN.github).toEqual(PREVIEW_GITHUB_WIDGET_IDS);
    expect(
      validateEnabledWidgets(PREVIEW_GITHUB_WIDGET_IDS, [
        "repo",
        "contributions",
      ]),
    ).toEqual(["repo", "contributions"]);
    expect(
      validateEnabledWidgets(PREVIEW_GITHUB_WIDGET_IDS, ["stats", "coding"]),
    ).toBeUndefined();
  });

  it("states preview is not an embed API and GET stays 405", () => {
    const { design, agents } = loadHonestyDocs();

    for (const source of [design, agents]) {
      expect(source).toContain("POST /api/preview");
      expect(source).toContain("not a stable embed API");
      expect(source).toContain("GET /api/preview");
      expect(source).toContain("405");
      expect(source).not.toMatch(EMBED_CLAIM_RE);
    }

    expect(design).toContain(
      "Don't document `POST /api/preview` as an embed API",
    );
    expect(agents).toContain("still not an embed API");
    expect(agents).toContain("Do not cache or document it as an embed");
  });

  it("drops the github-only playground freeze", () => {
    const { design, agents } = loadHonestyDocs();

    for (const source of [design, agents]) {
      expect(source).not.toContain("No `/playground/wakatime`");
      expect(source).not.toContain("No `/playground/rss`");
      expect(source).not.toContain("Rss has no playground route");
      expect(source).not.toContain("seven widgets");
      expect(source).not.toContain("fixtures-only chips explorer");
      expect(source).not.toContain("**Zero live URLs.**");
    }

    expect(design).toContain(
      "`/playground` landing still opens `/playground/github`",
    );
    expect(agents).toContain("`/playground` redirects to `/playground/github`");
    expect(design).toContain("non-empty fixtures");
    expect(agents).toContain("non-empty fixtures");
    expect(design).toContain("Optional live");
    expect(agents).toContain("Optional live");
  });
});
