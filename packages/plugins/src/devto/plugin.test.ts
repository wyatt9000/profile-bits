import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BIT_EXPORTS } from "@profile-bits/bits";
import { describe, expect, it } from "vitest";
import {
  DEVTO_BITS_USED,
  deriveIntegrationUnion,
  devtoPlugin,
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

describe("devtoPlugin pack registry", () => {
  it("registers devto-articles and opt-in devto-reactions on devto", () => {
    expect(devtoPlugin.id).toBe("devto");
    expect(devtoPlugin.title).toBe("Dev.to");
    expect(devtoPlugin.docsPath).toBe("devto");
    expect(devtoPlugin.widgets).toEqual(["devto-articles", "devto-reactions"]);
    expect(devtoPlugin.defaults.widgets).toEqual(["devto-articles"]);
    expect(devtoPlugin.defaults.widgets).not.toContain("devto-reactions");
    expect(devtoPlugin.defaults.widgets).not.toContain("demo");
    expect(devtoPlugin.integrations).toEqual(["devto"]);
    expect(devtoPlugin.integrations).toEqual(
      deriveIntegrationUnion(WIDGET_INTEGRATIONS, devtoPlugin.widgets),
    );
  });

  it("starts bitsUsed with the layout bits and unions imported bits", () => {
    expect(devtoPlugin.bitsUsed).toEqual(DEVTO_BITS_USED);
    expect([...devtoPlugin.bitsUsed].slice(0, STARTER.length)).toEqual(STARTER);
    const imported = new Set([
      ...bitImports(
        readFileSync(
          join(packDir, "widgets/devto-articles/widget.tsx"),
          "utf8",
        ),
      ),
      ...bitImports(
        readFileSync(
          join(packDir, "widgets/devto-reactions/widget.tsx"),
          "utf8",
        ),
      ),
    ]);
    expect(imported.has("List")).toBe(true);
    expect(imported.has("Delta") || imported.has("Stat")).toBe(true);
    for (const name of imported) {
      expect(devtoPlugin.bitsUsed).toContain(name);
    }
    for (const name of devtoPlugin.bitsUsed) {
      expect(STARTER.includes(name) || imported.has(name)).toBe(true);
      expect(BIT_EXPORTS).toContain(name);
    }
  });

  it("does not fetch from widget or plugin source", () => {
    const source = [
      readFileSync(join(packDir, "plugin.ts"), "utf8"),
      readFileSync(join(packDir, "widgets/select-dump.ts"), "utf8"),
      readFileSync(join(packDir, "widgets/devto-articles/widget.tsx"), "utf8"),
      readFileSync(
        join(packDir, "widgets/devto-articles/view-model.ts"),
        "utf8",
      ),
      readFileSync(join(packDir, "widgets/devto-articles/render.ts"), "utf8"),
      readFileSync(join(packDir, "widgets/devto-reactions/widget.tsx"), "utf8"),
      readFileSync(
        join(packDir, "widgets/devto-reactions/view-model.ts"),
        "utf8",
      ),
      readFileSync(join(packDir, "widgets/devto-reactions/render.ts"), "utf8"),
    ].join("\n");
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toContain("@profile-bits/integrations");
  });
});
