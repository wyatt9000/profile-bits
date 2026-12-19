import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const templates = join(
  root,
  ".agents/profile-bits/skills/author-integration/assets/templates",
);
const integrations = join(root, "packages/integrations");
const require = createRequire(import.meta.url);

const variants = [
  ["none", "none", "auth.none.ts.template"],
  ["github-bearer", "optional", "auth.github-bearer.ts.template"],
  ["wakatime-basic", "required", "auth.wakatime-basic.ts.template"],
  ["http-optional", "optional", "auth.http-optional.ts.template"],
  ["query-key", "required", "auth.query-key.ts.template"],
  ["oauth-refresh", "required", "auth.oauth-refresh.ts.template"],
] as const;

function fill(file: string, values: Readonly<Record<string, string>>) {
  const source = readFileSync(join(templates, file), "utf8");
  return source.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) {
      throw new Error(`Unknown placeholder ${name} in ${file}`);
    }
    return value;
  });
}

it("type-checks and exercises all filled integration schemes with mocked HTTP", () => {
  const assets = readdirSync(templates);
  expect(assets.filter((file) => file.startsWith("auth.")).sort()).toEqual(
    variants.map(([, , template]) => template).sort(),
  );
  const shared = assets.filter(
    (file) => !file.startsWith("auth.") && file.endsWith(".ts.template"),
  );
  expect(shared).toContain("client.test.ts.template");

  const workspace = mkdtempSync(
    join(tmpdir(), "profile-bits-author-integration-"),
  );
  try {
    const modules = join(workspace, "node_modules");
    mkdirSync(modules);
    for (const dependency of ["@profile-bits", "vitest", "zod"]) {
      symlinkSync(
        join(integrations, "node_modules", dependency),
        join(modules, dependency),
        "dir",
      );
    }
    writeFileSync(
      join(workspace, "package.json"),
      JSON.stringify({ type: "module" }),
    );
    writeFileSync(
      join(workspace, "tsconfig.json"),
      JSON.stringify({
        extends: join(integrations, "tsconfig.json"),
        compilerOptions: { typeRoots: [join(root, "node_modules/@types")] },
        include: ["src/**/*.ts"],
      }),
    );
    writeFileSync(
      join(workspace, "vitest.config.mjs"),
      "export default { test: { include: ['src/**/*.test.ts'] } };\n",
    );

    for (const [scheme, auth, template] of variants) {
      const values = {
        id: "example-provider",
        Id: "ExampleProvider",
        ID: "EXAMPLE_PROVIDER",
        auth,
        scheme,
      };
      const folder = join(workspace, "src", scheme, values.id);
      mkdirSync(folder, { recursive: true });
      for (const file of shared) {
        writeFileSync(
          join(folder, file.slice(0, -".template".length)),
          fill(file, values),
        );
      }
      writeFileSync(join(folder, "auth.ts"), fill(template, values));
    }

    const run = (bin: string, args: string[]) => {
      const result = spawnSync(process.execPath, [bin, ...args], {
        cwd: workspace,
        encoding: "utf8",
        timeout: 30_000,
      });
      if (result.error !== undefined || result.status !== 0) {
        throw new Error(
          `${bin} ${args.join(" ")} failed (${result.error?.message ?? result.status}):\n${result.stdout ?? ""}${result.stderr ?? ""}`,
        );
      }
      return result.stdout;
    };
    run(require.resolve("typescript/bin/tsc"), ["--project", "tsconfig.json"]);
    const output = run(
      join(dirname(require.resolve("vitest/package.json")), "vitest.mjs"),
      ["run", "--reporter=verbose", "--maxWorkers=2"],
    );
    for (const [scheme] of variants) {
      expect(output).toContain(`example-provider (${scheme})`);
    }
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}, 65_000);
