import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import {
  BIT_SAMPLE_IDS,
  bitSampleElement,
} from "../apps/docs/src/generate/bit-samples.ts";
import { BIT_EXPORTS } from "../packages/bits/src/bit-names.ts";
import {
  fromJsx,
  type Node,
  renderSvg,
  resolveWidgetTheme,
} from "../packages/renderer/src/index.ts";
import { normalizeHex } from "../packages/themes/src/hex.ts";

const BIT_NAME = "AuthoringProbe";
const COPY = "Build passed: 12 checks";
const BITS = new URL("../packages/bits/", import.meta.url);
const TEMPLATE = new URL(
  "../.agents/profile-bits/skills/author-bit/templates/Bit.template",
  import.meta.url,
);

type Sample = () => ReturnType<typeof bitSampleElement>;
const fixtureSamples = vi.hoisted(
  (): Record<string, Sample | undefined> => Object.create(null),
);
vi.mock(
  import("../apps/docs/src/generate/standalone-bit-samples.ts"),
  async (importOriginal) => ({
    standaloneBitSamples: Object.assign(
      fixtureSamples,
      (await importOriginal()).standaloneBitSamples,
    ),
  }),
);

function diagnosticText(diagnostics: readonly ts.Diagnostic[]): string {
  return diagnostics
    .map((diagnostic) => {
      const message = ts.flattenDiagnosticMessageText(
        diagnostic.messageText,
        "\n",
      );
      return `${diagnostic.file?.fileName ?? "tsc"}: TS${diagnostic.code}: ${message}`;
    })
    .join("\n");
}

async function withFixture(
  exportBit: boolean,
  verify: (program: ts.Program, sampleJs: string) => void | Promise<void>,
) {
  const template = await readFile(TEMPLATE, "utf8");
  expect(template).toContain("{{BitName}}");
  const bit = template.replaceAll("{{BitName}}", BIT_NAME);
  expect(bit).not.toMatch(/\{\{\s*\w+\s*\}\}/);

  const workspace = await mkdtemp(
    join(tmpdir(), "profile-bits-authoring-bit-"),
  );
  try {
    const outDir = join(workspace, "out");
    const sample = join(workspace, "sample.tsx");
    await symlink(
      fileURLToPath(new URL("node_modules", BITS)),
      join(workspace, "node_modules"),
      "junction",
    );
    await writeFile(join(workspace, "package.json"), '{"type":"module"}');
    await writeFile(join(workspace, `${BIT_NAME}.tsx`), bit);
    await writeFile(
      join(workspace, "index.ts"),
      exportBit
        ? `export { ${BIT_NAME}, type ${BIT_NAME}Props } from "./${BIT_NAME}.js";`
        : "export {};",
    );
    await writeFile(
      sample,
      `
import { ${BIT_NAME}, type ${BIT_NAME}Props } from "./index.js";
const props = { children: <span>${COPY}</span> } satisfies ${BIT_NAME}Props;
export function Sample() { return <${BIT_NAME} {...props} />; }
`,
    );
    const config = ts.getParsedCommandLineOfConfigFile(
      fileURLToPath(new URL("tsconfig.json", BITS)),
      {
        noEmit: false,
        noEmitOnError: true,
        outDir,
        rewriteRelativeImportExtensions: true,
      },
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
          throw new Error(diagnosticText([diagnostic]));
        },
      },
    );
    if (!config || config.errors.length > 0) {
      throw new Error(diagnosticText(config?.errors ?? []));
    }
    const program = ts.createProgram(
      [sample, join(workspace, `${BIT_NAME}.tsx`)],
      config.options,
    );
    await verify(program, pathToFileURL(join(outDir, "sample.js")).href);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

function hasSampleCopy(node: Node): boolean {
  return node.type === "text"
    ? node.text === COPY
    : node.type === "container" &&
        (node.children?.some(hasSampleCopy) ?? false);
}

async function gallerySampleNode(theme: "dark" | "light") {
  const node = await fromJsx(bitSampleElement(BIT_NAME, theme));
  if (!hasSampleCopy(node)) {
    throw new Error(`Missing meaningful gallery sample for ${BIT_NAME}`);
  }
  return node;
}

describe("offline custom-bit authoring", () => {
  it("typechecks the filled template and renders its gallery sample in dark and light", async () => {
    expect(BIT_EXPORTS).not.toContain(BIT_NAME);
    expect(BIT_SAMPLE_IDS).not.toContain(BIT_NAME);
    await withFixture(true, async (program, sampleJs) => {
      expect(diagnosticText(ts.getPreEmitDiagnostics(program))).toBe("");
      const emission = program.emit();
      expect(diagnosticText(emission.diagnostics)).toBe("");
      expect(emission.emitSkipped).toBe(false);

      const { Sample }: { Sample: Sample } = await import(
        /* @vite-ignore */ sampleJs
      );
      fixtureSamples[BIT_NAME] = Sample;
      const fetch = vi
        .spyOn(globalThis, "fetch")
        .mockRejectedValue(new Error("Authoring fixtures must render offline"));
      try {
        for (const theme of ["dark", "light"] as const) {
          const palette = resolveWidgetTheme(theme);
          const node = await gallerySampleNode(theme);
          expect(node).toMatchObject({
            style: { backgroundColor: palette.bg, color: palette.text },
          });
          const svg = await renderSvg(node);
          expect(svg).toMatch(/<svg\b/);
          expect(svg).toMatch(/<path\b/);
          const fills = Array.from(
            svg.matchAll(/\bfill="(#[\da-f]+)"/gi),
            ([, hex]) => normalizeHex(hex),
          );
          expect(fills, theme).toEqual(
            expect.arrayContaining([palette.bg, palette.text]),
          );
          expect(svg).not.toMatch(/<foreignObject\b/i);
        }
        expect(fetch).not.toHaveBeenCalled();
      } finally {
        fetch.mockRestore();
        delete fixtureSamples[BIT_NAME];
      }
    });
  }, 15_000);

  it("fails typechecking when the local barrel does not export the bit", async () => {
    await withFixture(false, (program) => {
      const diagnostics = diagnosticText(ts.getPreEmitDiagnostics(program));
      expect(diagnostics).toContain(
        `TS2305: Module '"./index.js"' has no exported member '${BIT_NAME}'.`,
      );
      expect(program.emit().emitSkipped).toBe(true);
    });
  }, 15_000);

  it("rejects the gallery's name-only fallback when the fixture sample is missing", async () => {
    await expect(gallerySampleNode("dark")).rejects.toThrow(
      `Missing meaningful gallery sample for ${BIT_NAME}`,
    );
  });
});
