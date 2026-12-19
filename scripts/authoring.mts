import { spawnSync } from "node:child_process";
import { lstatSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { BIT_EXPORTS } from "../packages/bits/src/bit-names.ts";
import { THIN_ACTION_INPUT_NAMES } from "../packages/core/src/codegen/action-yml.ts";
import {
  FIRST_PARTY_INTEGRATION_IDS,
  FIRST_PARTY_PLUGIN_IDS,
  FIRST_PARTY_WIDGET_IDS,
  PluginsConfigSchema,
  THEMES,
} from "../packages/core/src/types.ts";

const ROOT = resolve(import.meta.dirname, "..");
const KINDS = ["bit", "palette", "pack", "integration", "widget"] as const;
type Kind = (typeof KINDS)[number];
const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const BIT_NAME = /^[A-Z][A-Za-z0-9]*$/;
const OVERLAYS = ["Dialog", "Toast", "Popover", "Dropdown", "Command"];
const USAGE = `Usage: just authoring inspect [--json]
       just authoring plan <bit|palette|pack|integration> <id> [--json]
       just authoring plan widget <pack> <id> [--json]
       just authoring check [--json]`;

function inspectPath(root: string, path: string) {
  let current = root;
  for (const part of path.split("/")) {
    current = join(current, part);
    const entry = lstatSync(current, { throwIfNoEntry: false });
    if (!entry) return { path, occupied: false };
    if (entry.isSymbolicLink()) {
      return { path, occupied: true, conflict: "symlink" };
    }
    if (current !== join(root, path) && !entry.isDirectory()) {
      return { path, occupied: true, conflict: "non-directory ancestor" };
    }
  }
  return { path, occupied: true };
}

function contains(ids: readonly string[], id: string) {
  return ids.includes(id);
}

function sourceNames(root: string, path: string, directories: boolean) {
  if (inspectPath(root, path).conflict) return [];
  return readdirSync(join(root, path), { withFileTypes: true })
    .flatMap((entry) =>
      directories
        ? entry.isDirectory() && SLUG.test(entry.name)
          ? [entry.name]
          : []
        : entry.isFile() &&
            entry.name.endsWith(".ts") &&
            SLUG.test(entry.name.slice(0, -3))
          ? [entry.name.slice(0, -3)]
          : [],
    )
    .sort();
}

export function inspect(root = ROOT) {
  const registered = [...FIRST_PARTY_PLUGIN_IDS];
  const libraryOnly = [
    ...new Set([
      ...sourceNames(root, "packages/core/src/catalog", false),
      ...sourceNames(root, "packages/plugins/src", true),
    ]),
  ]
    .filter((id) => !contains(registered, id))
    .sort();
  return {
    bits: [...BIT_EXPORTS],
    palettes: [...THEMES],
    packs: { registered, libraryOnly },
    widgets: [...FIRST_PARTY_WIDGET_IDS],
    integrations: [...FIRST_PARTY_INTEGRATION_IDS],
    thinActionInputs: [...THIN_ACTION_INPUT_NAMES],
  };
}

function widgetRegistered(pack: string, id: string): boolean {
  if (!Object.hasOwn(PluginsConfigSchema.shape, pack)) return false;
  const schema =
    PluginsConfigSchema.shape[
      pack as keyof typeof PluginsConfigSchema.shape
    ].unwrap();
  const widgets = schema.shape.widgets;
  return Object.hasOwn(
    "unwrap" in widgets ? widgets.unwrap().shape : widgets.shape,
    id,
  );
}

export function plan(kind: Kind, id: string, pack?: string, root = ROOT) {
  if (!(kind === "bit" ? BIT_NAME : SLUG).test(id))
    throw new Error(`Invalid ${kind} identifier`);
  if (kind === "widget" && (pack === undefined || !SLUG.test(pack))) {
    throw new Error("A widget plan requires a valid pack identifier");
  }
  if (kind !== "widget" && pack !== undefined)
    throw new Error("Unexpected pack identifier");
  const name = kind === "bit" && id === "Cover" ? "Image" : id;
  if (kind === "bit" && contains(OVERLAYS, name)) {
    throw new Error("Overlay bits are not supported by the renderer");
  }
  const owner = kind === "pack" ? "author-plugin" : `author-${kind}`;
  const packPath = `packages/plugins/src/${pack ?? name}`;
  const catalogPath = `packages/core/src/catalog/${pack ?? name}.ts`;
  const registered = {
    bit: contains(BIT_EXPORTS, name),
    palette: contains(THEMES, name),
    pack: contains(FIRST_PARTY_PLUGIN_IDS, name),
    integration: contains(FIRST_PARTY_INTEGRATION_IDS, name),
    widget: pack !== undefined && widgetRegistered(pack, name),
  }[kind];
  const paths = {
    bit: [`packages/bits/src/${name}.tsx`],
    palette: [
      "packages/themes/src/families",
      "packages/themes/src/registry.ts",
    ],
    pack: [`${packPath}/plugin.ts`, catalogPath],
    integration: [
      `packages/integrations/src/${name}`,
      `packages/core/src/catalog/${name}.ts`,
    ],
    widget: [`${packPath}/widgets/${name}`],
  }[kind].map((path) => inspectPath(root, path));
  const libraryOnlyPack =
    kind === "widget" &&
    pack !== undefined &&
    !contains(FIRST_PARTY_PLUGIN_IDS, pack) &&
    [packPath, catalogPath].some((path) => inspectPath(root, path).occupied);
  const lifecycle = registered
    ? "registered"
    : (kind !== "palette" && paths.some(({ occupied }) => occupied)) ||
        libraryOnlyPack
      ? "library-only"
      : "absent";
  const ownership = {
    bit: "packages/bits/AGENTS.md",
    palette: "packages/themes/AGENTS.md",
    pack: "packages/plugins/AGENTS.md",
    integration: "packages/integrations/AGENTS.md",
    widget: "packages/plugins/AGENTS.md",
  }[kind];
  const handoffs = {
    bit: [
      "Verify named export and BIT_EXPORTS membership; hand off the public gallery sample and both theme polarities to the docs owner.",
    ],
    palette: [
      "Verify pairing and registry tests; refresh playground fields if the named enum changes.",
    ],
    pack: [
      "Qualify the local implementation; public YAML, Action adapter, and docs fixture wiring are separate gates.",
    ],
    integration: [
      "Verify mocked auth, transport and failure behavior; hand off any Action adapter and public schema changes.",
    ],
    widget: [
      "Verify pack metadata, YAML selection, offline Action render and docs fixture before claiming shipped support.",
    ],
  }[kind];
  if (!registered)
    handoffs.unshift(
      "Get OpenSpec approval before changing any shared or public contract. An absent destination does not authorize registration.",
    );
  return {
    kind,
    id: name,
    ...(pack === undefined ? {} : { pack }),
    lifecycle,
    owner,
    ownership,
    paths,
    handoffs,
    action:
      lifecycle === "registered" ||
      paths.some(({ occupied }) => occupied && kind !== "palette")
        ? "inspect-existing"
        : "plan-only",
    checks: ["just authoring check"],
  };
}

const CHECKS = [
  [
    "discovery, template containment and eval manifests",
    "scripts/validate-authoring-discovery.mjs",
  ],
  ["Action metadata freshness", "packages/core/src/codegen/cli.ts", "--check"],
  [
    "playground fields freshness",
    "packages/core/src/codegen/docs-cli.ts",
    "--check",
  ],
  [
    "authoring fixtures and Action/preview parity",
    "node_modules/vitest/vitest.mjs",
    "run",
    "scripts/authoring-",
    "scripts/library-example-contract.test.ts",
    "apps/docs/src/preview/server/authoring-parity.test.ts",
    "apps/docs/src/preview/server/catalog-preview-integration.test.ts",
  ],
] as const;

function check(json: boolean) {
  const env = {
    PATH: process.env.PATH,
    TMPDIR: process.env.TMPDIR,
    SystemRoot: process.env.SystemRoot,
    CI: "true",
    NO_COLOR: "1",
  };
  return CHECKS.map(([name, ...args]) => {
    const result = spawnSync(process.execPath, args, {
      cwd: ROOT,
      env,
      stdio: json ? ["ignore", "pipe", "pipe"] : "inherit",
      encoding: "utf8",
      timeout: 120_000,
    });
    const ok = result.status === 0 && !result.error;
    if (json && !ok)
      process.stderr.write(`${result.stdout ?? ""}${result.stderr ?? ""}`);
    return {
      name,
      ok,
      status: result.status,
      ...(result.error ? { error: result.error.message } : {}),
    };
  });
}

function main(args: string[]) {
  const json = args.includes("--json");
  try {
    const {
      values,
      positionals: [command, rawKind, first, second, ...rest],
    } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        json: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
    if (values.help || command === undefined) {
      console.log(json ? JSON.stringify({ usage: USAGE }) : USAGE);
      return;
    }
    let result: Record<string, unknown>;
    if (command === "inspect" && rawKind === undefined) result = inspect();
    else if (command === "check" && rawKind === undefined) {
      const checks = check(json);
      const ok = checks.every((item) => item.ok);
      process.exitCode = ok ? 0 : 1;
      result = { ok, checks };
    } else if (
      command === "plan" &&
      rawKind !== undefined &&
      first !== undefined &&
      rest.length === 0 &&
      contains(KINDS, rawKind) &&
      (rawKind === "widget" || second === undefined)
    ) {
      const kind = rawKind as Kind;
      result =
        kind === "widget"
          ? plan(kind, second ?? "", first)
          : plan(kind, first, second);
    } else throw new Error(USAGE);
    console.log(
      json
        ? JSON.stringify(result, null, 2)
        : Object.entries(result)
            .map(
              ([key, value]) =>
                `${key}: ${typeof value === "string" ? value : JSON.stringify(value, null, 2)}`,
            )
            .join("\n"),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (json) console.log(JSON.stringify({ ok: false, error: message }));
    else console.error(message);
    process.exitCode = 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main(process.argv.slice(2));
}
