import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { BIT_EXPORTS } from "../packages/bits/src/bit-names.ts";
import { THIN_ACTION_INPUT_NAMES } from "../packages/core/src/codegen/action-yml.ts";
import {
  FIRST_PARTY_INTEGRATION_IDS,
  FIRST_PARTY_PLUGIN_IDS,
  FIRST_PARTY_WIDGET_IDS,
  THEMES,
} from "../packages/core/src/types.ts";

const entry = fileURLToPath(new URL("authoring.mts", import.meta.url));

function invoke(args: string[], status = 0) {
  const result = spawnSync(
    process.execPath,
    ["--permission", "--allow-fs-read=*", entry, ...args],
    { encoding: "utf8", env: {} },
  );
  expect(result.error).toBeUndefined();
  expect(result.status, result.stderr).toBe(status);
  return result.stdout;
}

function readOnly(args: string[], status = 0) {
  return JSON.parse(invoke([...args, "--json"], status));
}

it("inspects live inputs and plans without write or network permissions", () => {
  const before = readOnly(["inspect"]);
  expect(before).toEqual({
    bits: BIT_EXPORTS,
    palettes: THEMES,
    packs: {
      registered: FIRST_PARTY_PLUGIN_IDS,
      libraryOnly: expect.any(Array),
    },
    widgets: FIRST_PARTY_WIDGET_IDS,
    integrations: FIRST_PARTY_INTEGRATION_IDS,
    thinActionInputs: THIN_ACTION_INPUT_NAMES,
  });
  const [libraryPack] = before.packs.libraryOnly;
  expect(libraryPack).toBeDefined();
  expect(FIRST_PARTY_PLUGIN_IDS).not.toContain(libraryPack);
  expect(readOnly(["plan", "pack", libraryPack])).toMatchObject({
    lifecycle: "library-only",
    owner: "author-plugin",
    action: "inspect-existing",
  });
  expect(readOnly(["plan", "bit", "CandidateSample"])).toMatchObject({
    action: "plan-only",
    paths: [{ path: "packages/bits/src/CandidateSample.tsx", occupied: false }],
  });
  expect(readOnly(["plan", "widget", "github", "repo"])).toMatchObject({
    action: "inspect-existing",
    lifecycle: "registered",
  });
  expect(readOnly(["inspect"])).toEqual(before);
}, 15_000);

it("prints a human inventory and identifies owners of occupied destinations", () => {
  const inventory = invoke(["inspect"]);
  for (const field of [
    "bits",
    "palettes",
    "packs",
    "widgets",
    "integrations",
    "thinActionInputs",
  ])
    expect(inventory).toContain(`${field}: `);
  for (const [kind, id, owner] of [
    ["bit", "Theme", "author-bit"],
    ["palette", "dark", "author-palette"],
    ["integration", "github", "author-integration"],
    ["pack", "github", "author-plugin"],
  ]) {
    const output = invoke(["plan", kind, id]);
    expect(output).toContain(`owner: ${owner}`);
    expect(output).toContain("lifecycle: registered");
    expect(output).toContain("action: inspect-existing");
    expect(output).toContain('"occupied": true');
  }
}, 15_000);

it.each([
  ["plan", "widget", "github"],
  ["plan", "palette", "alpha", "unexpected"],
  ["plan", "bit", "../bad"],
  ["inspect", "extra"],
  ["check", "--unknown"],
])("reports invalid arguments as one JSON error (%s %s)", (...args) => {
  expect(readOnly(args, 1)).toMatchObject({
    ok: false,
    error: expect.any(String),
  });
});
