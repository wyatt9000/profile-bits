import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BIT_EXPORTS } from "@profile-bits/bits";
import { describe, expect, it } from "vitest";
import {
  BLUESKY_BITS_USED,
  blueskyPlugin,
  deriveIntegrationUnion,
  WIDGET_INTEGRATIONS,
} from "./plugin.js";

const packDir = dirname(fileURLToPath(import.meta.url));
const STARTER = ["Theme", "Frame", "Stack", "Row", "Text", "Muted"];

function bitImports(source: string): string[] {
  const match = source.match(
    /import\s+\{([^}]+)\}\s+from\s+"@profile-bits\/bits"/,
  );
  const body = match?.[1];
  if (body === undefined) {
    return [];
  }
  const direct = body
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  if (source.includes("<CardList")) {
    direct.push(
      ...bitImports(readFileSync(join(packDir, "../card-panel.tsx"), "utf8")),
    );
  }
  return direct;
}

describe("blueskyPlugin pack registry", () => {
  it("registers bsky-profile and opt-in bsky-posts on bluesky", () => {
    expect(blueskyPlugin.id).toBe("bluesky");
    expect(blueskyPlugin.title).toBe("Bluesky");
    expect(blueskyPlugin.docsPath).toBe("bluesky");
    expect(blueskyPlugin.widgets).toEqual(["bsky-profile", "bsky-posts"]);
    expect(blueskyPlugin.defaults.widgets).toEqual(["bsky-profile"]);
    expect(blueskyPlugin.defaults.widgets).not.toContain("bsky-posts");
    expect(blueskyPlugin.defaults.widgets).not.toContain("demo");
    expect(blueskyPlugin.integrations).toEqual(["bluesky"]);
    expect(blueskyPlugin.integrations).toEqual(
      deriveIntegrationUnion(WIDGET_INTEGRATIONS, blueskyPlugin.widgets),
    );
    expect(WIDGET_INTEGRATIONS["bsky-profile"]).toEqual(["bluesky"]);
    expect(WIDGET_INTEGRATIONS["bsky-posts"]).toEqual(["bluesky"]);
  });

  it("starts bitsUsed with the layout bits and unions imported bits", () => {
    expect(blueskyPlugin.bitsUsed).toEqual(BLUESKY_BITS_USED);
    expect([...blueskyPlugin.bitsUsed].slice(0, STARTER.length)).toEqual(
      STARTER,
    );
    const imported = new Set([
      ...bitImports(
        readFileSync(join(packDir, "widgets/bsky-profile/widget.tsx"), "utf8"),
      ),
      ...bitImports(
        readFileSync(join(packDir, "widgets/bsky-posts/widget.tsx"), "utf8"),
      ),
    ]);
    expect(imported.has("Image")).toBe(true);
    expect(imported.has("Timeline")).toBe(true);
    expect(imported.has("Stat")).toBe(true);
    expect(imported.has("List")).toBe(true);
    for (const name of imported) {
      expect(blueskyPlugin.bitsUsed).toContain(name);
    }
    for (const name of blueskyPlugin.bitsUsed) {
      expect(STARTER.includes(name) || imported.has(name)).toBe(true);
      expect(BIT_EXPORTS).toContain(name);
    }
  });
});
