import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as runtimeBits from "../packages/bits/src/index.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHANGE = join(
  ROOT,
  "openspec/changes/archive/2026-11-16-readme-card-bits",
);
const BITS_SRC = join(ROOT, "packages/bits/src");

const FROZEN_11 = [
  "Theme",
  "Frame",
  "Stack",
  "Row",
  "Text",
  "Muted",
  "Stat",
  "Bar",
  "Chip",
  "Avatar",
  "Divider",
] as const;

const APPROVED = [
  "Image",
  "Heatmap",
  "Board",
  "Icon",
  "Grid",
  "List",
  "Time",
] as const;

const REFUSED = ["Dialog", "Toast", "Popover", "Dropdown", "Command"] as const;

function readChange(relativePath: string): string {
  const absolutePath = join(CHANGE, relativePath);
  expect(existsSync(absolutePath), relativePath).toBe(true);
  return readFileSync(absolutePath, "utf8");
}

it("renders the README coding card through the shared WakaTime widget", () => {
  const assetGenerator = readFileSync(
    join(ROOT, "scripts/render-readme-assets.ts"),
    "utf8",
  );
  expect(assetGenerator).toContain("createElement(CodingWidget,");
  expect(assetGenerator).toContain(
    'toCodingViewModel(codingPayload, ["languages", "editors"], 8)',
  );
});

describe("OpenSpec change readme-card-bits", () => {
  it("archives the change and publishes bits-contract", () => {
    expect(existsSync(join(CHANGE, ".openspec.yaml"))).toBe(true);
    expect(existsSync(join(ROOT, "openspec/changes/readme-card-bits"))).toBe(
      false,
    );
    expect(existsSync(join(ROOT, "openspec/specs/bits-contract/spec.md"))).toBe(
      true,
    );
    expect(existsSync(join(ROOT, "openspec/specs/readme-card-bits"))).toBe(
      false,
    );
  });

  it("names Image Heatmap Board Icon Grid List Time and maps Cover to Image", () => {
    const proposal = readChange("proposal.md");
    const bits = readChange("specs/bits-contract/spec.md");
    const authorPlugin = readChange("specs/author-plugin/spec.md");

    for (const name of APPROVED) {
      expect(proposal).toContain(name);
      expect(bits).toContain(name);
      expect(authorPlugin).toContain(name);
    }
    expect(bits).toContain(
      "### Requirement: Approved README-card primitives are Image Heatmap Board Icon Grid List Time",
    );
    expect(bits).toContain("Ranking name Cover MUST map to `Image`");
    expect(bits).toContain("MUST NOT create `Cover.tsx`");
    expect(authorPlugin).toContain("MUST NOT create `Cover.tsx`");
    expect(authorPlugin).toContain(
      "### Requirement: Author-bit may copy Bit.template for approved README-card names",
    );
    expect(authorPlugin).toContain("templates/Bit.template");
  });

  it("keeps Frozen 11 complete-existing and protects their sources", () => {
    const proposal = readChange("proposal.md");
    const bits = readChange("specs/bits-contract/spec.md");
    const authorPlugin = readChange("specs/author-plugin/spec.md");

    expect(proposal).toContain("Frozen 11");
    expect(bits).toContain("### Requirement: Frozen 11 stay complete-existing");
    expect(bits).toContain("MUST stop as complete-existing");
    expect(bits).toContain("MUST NOT copy `Bit.template` onto Frozen 11 files");
    expect(authorPlugin).toContain(
      "MUST NOT copy `Bit.template` onto Frozen 11 files",
    );
    for (const name of FROZEN_11) {
      expect(bits).toContain(`\`${name}\``);
      expect(existsSync(join(BITS_SRC, `${name}.tsx`))).toBe(true);
      expect(runtimeBits).toHaveProperty(name, expect.any(Function));
      expect(runtimeBits.BIT_EXPORTS).toContain(name);
    }
  });

  it("refuses Dialog Toast Popover Dropdown Command", () => {
    const proposal = readChange("proposal.md");
    const bits = readChange("specs/bits-contract/spec.md");
    const authorPlugin = readChange("specs/author-plugin/spec.md");

    for (const name of REFUSED) {
      expect(proposal).toContain(name);
      expect(bits).toContain(name);
      expect(authorPlugin).toContain(name);
      expect(existsSync(join(BITS_SRC, `${name}.tsx`))).toBe(false);
    }
    expect(bits).toContain("### Requirement: Overlay primitives stay refused");
    expect(authorPlugin).toContain(
      "### Requirement: Author-bit refuses overlay primitives",
    );
    expect(authorPlugin).toContain("MUST NOT create `author-dialog`");
  });

  it("lands the approved README-card sources and keeps Cover absent", () => {
    const bits = readChange("specs/bits-contract/spec.md");

    expect(bits).toContain(
      "### Requirement: Approved README-card sources are exported",
    );
    expect(existsSync(join(BITS_SRC, "Cover.tsx"))).toBe(false);
    for (const name of APPROVED) {
      expect(existsSync(join(BITS_SRC, `${name}.tsx`))).toBe(true);
      expect(runtimeBits).toHaveProperty(name, expect.any(Function));
      expect(runtimeBits.BIT_EXPORTS).toContain(name);
    }
    for (const name of ["Cover", ...REFUSED]) {
      expect(runtimeBits).not.toHaveProperty(name);
      expect(runtimeBits.BIT_EXPORTS).not.toContain(name);
    }
  });

  it("keeps bits Takumi-safe, out of yaml, and without flatten or first-party ids", () => {
    const proposal = readChange("proposal.md");
    const bits = readChange("specs/bits-contract/spec.md");
    const authorPlugin = readChange("specs/author-plugin/spec.md");

    expect(bits).toContain(
      "### Requirement: Bits stay Takumi-safe and out of yaml",
    );
    expect(bits).toContain("`div` / `span` / `img`");
    expect(bits).toContain("MUST NOT import `react-dom`");
    expect(bits).toContain(
      "MUST NEVER put `bits:` in `.github/profile-bits.yml`",
    );
    const current = readFileSync(
      join(ROOT, "openspec/specs/bits-contract/spec.md"),
      "utf8",
    );
    expect(current).toContain(
      "MUST NEVER put `bits:` in `.github/profile-bits.yml`",
    );
    expect(bits).toContain("plugin_<plugin>_<widget>_<option>");
    expect(bits).toContain("MUST NOT append `FIRST_PARTY_PLUGIN_IDS`");
    expect(proposal).toContain("plugin_<plugin>_<widget>_<option>");
    expect(authorPlugin).toContain("plugin_<plugin>_<widget>_<option>");
    expect(authorPlugin).toContain(
      "MUST NOT run `author-integration add` for github, wakatime, rss, or http",
    );
    expect(authorPlugin).toContain("POST /api/preview");
    expect(authorPlugin).toContain("not a public embed API");
  });

  it("distinguishes Image Heatmap Board Grid and keeps starter bitsUsed six", () => {
    const bits = readChange("specs/bits-contract/spec.md");
    const authorPlugin = readChange("specs/author-plugin/spec.md");
    const design = readChange("design.md");

    expect(bits).toContain("### Requirement: Image is rectangular cover art");
    expect(bits).toContain("### Requirement: Heatmap is a day grid");
    expect(bits).toContain("### Requirement: Board is an 8x8 grid");
    expect(bits).toContain("MUST NOT be a chess `Board`");
    expect(bits).toContain("MUST NOT specialize into `Heatmap` or `Board`");
    expect(authorPlugin).toContain(
      "Starter `BITS_USED` for new packs MUST remain Theme, Frame, Stack, Row, Text, and Muted",
    );
    expect(design).toContain("W3-B-02");
    expect(design).toContain("docs-full-catalog-playground");
    expect(design).toContain("MUST NOT edit `openspec/specs/**` until archive");
  });
});
