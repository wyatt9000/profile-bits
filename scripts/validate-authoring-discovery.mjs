import { execFileSync } from "node:child_process";
import {
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync,
} from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";

const plugins = {
  "profile-bits": [
    "author",
    "author-bit",
    "author-palette",
    "author-integration",
    "author-widget",
    "author-plugin",
  ],
  "profile-bits-readme": ["render"],
};

function readJson(path) {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`${path}: expected a regular JSON file`);
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`${path}: ${error.message}`);
  }
}

function requireDirectory(path) {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`${path}: expected a real directory, not a symlink`);
  }
}

function validateMarketplace(path, sourcePath) {
  const data = readJson(path);
  const remaining = new Set(Object.keys(plugins));
  if (data?.name !== "profile-bits" || !Array.isArray(data.plugins)) {
    throw new Error(`${path}: expected the profile-bits marketplace`);
  }
  for (const entry of data.plugins) {
    const name = entry?.name;
    if (!remaining.delete(name)) {
      throw new Error(
        `${path}: unknown or duplicate plugin ${JSON.stringify(name)}`,
      );
    }
    const expected = `./.agents/${name}`;
    if (sourcePath(entry) !== expected) {
      throw new Error(`${path}: ${name} must have local source ${expected}`);
    }
  }
  if (remaining.size) {
    throw new Error(`${path}: missing plugin(s): ${[...remaining].join(", ")}`);
  }
}

function validateProjections(root, projections) {
  const git = (...args) =>
    execFileSync("git", ["--no-pager", "--no-replace-objects", ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1" },
    });
  const entries = new Map();
  for (const record of git(
    "ls-files",
    "--stage",
    "-z",
    "--",
    ...projections.keys(),
  ).split("\0")) {
    if (!record) continue;
    const [metadata, path] = record.split("\t", 2);
    const [mode, blob, stage] = metadata.split(" ");
    if (mode === "120000" && stage === "0") entries.set(path, blob);
  }

  for (const [path, { target, text }] of projections) {
    const blob = entries.get(path);
    if (!blob) {
      throw new Error(`${path}: expected tracked Git mode 120000`);
    }
    if (git("cat-file", "blob", blob) !== text) {
      throw new Error(`${path}: indexed link text must equal ${text}`);
    }
    const link = join(root, path);
    if (!lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error(`${path}: expected a working-tree symlink to ${text}`);
    }
    if (readlinkSync(link) !== text || realpathSync(link) !== target) {
      throw new Error(
        `${path}: working-tree link must be ${text} and resolve to its canonical skill directory`,
      );
    }
  }
}

function nonblank(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateFixture(base, name, label) {
  // Fixture paths are relative to the directory containing evals.json.
  const parts = nonblank(name) ? name.split("/") : [];
  if (
    !parts.length ||
    name.includes("\\") ||
    name.includes(":") ||
    name.includes("\0") ||
    parts.some((part) => part === "" || part === "." || part === "..")
  ) {
    throw new Error(
      `${label}: unsafe relative fixture path ${JSON.stringify(name)}`,
    );
  }
  let path = base;
  for (const [index, part] of parts.entries()) {
    path = join(path, part);
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (!(index === parts.length - 1 ? info?.isFile() : info?.isDirectory())) {
      throw new Error(
        `${label}: fixture must be an existing regular file without symlinks: ${name}`,
      );
    }
  }
}

function validateEvals(skillDir, skill) {
  const base = join(skillDir, "evals");
  requireDirectory(base);
  const path = join(base, "evals.json");
  const data = readJson(path);
  if (
    data?.skill_name !== skill ||
    !Array.isArray(data.evals) ||
    !data.evals.length
  ) {
    throw new Error(
      `${path}: expected skill_name ${skill} and a non-empty evals array`,
    );
  }
  const ids = new Set();
  for (const [index, entry] of data.evals.entries()) {
    const label = `${path}#evals[${index}]`;
    if (!nonblank(entry?.id) || ids.has(entry.id.trim())) {
      throw new Error(`${label}: expected a unique nonblank eval id`);
    }
    ids.add(entry.id.trim());
    if (
      !nonblank(entry.prompt) ||
      !nonblank(entry.expected_output) ||
      !Array.isArray(entry.assertions) ||
      !entry.assertions.length ||
      !entry.assertions.every(nonblank)
    ) {
      throw new Error(
        `${label}: expected a nonblank prompt, expected_output, and non-empty assertions`,
      );
    }
    if (Object.hasOwn(entry, "files")) {
      if (!Array.isArray(entry.files))
        throw new Error(`${label}: files must be an array`);
      for (const name of entry.files) validateFixture(base, name, label);
    }
  }
}

function validateTemplates(pluginDir, dir, inTemplates = false) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    const templateDir = entry.name === "templates";
    const template = inTemplates || entry.name.endsWith(".template");
    if (entry.isSymbolicLink()) {
      // A directory link could hide templates from the walk, even inside the plugin.
      if (templateDir || entry.name === "assets") {
        throw new Error(`${path}: symlinked template directory is not allowed`);
      }
      const resolved = realpathSync(path);
      const inside = relative(pluginDir, resolved);
      if (
        template &&
        (inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside))
      ) {
        throw new Error(`${path}: template path escapes plugin root`);
      }
      if (statSync(resolved).isDirectory()) {
        throw new Error(`${path}: symlinked directory can hide templates`);
      }
    } else if (entry.isDirectory()) {
      validateTemplates(pluginDir, path, inTemplates || templateDir);
    }
  }
}

function main(root) {
  const agents = join(root, ".agents");
  requireDirectory(agents);
  requireDirectory(join(agents, "skills"));
  requireDirectory(join(agents, "plugins"));
  validateMarketplace(
    join(agents, "plugins", "marketplace.json"),
    ({ source }) => (source?.source === "local" ? source.path : undefined),
  );
  // Claude's marketplace is not shipped in this checkout; validate it if present.
  const claude = join(root, ".claude-plugin");
  if (lstatSync(claude, { throwIfNoEntry: false })) {
    requireDirectory(claude);
    const marketplace = join(claude, "marketplace.json");
    if (lstatSync(marketplace, { throwIfNoEntry: false })) {
      validateMarketplace(marketplace, ({ source }) => source);
    }
  }

  const projections = new Map();
  for (const [plugin, skills] of Object.entries(plugins)) {
    const pluginDir = join(agents, plugin);
    const skillsDir = join(pluginDir, "skills");
    requireDirectory(pluginDir);
    requireDirectory(skillsDir);
    for (const skill of skills) {
      const target = join(skillsDir, skill);
      requireDirectory(target);
      if (
        !lstatSync(join(target, "SKILL.md"), {
          throwIfNoEntry: false,
        })?.isFile()
      ) {
        throw new Error(`${target}: expected a regular SKILL.md`);
      }
      projections.set(`.agents/skills/${skill}`, {
        target,
        text: `../${plugin}/skills/${skill}`,
      });
      validateEvals(target, skill);
    }
    validateTemplates(pluginDir, skillsDir);
  }
  validateProjections(root, projections);
}

try {
  main(realpathSync(process.cwd()));
  console.log(
    "ok: authoring discovery (marketplaces, projections, evals, templates)",
  );
} catch (error) {
  console.error(`error: ${error.message}`);
  process.exitCode = 1;
}
