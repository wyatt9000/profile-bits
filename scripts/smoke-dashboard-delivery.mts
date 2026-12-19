/** Action delivery and documented wrappers in a disposable consumer checkout. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { probeSource } from "./smoke-action-dist.mts";
import { SMOKE_TOKEN } from "./smoke-action-fixtures.mts";

const exec = promisify(execFile);
const root = fileURLToPath(new URL("../", import.meta.url));
const config = "my cards.yml";
const readme = "# Keep this consumer README exactly as written\n";
const paths = ["hello", "spoon", "downloads", "builds", "portfolio"].flatMap(
  (name) => [`profile-bits/${name}.png`, `profile-bits/${name}-dark.png`],
);

// Keep the packed smoke's socket and fetch denials. Supply only the fixture
// endpoints through the adapters' actual HTTP, DNS and GitHub entry points.
const fixture =
  probeSource +
  `
const { Readable } = require("node:stream");
const { EventEmitter } = require("node:events");
const reports = process.env.PROFILE_BITS_SMOKE_DIRECTORY;
const id = process.pid + "-" + require("node:worker_threads").threadId;
process.env.PROFILE_BITS_SMOKE_REPORT = join(reports, id + ".json");
const calls = [];
const baseFetch = globalThis.fetch;
const changed = process.env.FIXTURE_NEXT === "yes";
const fromEditor = process.env.FIXTURE_EDITOR === "yes";
globalThis.fetch = async (url, init) => {
  const name = [fromEditor ? "pruner" : "Hello-World","Spoon-Knife"].find(name => String(url) === "https://api.github.com/repos/octocat/" + name);
  if (!name || init?.method !== "GET" || new Headers(init.headers).get("authorization") !== "Bearer ${SMOKE_TOKEN}") return baseFetch(url, init);
  calls.push(name);
  return Response.json({name, full_name:"octocat/" + name, private:false, stargazers_count:changed ? 77 : 0});
};
require("node:dns").promises.lookup = async (host) => {
  if (host !== (fromEditor ? "metrics.example.org" : "data.example")) return denyNetwork("lookup")();
  return [{address:"93.184.216.34",family:4}];
};
require("node:https").request = (url, options, callback) => {
  const expected = fromEditor ? "https://metrics.example.org/portfolio.json" : "https://data.example/metrics.json";
  if (String(url) !== expected || options.method !== "GET") return denyNetwork("https.request")();
  calls.push("metrics");
  const request = new EventEmitter();
  request.end = () => {
    const payload = { downloads: changed ? 97 : 0 };
    if (process.env.FIXTURE_FAILURE !== "builds") payload.builds = changed ? 93 : false;
    const body = Readable.from([Buffer.from(JSON.stringify(payload))]);
    callback(Object.assign(body, {statusCode:200,headers:{"content-type":"application/json"}}));
    request.emit("close");
  };
  return request;
};
if (process.env.FIXTURE_FAILURE === "dark") {
  const promises = require("node:fs/promises");
  const write = promises.writeFile;
  promises.writeFile = async (path, ...args) => {
    if (path === join(process.cwd(), ".profile-bits-write.lock", "next", "builds-dark.png")) {
      throw new Error("failed to stage builds-dark.png");
    }
    return write(path, ...args);
  };
}
if (process.env.FIXTURE_FAILURE === "interrupt") {
  const promises = require("node:fs/promises");
  const rename = promises.rename;
  promises.rename = async (from, to) => {
    if (from === join(process.cwd(), ".profile-bits-write.lock", "next")) {
      // A second process must refuse this live lock before fetching data.
      const rival = require("node:child_process").spawnSync(process.execPath,
        [...process.execArgv, process.argv[1]],
        {env: {...process.env, FIXTURE_FAILURE:""}, encoding: "utf8", timeout: 15000});
      if (rival.status !== 1 || !rival.stderr.includes("delivery lock exists")) {
        throw new Error("competing Action did not stop at the live lock");
      }
      process.exit(85);
    }
    return rename(from, to);
  };
}
syncBuiltinESMExports();
process.on("exit", () => fs.writeFileSync(join(reports, id + ".calls"), JSON.stringify(calls)));
`;

async function hashes(cwd: string) {
  const names = await readdir(join(cwd, "profile-bits"));
  assert.deepEqual(
    names.toSorted(),
    paths.map((path) => path.split("/")[1]).toSorted(),
  );
  return Promise.all(
    paths.map(async (path) => {
      const bytes = await readFile(join(cwd, path));
      assert.equal(bytes.subarray(1, 4).toString(), "PNG");
      assert.deepEqual(
        [bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
        path.includes("portfolio") ? [968, 328] : [480, 160],
      );
      return createHash("sha256").update(bytes).digest("hex");
    }),
  );
}

export async function smokeDashboardDelivery(
  temp: string,
  packedEntry?: string,
): Promise<string> {
  const cwd = join(temp, "portfolio project");
  const cli = join(cwd, "packages/cli");
  await mkdir(cwd);
  if (!packedEntry) {
    await mkdir(cli, { recursive: true });
    // Reuse the actual package scripts, recipe, CLI and pinned dependencies.
    for (const path of [
      "package.json",
      "justfile",
      "packages/cli/package.json",
      "packages/cli/tsconfig.json",
    ]) {
      await copyFile(join(root, path), join(cwd, path));
    }
    await cp(join(root, "packages/cli/src"), join(cli, "src"), {
      recursive: true,
    });
    // tsx resolves linked workspace packages to their real paths. Keep the
    // wrapper's JSX settings and match those paths in its runtime include.
    const runtime = JSON.parse(
      await readFile(join(root, "packages/cli/tsconfig.runtime.json"), "utf8"),
    );
    runtime.include = runtime.include.map((path: string) =>
      path === "src" ? path : join(root, "packages/cli", path),
    );
    await writeFile(
      join(cli, "tsconfig.runtime.json"),
      JSON.stringify(runtime),
    );
    await writeFile(
      join(cwd, "pnpm-workspace.yaml"),
      "packages: ['.']\nverifyDepsBeforeRun: false\noffline: true\n",
    );
    for (const path of [
      "packages/cli/node_modules",
      "packages/core",
      "packages/plugins",
      "packages/bits",
    ]) {
      await symlink(join(root, path), join(cwd, path), "dir");
    }
  }
  await copyFile(join(root, "examples/portfolio.yml"), join(cwd, config));
  await writeFile(join(cwd, "README.md"), readme);
  const preload = join(temp, "portfolio.cjs");
  await writeFile(preload, fixture);
  const env = {
    CI: "true",
    HOME: temp,
    TMPDIR: temp,
    PATH: process.env.PATH,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    GIT_ALLOW_PROTOCOL: "file",
    COREPACK_ENABLE_NETWORK: "0",
    npm_config_offline: "true",
    npm_config_verify_deps_before_run: "false",
  };
  const git = async (...args: string[]) =>
    (await exec("git", args, { cwd, env, timeout: 15_000 })).stdout.trim();
  const origin = join(temp, "portfolio.git");
  await git("init", "--bare", origin);
  await git("init", "-b", "main");
  await git("add", "--", "README.md");
  await git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "-m",
    "seed",
  );
  await git("remote", "add", "origin", origin);
  await git("push", "origin", "HEAD:refs/heads/main");
  const tip = () => git("ls-remote", "origin", "refs/heads/main");
  const seed = await tip();
  const remoteRef = "refs/heads/main";
  const remoteFile = async (path: string) =>
    (
      await exec("git", ["--git-dir", origin, "show", `${remoteRef}:${path}`], {
        cwd,
        env,
        encoding: "buffer",
        timeout: 15_000,
      })
    ).stdout;
  const assertPublished = async (expected: string[]) => {
    assert.deepEqual(
      (
        await git(
          "--git-dir",
          origin,
          "ls-tree",
          "-r",
          "--name-only",
          remoteRef,
        )
      ).split("\n"),
      ["README.md", ...paths].toSorted(),
    );
    assert.deepEqual(await remoteFile("README.md"), Buffer.from(readme));
    const remoteHashes = await Promise.all(
      paths.map(async (path) =>
        createHash("sha256")
          .update(await remoteFile(path))
          .digest("hex"),
      ),
    );
    assert.deepEqual(remoteHashes, expected);
  };
  const actionArgs = packedEntry
    ? [packedEntry]
    : [
        "--import",
        join(cli, "node_modules/tsx/dist/loader.mjs"),
        join(root, "packages/action/src/main.ts"),
      ];
  let fromEditor = false;

  async function run(
    tool: "action" | "pnpm" | "just",
    {
      changed = false,
      failure,
      publish = false,
      expectedCommit = publish,
    }: {
      changed?: boolean;
      failure?: "builds" | "dark" | "interrupt";
      publish?: boolean;
      expectedCommit?: boolean;
    } = {},
  ) {
    const reports = await mkdtemp(join(temp, "delivery-"));
    const output = join(temp, "portfolio-output");
    await writeFile(output, "");
    const action = tool === "action";
    const args = action
      ? actionArgs
      : [
          "render",
          "--",
          "--config",
          config,
          "--user",
          "different-owner",
          "--json",
          "--no-input",
        ];
    const result = await exec(action ? process.execPath : tool, args, {
      cwd,
      timeout: 60_000,
      maxBuffer: 256_000,
      env: {
        ...env,
        GITHUB_TOKEN: SMOKE_TOKEN,
        GITHUB_ACTIONS: "true",
        GITHUB_WORKSPACE: cwd,
        INPUT_USER: "different-owner",
        INPUT_GITHUB_TOKEN: SMOKE_TOKEN,
        INPUT_CONFIG: config,
        INPUT_OUTPUT_ACTION: publish ? "commit" : "none",
        INPUT_OUTPUT_CONDITION: "data-changed",
        GITHUB_OUTPUT: output,
        TSX_TSCONFIG_PATH: packedEntry
          ? undefined
          : join(root, "packages/cli/tsconfig.runtime.json"),
        NODE_OPTIONS: `--require=${JSON.stringify(preload)}`,
        PROFILE_BITS_SMOKE_ALLOW_TSX_IPC: packedEntry ? undefined : "true",
        PROFILE_BITS_SMOKE_GITHUB_PROBE: "true",
        PROFILE_BITS_SMOKE_DIRECTORY: reports,
        FIXTURE_FAILURE: failure,
        FIXTURE_EDITOR: fromEditor ? "yes" : "no",
        FIXTURE_NEXT: changed ? "yes" : "no",
      },
    })
      .then((value) => ({ ...value, code: 0 }))
      .catch(
        (error: { code: number; stderr: string; stdout: string }) => error,
      );
    assert.equal(await readFile(join(cwd, "README.md"), "utf8"), readme);
    assert.ok(
      !result.stdout.includes(SMOKE_TOKEN) &&
        !result.stderr.includes(SMOKE_TOKEN),
    );
    const outputs = await readFile(output, "utf8");
    if (failure) {
      assert.equal(
        result.code,
        failure === "interrupt" ? 85 : 1,
        result.stderr,
      );
      if (failure === "builds")
        assert.match(
          result.stderr + result.stdout,
          fromEditor ? /card-4/ : /builds/,
        );
      if (failure === "dark")
        assert.match(result.stderr, /failed to stage builds-dark\.png/);
      assert.equal(outputs, "");
    } else {
      assert.equal(
        result.code,
        0,
        `${tool} failed: ${result.stderr} ${result.stdout}`,
      );
      if (action) {
        const reportedFiles = publish && !expectedCommit ? [] : paths;
        assert.equal(
          outputs,
          `files=${reportedFiles.join(",")}\ndid_commit=${String(expectedCommit)}\nskipped=\n`,
        );
      } else {
        assert.equal(outputs, "");
        assert.deepEqual(JSON.parse(result.stdout), {
          files: paths,
          did_commit: false,
          skipped: [],
        });
      }
    }
    let probes = 0;
    const calls: string[] = [];
    for (const name of await readdir(reports)) {
      const record = JSON.parse(await readFile(join(reports, name), "utf8"));
      if (name.endsWith(".calls")) calls.push(...record);
      else {
        assert.deepEqual(record.attempts, []);
        probes += record.githubProbes;
      }
    }
    assert.equal(probes, 1);
    assert.deepEqual(calls, [
      fromEditor ? "pruner" : "Hello-World",
      "Spoon-Knife",
      "metrics",
    ]);
  }

  for (const failure of ["builds", "dark"] as const) {
    await run("action", { failure, publish: true });
    assert.equal(await tip(), seed);
    await assert.rejects(readdir(join(cwd, "profile-bits")), {
      code: "ENOENT",
    });
  }
  await run("action", { failure: "interrupt" });
  let wrapperFiles: string[] | undefined;
  if (!packedEntry) {
    await run("pnpm");
    wrapperFiles = await hashes(cwd);
    await run("just");
    assert.deepEqual(await hashes(cwd), wrapperFiles);
  }
  await run("action", { publish: true });
  const first = await hashes(cwd);
  if (wrapperFiles) assert.deepEqual(first, wrapperFiles);
  const firstTip = await tip();
  assert.notEqual(firstTip, seed);
  await assertPublished(first);
  await run("action", { publish: true, expectedCommit: false });
  assert.equal(await tip(), firstTip);
  assert.deepEqual(await hashes(cwd), first);
  await assertPublished(first);
  for (const failure of ["builds", "dark"] as const) {
    await run("action", { changed: true, failure, publish: true });
    assert.deepEqual(await hashes(cwd), first);
    assert.equal(await tip(), firstTip);
  }
  await run("action", { changed: true, failure: "interrupt", publish: true });
  await run("action", { changed: true, failure: "builds", publish: true });
  assert.deepEqual(await hashes(cwd), first);
  assert.equal(await tip(), firstTip);
  await assertPublished(first);
  await run("action", { changed: true, publish: true });
  const second = await hashes(cwd);
  assert.ok(second.every((value, index) => value !== first[index]));
  const published = await tip();
  assert.notEqual(published, firstTip);
  await assertPublished(second);
  await run("action", { changed: true, publish: true, expectedCommit: false });
  if (!packedEntry) await run("just", { changed: true });
  assert.deepEqual(await hashes(cwd), second);
  assert.equal(await tip(), published);
  await assertPublished(second);
  // The local-template browser scenario checks this exact download from
  // the recipient after two cards changed places and all sources reconnected.
  fromEditor = true;
  await copyFile(
    join(root, "scripts/smoke-dashboard-export.yml"),
    join(cwd, config),
  );
  await run("action", { failure: "builds", publish: true });
  assert.deepEqual(await hashes(cwd), second);
  assert.equal(await tip(), published);
  await assertPublished(second);
  if (!packedEntry) await run("pnpm", { changed: true });
  const wrapperRecipient = packedEntry ? undefined : await hashes(cwd);
  await run("action", { changed: true, publish: true });
  const recipient = await hashes(cwd);
  assert.notEqual(recipient[0], second[0]);
  assert.deepEqual(recipient.slice(2, 8), second.slice(2, 8));
  assert.notEqual(recipient[8], second[8]);
  if (wrapperRecipient) {
    assert.deepEqual(recipient, wrapperRecipient);
    await run("just", { changed: true });
    assert.deepEqual(await hashes(cwd), recipient);
  }
  assert.notEqual(await tip(), published);
  await assertPublished(recipient);
  const runner = packedEntry ? "packed Action" : "source Action, pnpm and just";
  console.log(
    `ok: exact recipient YAML round-trip via ${runner} (sha256 ${createHash("sha256").update(recipient.join("")).digest("hex")})`,
  );
  return `ok: ${runner} verified 10 portfolio files in a spaced path, commit-mode no-op reruns, two interrupted swaps with competing writers, fourth-card and dark file failures, recovery and unchanged README (set sha256 ${createHash("sha256").update(second.join("")).digest("hex")})`;
}
