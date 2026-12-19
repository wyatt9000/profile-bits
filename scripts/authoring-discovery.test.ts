import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CHECKER = join(ROOT, "scripts/validate-authoring-discovery.mjs");

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", ["--no-pager", ...args], {
    cwd,
    encoding: "utf8",
  });
}

function check(cwd: string, failure?: RegExp) {
  const result = spawnSync(process.execPath, [CHECKER], {
    cwd,
    encoding: "utf8",
  });
  expect(result.error).toBeUndefined();
  expect(result.status, result.stderr).toBe(failure ? 1 : 0);
  if (failure) expect(result.stderr).toMatch(failure);
}

it("validates checkout discovery and fails closed on unsafe or stale artifacts", () => {
  check(ROOT);
  const checkout = mkdtempSync(join(tmpdir(), "profile-bits-discovery-"));
  const path = (...parts: string[]) => join(checkout, ...parts);
  const writeJson = (file: string, content: unknown) =>
    writeFileSync(file, JSON.stringify(content));
  try {
    const projections = git(
      ROOT,
      "ls-files",
      "-z",
      "--",
      ".agents/skills/author*",
      ".agents/skills/render",
    )
      .split("\0")
      .filter(Boolean);
    mkdirSync(path(".agents/skills"), { recursive: true });
    for (const item of [
      ".agents/plugins",
      ".agents/profile-bits",
      ".agents/profile-bits-readme",
      ...projections,
    ]) {
      cpSync(join(ROOT, item), path(item), {
        recursive: true,
        verbatimSymlinks: true,
      });
    }
    git(checkout, "init", "--quiet");
    git(checkout, "add", "--", ...projections);
    check(checkout);

    const projection = ".agents/skills/author";
    const target = readlinkSync(path(projection));
    rmSync(path(projection));
    check(checkout, /author: expected a working-tree symlink/);
    symlinkSync(target.replace("/author", "/./author"), path(projection));
    check(checkout, /author: working-tree link must be/);
    git(checkout, "add", "--", projection);
    rmSync(path(projection));
    symlinkSync(target, path(projection));
    check(checkout, /author: indexed link text must equal/);
    rmSync(path(projection));
    writeFileSync(path(projection), target);
    git(checkout, "add", "--", projection);
    rmSync(path(projection));
    symlinkSync(target, path(projection));
    check(checkout, /author: expected tracked Git mode 120000/);
    git(checkout, "add", "--", projection);
    git(checkout, "update-index", "--force-remove", "--", projection);
    check(checkout, /author: expected tracked Git mode 120000/);
    git(checkout, "add", "--", projection);

    const grok = path(".agents/plugins/marketplace.json");
    const marketplace = JSON.parse(readFileSync(grok, "utf8"));
    const author = marketplace.plugins.find(
      (entry: { name: string }) => entry.name === "profile-bits",
    );
    const readme = marketplace.plugins.find(
      (entry: { name: string }) => entry.name === "profile-bits-readme",
    );
    writeJson(grok, { ...marketplace, plugins: [author, author] });
    check(checkout, /marketplace\.json: unknown or duplicate plugin/);
    writeJson(grok, {
      ...marketplace,
      plugins: [
        author,
        { ...readme, source: { ...readme.source, path: author.source.path } },
      ],
    });
    check(checkout, /profile-bits-readme must have local source/);
    writeJson(grok, marketplace);

    const claude = path(".claude-plugin/marketplace.json");
    mkdirSync(dirname(claude));
    writeJson(claude, {
      name: marketplace.name,
      plugins: [
        { name: author.name, source: "./.agents/../.agents/profile-bits" },
        { name: readme.name, source: readme.source.path },
      ],
    });
    check(
      checkout,
      /\.claude-plugin\/marketplace\.json: profile-bits must have local source/,
    );
    writeJson(claude, {
      name: marketplace.name,
      plugins: [author, readme].map(({ name, source }) => ({
        name,
        source: source.path,
      })),
    });

    const manifest = path(
      ".agents/profile-bits-readme/skills/render/evals/evals.json",
    );
    const data = JSON.parse(readFileSync(manifest, "utf8"));
    const [sample] = data.evals;
    const withEvals = (...evals: unknown[]) =>
      writeJson(manifest, { ...data, evals });
    withEvals();
    check(
      checkout,
      /evals\.json: expected skill_name render and a non-empty evals array/,
    );
    withEvals(sample, sample);
    check(checkout, /expected a unique nonblank eval id/);
    withEvals({ ...sample, assertions: [" "] });
    check(
      checkout,
      /nonblank prompt, expected_output, and non-empty assertions/,
    );

    const fixtures = join(dirname(manifest), "fixtures");
    mkdirSync(fixtures);
    writeFileSync(join(fixtures, "input.txt"), "synthetic input");
    const withFixture = (file: string) =>
      withEvals({ ...sample, files: [file] });
    withFixture("fixtures/input.txt");
    check(checkout);
    for (const file of [
      "/input.txt",
      "C:input.txt",
      "fixtures\\input.txt",
      "fixtures/../evals.json",
    ]) {
      withFixture(file);
      check(checkout, /unsafe relative fixture path/);
    }
    for (const file of ["fixtures/not-found.txt", "fixtures"]) {
      withFixture(file);
      check(
        checkout,
        /fixture must be an existing regular file without symlinks/,
      );
    }
    symlinkSync(fixtures, join(dirname(manifest), "alias"));
    withFixture("alias/input.txt");
    check(
      checkout,
      /fixture must be an existing regular file without symlinks/,
    );
    rmSync(join(dirname(manifest), "alias"));
    writeJson(manifest, data);

    for (const dir of [
      ".agents/profile-bits/skills/author-bit/templates",
      ".agents/profile-bits/skills/author-widget/assets/templates",
      ".agents/profile-bits/skills/author-widget/assets",
    ]) {
      const original = `${path(dir)}-original`;
      renameSync(path(dir), original);
      symlinkSync(original, path(dir));
      check(checkout, /symlinked template directory is not allowed/);
      rmSync(path(dir));
      renameSync(original, path(dir));
    }
    const outside = path("outside.txt");
    writeFileSync(outside, "outside plugin root");
    const template = path(
      ".agents/profile-bits/skills/author-bit/templates/escape.template",
    );
    symlinkSync(outside, template);
    check(checkout, /template path escapes plugin root/);
    rmSync(template);
    check(checkout);
  } finally {
    rmSync(checkout, { recursive: true, force: true });
  }
}, 15_000);
