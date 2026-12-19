import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { Text, Theme } from "../packages/bits/src/index.ts";
import { playgroundFieldsSnapshotPath } from "../packages/core/src/codegen/docs-cli.ts";
import type { PlaygroundField } from "../packages/core/src/codegen/docs-fields.ts";
import { parseConfig } from "../packages/core/src/parse-config.ts";
import { themeMembersFor } from "../packages/core/src/themes-for.ts";
import { fromJsx, renderSvg } from "../packages/renderer/src/index.ts";
import { normalizeHex } from "../packages/themes/src/hex.ts";
import {
  COLOR_ROLES,
  contrastRatio,
  NAMED_THEME_IDS,
  polarityFromHex,
  resolveTheme,
  THEME_FONT,
  THEME_ROLES,
  type ThemeFlavor,
} from "../packages/themes/src/index.ts";

const TEMPLATE = new URL(
  "../.agents/profile-bits/skills/author-palette/templates/Palette.template",
  import.meta.url,
);
const THEME_TYPES = new URL("../packages/themes/src/types.ts", import.meta.url);
const FAMILY_ID = "authoring-probe";
const VALUES: Record<string, string> = {
  FAMILY_CONSTANT: "AUTHORING_PROBE",
  FAMILY_ID,
  DARK_ID: `${FAMILY_ID}-dark`,
  DARK_LABEL: "Probe Dark",
  DARK_LICENSE: "MIT",
  DARK_SOURCE_URL: "https://example.invalid/authoring-probe/dark",
  DARK_BACKGROUND_HEX: "#101018",
  DARK_SURFACE_HEX: "#181820",
  DARK_FOREGROUND_HEX: "#f5f5f5",
  DARK_SUBDUED_HEX: "#c1c1c7",
  DARK_EMPHASIS_HEX: "#adc9ff",
  DARK_OUTLINE_HEX: "#45454f",
  LIGHT_ID: `${FAMILY_ID}-light`,
  LIGHT_LABEL: "Probe Light",
  LIGHT_LICENSE: "MIT",
  LIGHT_SOURCE_URL: "https://example.invalid/authoring-probe/light",
  LIGHT_BACKGROUND_HEX: "#f9f9ff",
  LIGHT_SURFACE_HEX: "#eeeeff",
  LIGHT_FOREGROUND_HEX: "#161620",
  LIGHT_SUBDUED_HEX: "#484858",
  LIGHT_EMPHASIS_HEX: "#244482",
  LIGHT_OUTLINE_HEX: "#9494a0",
};

describe("offline palette authoring", () => {
  it("typechecks and renders both polarities of a filled family template", async () => {
    const template = await readFile(TEMPLATE, "utf8");
    const source = template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
      const value = VALUES[key];
      if (value === undefined)
        throw new Error(`Unknown palette placeholder: ${key}`);
      return value;
    });
    expect(source).not.toContain("{{");

    const root = await mkdtemp(
      join(tmpdir(), "profile-bits-authoring-palette-"),
    );
    try {
      await mkdir(join(root, "families"));
      const familyPath = join(root, "families", `${FAMILY_ID}.ts`);
      const outDir = join(root, "out");
      await Promise.all([
        copyFile(THEME_TYPES, join(root, "types.ts")),
        writeFile(join(root, "package.json"), '{"type":"module"}'),
        writeFile(familyPath, source),
      ]);
      const program = ts.createProgram([familyPath], {
        outDir,
        target: ts.ScriptTarget.ES2024,
        module: ts.ModuleKind.NodeNext,
        strict: true,
        noEmitOnError: true,
        rewriteRelativeImportExtensions: true,
        types: [],
      });
      const emitted = program.emit();
      expect(
        emitted.diagnostics.map((diagnostic) =>
          ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        ),
      ).toEqual([]);
      expect(emitted.emitSkipped).toBe(false);

      const js = pathToFileURL(join(outDir, "families", `${FAMILY_ID}.js`));
      const {
        AUTHORING_PROBE_FLAVORS,
      }: { AUTHORING_PROBE_FLAVORS: readonly ThemeFlavor[] } = await import(
        /* @vite-ignore */ js.href
      );
      const registry = Object.fromEntries(
        AUTHORING_PROBE_FLAVORS.map((flavor) => [flavor.id, flavor]),
      );
      expect(AUTHORING_PROBE_FLAVORS).toHaveLength(2);
      expect(Object.keys(registry).sort()).toEqual([
        VALUES.DARK_ID,
        VALUES.LIGHT_ID,
      ]);
      expect(
        AUTHORING_PROBE_FLAVORS.map((flavor) => flavor.polarity).sort(),
      ).toEqual(["dark", "light"]);
      for (const flavor of AUTHORING_PROBE_FLAVORS) {
        expect(NAMED_THEME_IDS).not.toContain(flavor.id);
        expect(flavor.family).toBe(FAMILY_ID);
        expect(registry[flavor.pair]).toMatchObject({
          family: flavor.family,
          polarity: flavor.polarity === "dark" ? "light" : "dark",
        });
        const palette = resolveTheme(flavor.id, registry);
        expect(polarityFromHex(palette.bg)).toBe(flavor.polarity);
        expect(Object.keys(palette).sort()).toEqual([...THEME_ROLES].sort());
        expect(flavor.roles.font).toBe(THEME_FONT);
        expect(palette.font).toBe(THEME_FONT);
        for (const role of COLOR_ROLES) {
          expect(palette[role]).toBe(flavor.swatches[flavor.roles[role]]);
        }
        expect(
          contrastRatio(palette.text, palette.card, palette.bg),
        ).toBeGreaterThanOrEqual(4.5);
        const sample = createElement(
          Theme,
          { theme: palette },
          createElement(Text, null, flavor.label),
        );
        const svg = await renderSvg(await fromJsx(sample));
        expect(svg).toContain(flavor.label);
        const fills = Array.from(
          svg.matchAll(/\bfill="(#[\da-f]+)"/gi),
          ([, hex]) => normalizeHex(hex),
        );
        expect(fills).toEqual(
          expect.arrayContaining([palette.bg, palette.text]),
        );
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
    // This exercises the TypeScript compiler and initializes the renderer.
  }, 60_000);

  it.each([
    ["ayu-mirage", "ayu-mirage"],
    ["ayu-light", "ayu-dark"],
  ])(
    "keeps the directional Ayu pair for consumer YAML theme %s",
    (theme, dark) => {
      const config = parseConfig({
        yaml: `version: 1\ntheme: ${theme}\noutput_pair: true\nplugins: {}\n`,
      });
      expect(themeMembersFor(config)).toEqual([
        { polarity: "light", theme: "ayu-light" },
        { polarity: "dark", theme: dark },
      ]);
    },
  );

  it("keeps the committed playground theme choices in sync with the named catalog", async () => {
    const fields = JSON.parse(
      await readFile(playgroundFieldsSnapshotPath(), "utf8"),
    ) as PlaygroundField[];
    expect(
      fields.find((field) => field.path === "theme")?.enum,
      "Run just generate-docs if the named theme enum changes",
    ).toEqual([...NAMED_THEME_IDS]);
  });
});
