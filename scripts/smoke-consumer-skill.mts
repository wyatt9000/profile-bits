/** Run the canonical README skill's snippets with synthetic GitHub responses. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { ACTION_USER_YAML_DEFAULT } from "../packages/core/src/codegen/action-yml.ts";
import {
  ACTION_OMITTED_TOKEN_DEFAULT,
  ActionInputsSchema,
} from "../packages/core/src/types.ts";
import { probeSource } from "./smoke-action-dist.mts";
import { SMOKE_TOKEN } from "./smoke-action-fixtures.mts";

const exec = promisify(execFile);
const root = resolve(import.meta.dirname, "..");
const skill = await readFile(
  join(root, ".agents/profile-bits-readme/skills/render/SKILL.md"),
  "utf8",
);
function blocks(language: string) {
  return [...skill.matchAll(/^```(\w+)\n([\s\S]*?)\n```$/gm)]
    .filter(([, name]) => name === language)
    .map(([, , content]) => content);
}
const [config, workflow] = blocks("yaml");
const [readme] = blocks("md");
const yaml = createRequire(join(root, "packages/core/package.json"))("yaml");
const job = yaml.parse(workflow);
assert.deepEqual(job.permissions, { contents: "write" });
const [checkout, action] = job.jobs["profile-bits"].steps;
assert.match(checkout.uses, /^actions\/checkout@/);
assert.equal(action.uses, "wyatt9000/profile-bits@v1");
const inputs = ActionInputsSchema.parse(action.with);
assert.equal(inputs.user, ACTION_USER_YAML_DEFAULT);
assert.equal(inputs.github_token, ACTION_OMITTED_TOKEN_DEFAULT);
assert.equal(inputs.committer_token, ACTION_OMITTED_TOKEN_DEFAULT);
assert.equal(inputs.output_action, "commit");
assert.equal(inputs.config, ".github/profile-bits.yml");
const files = ["profile-bits/stats.svg", "profile-bits/languages.svg"];
const embeds = [...readme.matchAll(/!\[([^\]]+)\]\(\.\/([^)]+)\)/g)];
assert.deepEqual(
  embeds.map(([, , path]) => path),
  files,
);
for (const [, label] of embeds) assert.ok(label.trim().length);

// Do not evaluate Markdown as a shell script. Only allow these reviewed
// argument vectors and substitute the disposable Gist ID ourselves.
const commands = blocks("bash")
  .filter((code) => code.startsWith("just render"))
  .flatMap((code) => code.split("\n"));
const suffixes = [
  "",
  " --json --no-input --quiet",
  ' --output-action gist --committer-gist "$GIST_ID"',
];
assert.deepEqual(
  commands,
  suffixes.flatMap((flags) =>
    ["just", "pnpm"].map(
      (wrapper) => `${wrapper} render -- --user octocat${flags}`,
    ),
  ),
);
const token = `ghp_${SMOKE_TOKEN}`;
const gist = "abc123";
const offline =
  probeSource +
  `
const calls = [];
const id = process.pid + "-" + require("node:worker_threads").threadId;
const reports = process.env.PROFILE_BITS_SMOKE_DIRECTORY;
process.env.PROFILE_BITS_SMOKE_REPORT = join(reports, id + ".json");
process.on("exit", () => fs.writeFileSync(join(reports, id + ".calls"), JSON.stringify(calls)));
globalThis.fetch = async (url, init) => {
  const { origin, pathname } = new URL(url);
  if (origin !== "https://api.github.com" ||
      new Headers(init?.headers).get("authorization") !== "Bearer " + process.env.GITHUB_TOKEN)
    return denyNetwork("unauthorized")();
  const call = init.method + " " + pathname;
  calls.push(call);
  switch (call) {
    case "GET /user": return Response.json({login:"fixture-viewer", type:"User"});
    case "GET /users/octocat": return Response.json({login:"octocat", id:1, public_repos:1, followers:0});
    case "GET /users/octocat/repos": return Response.json([{id:2, node_id:"repo-2", private:false, stargazers_count:7}]);
    case "POST /graphql": {
      const { query, variables } = JSON.parse(init.body);
      if (!query.includes("languages") || JSON.stringify(variables.ids) !== '["repo-2"]') break;
      const languages = {edges:[{size:88,node:{name:"Rust",color:"#d37729"}}],pageInfo:{hasNextPage:false}};
      return Response.json({data:{nodes:[{id:"repo-2",visibility:"PUBLIC",languages}]}});
    }
    case "GET /gists/${gist}": return Response.json({id:"${gist}", files:{}});
    case "PATCH /gists/${gist}": {
      const { files } = JSON.parse(init.body);
      for (const name of ["stats.svg", "languages.svg"])
        if (files[name]?.content !== fs.readFileSync(join("profile-bits", name),"utf8"))
          return denyNetwork("unexpected Gist content")();
      if (Object.keys(files).length !== 2) break;
      return Response.json({id:"${gist}", files});
    }
  }
  return denyNetwork("unexpected fixture route")();
};
`;

const temp = await mkdtemp(join(await realpath(tmpdir()), "pp-skill-"));
try {
  const cwd = join(temp, "consumer");
  const cli = join(cwd, "packages/cli");
  await mkdir(cli, { recursive: true });
  await mkdir(join(cwd, ".github"));
  await writeFile(join(cwd, inputs.config), config);
  await writeFile(join(cwd, "README.md"), readme);
  await writeFile(
    join(cwd, "pnpm-workspace.yaml"),
    "packages: ['.']\nverifyDepsBeforeRun: false\noffline: true\n",
  );
  for (const name of [
    "package.json",
    "justfile",
    "packages/cli/package.json",
  ]) {
    await copyFile(join(root, name), join(cwd, name));
  }
  // Preserve the actual TSX runtime config and JSX include paths when
  // linked workspace dependencies resolve to their real checkout locations.
  await symlink(
    join(root, "packages/cli/node_modules"),
    join(cli, "node_modules"),
    "dir",
  );
  await symlink(join(root, "packages/core"), join(cwd, "packages/core"), "dir");
  await cp(join(root, "packages/cli/src"), join(cli, "src"), {
    recursive: true,
  });
  const runtime = join(root, "packages/cli/tsconfig.runtime.json");
  await writeFile(
    join(cli, "tsconfig.runtime.json"),
    JSON.stringify({ extends: runtime }),
  );
  const preload = join(temp, "offline.cjs");
  await writeFile(preload, offline);
  for (const command of commands) {
    const [wrapper, ...args] = command.replace('"$GIST_ID"', gist).split(" ");
    const reports = await mkdtemp(join(temp, "report-"));
    const { stdout, stderr } = await exec(wrapper, args, {
      cwd,
      timeout: 60_000,
      env: {
        HOME: temp,
        TMPDIR: temp,
        CI: "true",
        PATH: process.env.PATH,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_TERMINAL_PROMPT: "0",
        GIT_ALLOW_PROTOCOL: "file",
        COREPACK_ENABLE_NETWORK: "0",
        pnpm_config_offline: "true",
        pnpm_config_verify_deps_before_run: "false",
        GITHUB_TOKEN: token,
        NODE_OPTIONS: `--require=${JSON.stringify(preload)}`,
        PROFILE_BITS_SMOKE_ALLOW_TSX_IPC: "true",
        PROFILE_BITS_SMOKE_DIRECTORY: reports,
      },
    });
    assert.ok(!stdout.includes(token) && !stderr.includes(token));
    if (args.includes("--json"))
      assert.deepEqual(JSON.parse(stdout), {
        files,
        skipped: [],
        did_commit: false,
      });
    else assert.deepEqual(stdout.trim().split("\n"), files);
    assert.equal(await readFile(join(cwd, "README.md"), "utf8"), readme);
    assert.deepEqual((await readdir(join(cwd, "profile-bits"))).toSorted(), [
      "languages.svg",
      "stats.svg",
    ]);
    for (const path of files) {
      const svg = await readFile(join(cwd, path), "utf8");
      assert.match(svg, /<svg\b/);
      assert.match(svg, /<path\b/);
      assert.ok(!svg.includes(token));
    }
    const calls: string[] = [];
    for (const name of await readdir(reports)) {
      const report = JSON.parse(await readFile(join(reports, name), "utf8"));
      if (name.endsWith(".calls")) calls.push(...report);
      else assert.deepEqual(report.attempts, []);
    }
    assert.deepEqual(calls, [
      "GET /user",
      "GET /users/octocat",
      "GET /users/octocat/repos",
      "POST /graphql",
      ...(args.includes("gist")
        ? [`GET /gists/${gist}`, `PATCH /gists/${gist}`]
        : []),
    ]);
    console.log(`ok: ${command}`);
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
