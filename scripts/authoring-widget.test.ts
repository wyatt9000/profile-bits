import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { discoverSource } from "../packages/core/src/discover-source.js";
import { fromHtml } from "../packages/renderer/src/from-html.js";
import { fromMarkdown } from "../packages/renderer/src/from-markdown.js";
import { renderSvg } from "../packages/renderer/src/render-svg.js";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const pluginsRoot = join(repoRoot, "packages/plugins");

function fill(
  skill: "widget" | "plugin",
  filename: string,
  replacements: Record<string, string>,
): string {
  const source = readFileSync(
    join(
      repoRoot,
      `.agents/profile-bits/skills/author-${skill}/assets/templates`,
      `${filename}.template`,
    ),
    "utf8",
  );
  return source.replace(/\{\{([A-Z][A-Z0-9_]*)\}\}/g, (match, key: string) => {
    const replacement = replacements[key];
    if (replacement === undefined) {
      throw new Error(`${filename}: unfilled placeholder ${match}`);
    }
    return replacement;
  });
}

function addWidget(
  files: Map<string, string>,
  options: {
    pack: string;
    id: string;
    symbol: string;
    integrationSymbol: string;
    unwrap: string;
    example: string;
  },
): void {
  const dir = join(pluginsRoot, `src/.authoring-widget-${options.id}`);
  for (const filename of ["schema.ts", "fetch.ts", "widget.tsx"]) {
    files.set(
      join(dir, filename),
      fill("widget", filename, {
        PACK_ID: options.pack,
        WIDGET_ID: options.id,
        WIDGET_PASCAL: options.symbol,
        INTEGRATION_ID: options.pack,
        INTEGRATION_PASCAL: options.integrationSymbol,
        WIDGETS_SCHEMA_UNWRAP: options.unwrap,
        OPTIONS_SCHEMA_UNWRAP: options.unwrap,
        WIDGET_EXAMPLE: options.example,
      }),
    );
  }
}

function compile(files: Map<string, string>): string {
  const configPath = join(pluginsRoot, "tsconfig.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error)
    throw new Error(
      ts.flattenDiagnosticMessageText(config.error.messageText, "\n"),
    );
  const { options, errors } = ts.parseJsonConfigFileContent(
    config.config,
    ts.sys,
    pluginsRoot,
  );
  expect(options).toMatchObject({
    strict: true,
    noEmit: true,
    exactOptionalPropertyTypes: true,
    noUncheckedIndexedAccess: true,
  });

  // Overlay just the filled source files. Package exports, dependencies, and
  // compiler options come from the real workspace; no fixture files are written.
  const host = ts.createCompilerHost(options);
  const { directoryExists, fileExists, getSourceFile } = host;
  const virtualDirs = new Set([...files.keys()].map((path) => dirname(path)));
  host.directoryExists = (path) =>
    virtualDirs.has(resolve(path)) || (directoryExists?.(path) ?? false);
  host.fileExists = (path) => files.has(resolve(path)) || fileExists(path);
  host.getSourceFile = (path, target, onError, createNew) => {
    const contents = files.get(resolve(path));
    return contents === undefined
      ? getSourceFile(path, target, onError, createNew)
      : ts.createSourceFile(path, contents, target);
  };

  const program = ts.createProgram({
    rootNames: [...files.keys()],
    options,
    host,
  });
  // Resolve real dependency types, but report diagnostics for the scaffold
  // roots rather than checking dependency source with plugins' strict flags.
  const diagnostics = [
    ...program.getOptionsDiagnostics(),
    ...program.getGlobalDiagnostics(),
    ...[...files.keys()].flatMap((path) => {
      const source = program.getSourceFile(path);
      if (!source) throw new Error(`Missing TypeScript fixture: ${path}`);
      return [
        ...program.getSyntacticDiagnostics(source),
        ...program.getSemanticDiagnostics(source),
      ];
    }),
  ];
  return ts.formatDiagnosticsWithColorAndContext([...errors, ...diagnostics], {
    getCurrentDirectory: () => repoRoot,
    getCanonicalFileName: host.getCanonicalFileName,
    getNewLine: () => "\n",
  });
}

const sourceCopy = {
  WIDGET_TITLE: "Fixture card",
  WIDGET_DESCRIPTION: "Example data",
};

// Run the scaffold's own pack tests and exercise the two generated option
// schemas, fetch mappers and React cards without installing a local package.
function exercise(files: Map<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), "profile-bits-cards-"));
  try {
    mkdirSync(join(cwd, "node_modules"));
    for (const dependency of ["@profile-bits", "react", "vitest"]) {
      symlinkSync(
        join(pluginsRoot, "node_modules", dependency),
        join(cwd, "node_modules", dependency),
        "dir",
      );
    }
    writeFileSync(join(cwd, "package.json"), '{"type":"module"}');
    writeFileSync(
      join(cwd, "tsconfig.json"),
      JSON.stringify({
        extends: join(pluginsRoot, "tsconfig.json"),
        include: ["src"],
      }),
    );
    const source = join(cwd, "src");
    for (const [file, contents] of files) {
      const dir = join(
        source,
        basename(dirname(file)).replace(".authoring-", ""),
      );
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, basename(file)), contents);
    }
    for (const [id, symbol] of [
      ["top-repos", "TopRepos"],
      ["feed", "Feed"],
    ]) {
      writeFileSync(
        join(source, `widget-${id}`, "render.test.ts"),
        `
        import { expect, it, vi } from "vitest";
        import { fromJsx, renderSvg } from "@profile-bits/renderer";
        import { ${symbol}Examples, ${symbol}OptionsSchema } from "./schema.js";
        import { fetch${symbol} } from "./fetch.js";
        import { Widget } from "./widget.js";
        it("renders ${id} from cached zero values", async () => {
          const fetch = vi.fn(() => { throw new Error("unexpected HTTP"); });
          vi.stubGlobal("fetch", fetch);
          try {
            const options = ${symbol}OptionsSchema.parse(${symbol}Examples[0]);
            const payload = {title: "Offline fixture", statLabel:"Downloads", statValue:0, chip:"Ready", barPct:0};
            const data = await fetch${symbol}({options, payload});
            expect(data).toStrictEqual(payload);
            const rendered = new Set();
            for (const theme of ["light", "dark"]) {
              const svg = await renderSvg(await fromJsx(Widget({options, data, theme})));
              expect(svg).toContain("Offline fixture");
              expect(svg).toContain("Downloads");
              expect(svg).toMatch(/<path\\b/);
              expect(svg).not.toContain("undefined");
              rendered.add(svg);
            }
            expect(rendered.size).toBe(2);
            expect(fetch).not.toHaveBeenCalled();
          } finally { vi.unstubAllGlobals(); }
        });
      `,
      );
    }
    const result = spawnSync(
      process.execPath,
      [
        join(repoRoot, "node_modules/vitest/vitest.mjs"),
        "run",
        "--reporter=verbose",
        "--maxWorkers=1",
      ],
      {
        cwd,
        encoding: "utf8",
        timeout: 30_000,
        env: {
          PATH: process.env.PATH,
          TMPDIR: process.env.TMPDIR,
          CI: "true",
          NO_COLOR: "1",
        },
      },
    );
    expect(result.error).toBeUndefined();
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain("githubPlugin pack registry");
    for (const name of ["top-repos", "feed"])
      expect(result.stdout).toContain(
        `renders ${name} from cached zero values`,
      );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

describe("filled widget and pack authoring templates", () => {
  it("strictly compiles the filled pack and renders its cached card examples", () => {
    const files = new Map<string, string>();
    addWidget(files, {
      pack: "github",
      id: "top-repos",
      symbol: "TopRepos",
      integrationSymbol: "GitHub",
      unwrap: ".unwrap()",
      example: '{ filename: "top-repos", animate: false }',
    });
    addWidget(files, {
      pack: "rss",
      id: "feed",
      symbol: "Feed",
      integrationSymbol: "Rss",
      unwrap: "",
      example: '{ url: "https://example.test/feed.xml" }',
    });
    const packDir = join(pluginsRoot, "src/.authoring-pack-github");
    for (const filename of ["plugin.ts", "plugin.test.ts"]) {
      files.set(
        join(packDir, filename),
        fill("plugin", filename, {
          PLUGIN_ID: "github",
          PLUGIN_ID_UPPER: "GITHUB",
          PLUGIN_TITLE: "GitHub",
          DOCS_PATH: "github",
          WIDGET_IDS: '"demo", "stats", "languages", "top-repos"',
          DEFAULT_WIDGET_IDS: '"stats", "languages"',
        }),
      );
    }
    expect(compile(files)).toBe("");
    exercise(files);
  }, 50_000);

  it.each([
    ["widget.md", "md"],
    ["widget.mdx", "mdx"],
    ["widget.html", "html"],
  ])(
    "classifies the filled %s without a source declaration",
    (filename, kind) => {
      const body = fill("widget", filename, sourceCopy);
      expect(body).toContain(sourceCopy.WIDGET_TITLE);
      expect(body).toContain(sourceCopy.WIDGET_DESCRIPTION);
      expect(discoverSource({ filename, body })).toEqual({ kind });
    },
  );

  it("renders filled Markdown and HTML when explicitly passed to their helpers", async () => {
    const md = fill("widget", "widget.md", sourceCopy);
    const html = fill("widget", "widget.html", sourceCopy);
    for (const svg of [
      await fromMarkdown(md),
      await renderSvg(fromHtml(html)),
    ]) {
      expect(svg).toMatch(/<svg\b/);
      expect(svg).toMatch(/<path\b/);
      expect(svg).not.toMatch(/<(style|foreignObject)\b/);
    }
  });

  it("rejects a mismatched declaration and does not use a declaration to resolve ambiguity", () => {
    const body = fill("widget", "widget.mdx", sourceCopy);
    expect(() =>
      discoverSource({ filename: "widget.mdx", body }, "md"),
    ).toThrow(/source mismatch: declared md, discovered mdx/);
    const ambiguous = { path: "widget.md", filename: "widget.tsx" };
    expect(() => discoverSource(ambiguous)).toThrow(/ambiguous widget entries/);
    expect(() => discoverSource(ambiguous, "react")).toThrow(
      /ambiguous widget entries/,
    );
  });
});
