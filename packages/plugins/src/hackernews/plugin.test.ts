import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BIT_EXPORTS } from "@profile-bits/bits";
import { describe, expect, it } from "vitest";
import {
  deriveIntegrationUnion,
  HACKERNEWS_BITS_USED,
  hackernewsPlugin,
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

describe("hackernewsPlugin pack registry", () => {
  it("registers hn-karma and opt-in hn-stories on hackernews", () => {
    expect(hackernewsPlugin.id).toBe("hackernews");
    expect(hackernewsPlugin.title).toBe("Hacker News");
    expect(hackernewsPlugin.docsPath).toBe("hackernews");
    expect(hackernewsPlugin.widgets).toEqual(["hn-karma", "hn-stories"]);
    expect(hackernewsPlugin.defaults.widgets).toEqual(["hn-karma"]);
    expect(hackernewsPlugin.defaults.widgets).not.toContain("hn-stories");
    expect(hackernewsPlugin.defaults.widgets).not.toContain("demo");
    expect(hackernewsPlugin.integrations).toEqual(["hackernews"]);
    expect(hackernewsPlugin.integrations).toEqual(
      deriveIntegrationUnion(WIDGET_INTEGRATIONS, hackernewsPlugin.widgets),
    );
  });

  it("starts bitsUsed with the layout bits and unions imported bits", () => {
    expect(hackernewsPlugin.bitsUsed).toEqual(HACKERNEWS_BITS_USED);
    expect([...hackernewsPlugin.bitsUsed].slice(0, STARTER.length)).toEqual(
      STARTER,
    );
    const imported = new Set([
      ...bitImports(
        readFileSync(join(packDir, "widgets/hn-karma/widget.tsx"), "utf8"),
      ),
      ...bitImports(
        readFileSync(join(packDir, "widgets/hn-stories/widget.tsx"), "utf8"),
      ),
    ]);
    expect(imported.has("Stat")).toBe(true);
    expect(imported.has("Quote") || imported.has("List")).toBe(true);
    for (const name of imported) {
      expect(hackernewsPlugin.bitsUsed).toContain(name);
    }
    for (const name of hackernewsPlugin.bitsUsed) {
      expect(STARTER.includes(name) || imported.has(name)).toBe(true);
      expect(BIT_EXPORTS).toContain(name);
    }
  });
});
