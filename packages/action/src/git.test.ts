import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it, vi } from "vitest";
import {
  createGitOutputPorts,
  type GitHost,
  GitOutputError,
  PULL_REQUEST_PERMISSION_ERROR,
  PullRequestPermissionError,
} from "./git.ts";
import {
  type CommitWidgetsInput,
  INSTALLATION_COMMIT_MESSAGE,
  USER_PAT_COMMIT_MESSAGE,
  widgetCommitMessage,
} from "./output.ts";

const CWD = "/repo";
const OUTPUT_DIR = "profile-bits";
const STATS_RELATIVE = `${OUTPUT_DIR}/stats.svg`;
const LANGUAGES_RELATIVE = `${OUTPUT_DIR}/languages.svg`;
const STATS_ABSOLUTE = `${CWD}/${STATS_RELATIVE}`;
const LANGUAGES_ABSOLUTE = `${CWD}/${LANGUAGES_RELATIVE}`;
const README_ABSOLUTE = `${CWD}/README.md`;
const TOKEN = "ghs_test_token";
const SVG = "<svg />";
const HEAD = "a".repeat(40);

function bytes(contents: string): Uint8Array {
  return new TextEncoder().encode(contents);
}

function enoent(path: string): Error {
  const error = new Error(`ENOENT: ${path}`) as Error & { code: string };
  error.code = "ENOENT";
  return error;
}

function commitInput(
  overrides: Partial<CommitWidgetsInput> = {},
): CommitWidgetsInput {
  const tokenClass = overrides.tokenClass ?? "actions_installation";
  return {
    mode: "commit",
    files: [{ path: STATS_RELATIVE, contents: SVG }],
    outputDir: OUTPUT_DIR,
    dryRun: false,
    dataChanged: true,
    ...overrides,
    tokenClass,
    message: overrides.message ?? widgetCommitMessage(tokenClass),
  };
}

function jsonResponse(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createHarness(
  existing: Readonly<Record<string, string | Uint8Array>> = {},
  env: NodeJS.ProcessEnv = {},
  workingFiles = existing,
) {
  const written = new Map<string, Uint8Array>();
  const disk = new Map<string, Uint8Array>(
    Object.entries(workingFiles).map(([path, contents]) => [
      path,
      typeof contents === "string" ? bytes(contents) : contents,
    ]),
  );
  const writeFile = vi.fn(async (path: string, contents: Uint8Array) => {
    written.set(path, contents);
    disk.set(path, contents);
  });
  const mkdir = vi.fn(async () => {});
  const run = vi.fn<GitHost["run"]>(async (args) => {
    let stdout = "";
    if (args.includes("ls-tree") || args.includes("ls-files")) {
      stdout = args
        .slice(args.indexOf("--") + 1)
        .flatMap((path) => {
          const contents = existing[`${CWD}/${path}`];
          if (contents === undefined) return [];
          const blob =
            typeof contents === "string" ? bytes(contents) : contents;
          const oid = createHash("sha1")
            .update(`blob ${blob.length}\0`)
            .update(blob)
            .digest("hex");
          const entry = args.includes("ls-tree") ? `blob ${oid}` : `${oid} 0`;
          return [`100644 ${entry}\t${path}\0`];
        })
        .join("");
    } else if (args.includes("--show-object-format")) {
      stdout = "sha1\n";
    } else if (args[0] === "rev-parse" && args[1] === "HEAD") {
      stdout = HEAD;
    }
    return { code: 0, stdout, stderr: "" };
  });
  const fetch = vi.fn<GitHost["fetch"]>(async () => jsonResponse(201));
  const host: GitHost = {
    cwd: CWD,
    env: {
      GITHUB_REPOSITORY: "owner/profile",
      GITHUB_TOKEN: TOKEN,
      GITHUB_REF_NAME: "main",
      ...env,
    },
    async readFile(path) {
      const value = disk.get(path);
      if (value === undefined) {
        throw enoent(path);
      }
      return value;
    },
    async publishFiles(files) {
      for (const file of files) {
        const absolute = join(CWD, file.path);
        await mkdir(dirname(absolute));
        await writeFile(
          absolute,
          typeof file.contents === "string"
            ? bytes(file.contents)
            : file.contents,
        );
      }
      return files.map(({ path }) => path);
    },
    withDeliveryLock: async (_cwd, publish) => publish(),
    run,
    fetch,
  };
  const ports = createGitOutputPorts(host);
  return { ports, host, run, writeFile, mkdir, fetch, written };
}

function gitArgLists(run: ReturnType<typeof vi.fn>): string[][] {
  return run.mock.calls.map((call) => [...call[0]]);
}

function commitMessages(run: ReturnType<typeof vi.fn>): string[] {
  return gitArgLists(run)
    .filter((args) => args.includes("commit"))
    .map((args) => {
      const flag = args.indexOf("-m");
      return flag === -1 ? "" : (args[flag + 1] ?? "");
    });
}

function fetchUrl(fetch: ReturnType<typeof vi.fn>, index = 0): string {
  return String(fetch.mock.calls[index]?.[0] ?? "");
}

function fetchInit(
  fetch: ReturnType<typeof vi.fn>,
  index = 0,
): RequestInit | undefined {
  return fetch.mock.calls[index]?.[1];
}

function authorization(init?: RequestInit): string | undefined {
  const headers = init?.headers;
  if (headers == null || Array.isArray(headers) || headers instanceof Headers) {
    if (headers instanceof Headers) {
      return headers.get("Authorization") ?? undefined;
    }
    return undefined;
  }
  return headers.Authorization ?? headers.authorization;
}

describe("commitWidgets dryRun", () => {
  it("returns didCommit false with no git and no writes", async () => {
    const { ports, run, writeFile, mkdir, fetch } = createHarness();

    const result = await ports.commitWidgets(commitInput({ dryRun: true }));

    expect(result.didCommit).toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("commitWidgets skip identical blobs", () => {
  it("does not write or commit when the blob already matches the committed tree", async () => {
    const { ports, run, writeFile } = createHarness({
      [STATS_ABSOLUTE]: SVG,
    });

    const result = await ports.commitWidgets(commitInput());

    expect(result.didCommit).toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
    expect(
      gitArgLists(run).some(
        (args) => args.includes("commit") || args.includes("push"),
      ),
    ).toBe(false);
  });

  it("skips identical Uint8Array blobs via byte-compare", async () => {
    const { ports, run, writeFile } = createHarness({
      [STATS_ABSOLUTE]: bytes(SVG),
    });

    const result = await ports.commitWidgets(
      commitInput({
        files: [{ path: STATS_RELATIVE, contents: bytes(SVG) }],
      }),
    );

    expect(result.didCommit).toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
    expect(
      gitArgLists(run).some(
        (args) => args.includes("commit") || args.includes("push"),
      ),
    ).toBe(false);
  });

  it("publishes uncommitted output without rewriting its identical working file", async () => {
    const { ports, run, writeFile } = createHarness(
      {},
      {},
      { [STATS_ABSOLUTE]: SVG },
    );

    await expect(ports.commitWidgets(commitInput())).resolves.toEqual({
      didCommit: true,
      files: [],
    });
    expect(writeFile).not.toHaveBeenCalled();
    expect(gitArgLists(run)).toContainEqual([
      "push",
      "--no-follow-tags",
      "--force-with-lease=refs/heads/main:",
      "origin",
      `${HEAD}:refs/heads/main`,
    ]);
  });

  it("writes and commits only blobs that differ", async () => {
    const { ports, run, writeFile } = createHarness({
      [STATS_ABSOLUTE]: SVG,
    });

    const result = await ports.commitWidgets(
      commitInput({
        files: [
          { path: STATS_RELATIVE, contents: SVG },
          { path: LANGUAGES_RELATIVE, contents: "<svg id='new' />" },
        ],
      }),
    );

    expect(result.didCommit).toBe(true);
    expect(writeFile).toHaveBeenCalledOnce();
    expect(writeFile).toHaveBeenCalledWith(
      LANGUAGES_ABSOLUTE,
      bytes("<svg id='new' />"),
    );
    expect(writeFile.mock.calls.some(([path]) => path === STATS_ABSOLUTE)).toBe(
      false,
    );
    expect(gitArgLists(run).find((args) => args.includes("add"))).toEqual([
      "--literal-pathspecs",
      "add",
      "--",
      LANGUAGES_RELATIVE,
    ]);
    expect(gitArgLists(run).some((args) => args[0] === "push")).toBe(true);
  });

  it("does not commit when the files list is empty", async () => {
    const { ports, run, writeFile } = createHarness();

    const result = await ports.commitWidgets(commitInput({ files: [] }));

    expect(result.didCommit).toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });
});

describe("commitWidgets data-changed skip", () => {
  it("does not write or commit when outputCondition is data-changed and data did not change", async () => {
    const { ports, run, writeFile, fetch } = createHarness();

    const result = await ports.commitWidgets(
      commitInput({
        outputCondition: "data-changed",
        dataChanged: false,
      }),
    );

    expect(result.didCommit).toBe(false);
    expect(writeFile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("still commits when outputCondition is always even if dataChanged is false", async () => {
    const { ports, run } = createHarness();

    const result = await ports.commitWidgets(
      commitInput({
        outputCondition: "always",
        dataChanged: false,
      }),
    );

    expect(result.didCommit).toBe(true);
    expect(run).toHaveBeenCalled();
  });
});

describe("commitWidgets README rejection", () => {
  it("never writes README.md and fails when a blob targets it", async () => {
    const { ports, run, writeFile } = createHarness();

    await expect(
      ports.commitWidgets(
        commitInput({
          files: [{ path: "README.md", contents: "# patched" }],
        }),
      ),
    ).rejects.toThrow(/README\.md/);

    expect(writeFile).not.toHaveBeenCalled();
    expect(
      writeFile.mock.calls.some(([path]) => path === README_ABSOLUTE),
    ).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects README.md under output_dir without writing", async () => {
    const { ports, writeFile, run } = createHarness();

    await expect(
      ports.commitWidgets(
        commitInput({
          files: [{ path: `${OUTPUT_DIR}/README.md`, contents: "# no" }],
        }),
      ),
    ).rejects.toBeInstanceOf(GitOutputError);

    expect(writeFile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects path escape outside output_dir", async () => {
    const { ports, writeFile, run } = createHarness();

    await expect(
      ports.commitWidgets(
        commitInput({
          files: [{ path: "../secrets.svg", contents: SVG }],
        }),
      ),
    ).rejects.toThrow(/escapes output_dir/);

    expect(writeFile).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("writes widget files under output_dir only", async () => {
    const { ports, writeFile } = createHarness();

    await ports.commitWidgets(
      commitInput({
        files: [{ path: "stats.svg", contents: SVG }],
      }),
    );

    expect(writeFile).toHaveBeenCalledWith(STATS_ABSOLUTE, bytes(SVG));
    expect(
      writeFile.mock.calls.every(([path]) =>
        String(path).startsWith(`${CWD}/${OUTPUT_DIR}/`),
      ),
    ).toBe(true);
  });
});

describe("commitWidgets [skip ci] message passed through", () => {
  it("passes the installation message including [skip ci] to git commit -m", async () => {
    const { ports, run } = createHarness();
    const message = INSTALLATION_COMMIT_MESSAGE;

    const result = await ports.commitWidgets(
      commitInput({ tokenClass: "actions_installation", message }),
    );

    expect(result.didCommit).toBe(true);
    expect(message).toContain("[skip ci]");
    expect(commitMessages(run)).toEqual([INSTALLATION_COMMIT_MESSAGE]);
  });

  it("passes a user_pat message through without rewriting [skip ci]", async () => {
    const { ports, run } = createHarness();
    const message = USER_PAT_COMMIT_MESSAGE;

    const result = await ports.commitWidgets(
      commitInput({ tokenClass: "user_pat", message }),
    );

    expect(result.didCommit).toBe(true);
    expect(message).not.toContain("[skip ci]");
    expect(commitMessages(run)).toEqual([USER_PAT_COMMIT_MESSAGE]);
  });

  it("uses the provided message even when it does not match tokenClass", async () => {
    const { ports, run } = createHarness();
    const message = "custom commit message [skip ci]";

    await ports.commitWidgets(commitInput({ tokenClass: "user_pat", message }));

    expect(commitMessages(run)).toEqual([message]);
  });
});

describe("commitWidgets pull-request fetch", () => {
  it("POSTs /repos/{owner}/{repo}/pulls without putting the token in the URL", async () => {
    const { ports, fetch } = createHarness();

    const result = await ports.commitWidgets(
      commitInput({
        mode: "pull-request",
        branch: "profile-bits/widgets",
        message: INSTALLATION_COMMIT_MESSAGE,
      }),
    );

    expect(result.didCommit).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    const url = fetchUrl(fetch);
    expect(url).toBe("https://api.github.com/repos/owner/profile/pulls");
    expect(url).toContain("/pulls");
    expect(url).not.toContain(TOKEN);
    expect(url.toLowerCase()).not.toContain("ghs_");
    const init = fetchInit(fetch);
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("error");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(authorization(init)).toBe(`Bearer ${TOKEN}`);
    const headers = init?.headers as Record<string, string>;
    expect(headers.Accept).toBe("application/vnd.github+json");
    const body = JSON.parse(String(init?.body)) as {
      title: string;
      body: string;
      head: string;
      base: string;
    };
    expect(body.title).toBe(INSTALLATION_COMMIT_MESSAGE);
    expect(body.body).toBe(INSTALLATION_COMMIT_MESSAGE);
    expect(body.head).toBe("profile-bits/widgets");
    expect(body.base).toBe("main");
  });

  it("prefers INPUT_COMMITTER_TOKEN and GITHUB_API_URL without leaking either into the URL", async () => {
    const committer = "ghs_committer_token";
    const { ports, fetch } = createHarness(
      {},
      {
        INPUT_COMMITTER_TOKEN: committer,
        GITHUB_TOKEN: TOKEN,
        GITHUB_API_URL: "https://github.example.com/api/v3",
      },
    );

    await ports.commitWidgets(commitInput({ mode: "pull-request" }));

    const url = fetchUrl(fetch);
    expect(url).toBe(
      "https://github.example.com/api/v3/repos/owner/profile/pulls",
    );
    expect(url).not.toContain(committer);
    expect(url).not.toContain(TOKEN);
    expect(authorization(fetchInit(fetch))).toBe(`Bearer ${committer}`);
  });

  it("maps HTTP 403 to a pull-requests: write error", async () => {
    const { ports, fetch } = createHarness();
    fetch.mockResolvedValueOnce(
      new Response("Resource not accessible by integration", { status: 403 }),
    );

    await expect(
      ports.commitWidgets(commitInput({ mode: "pull-request" })),
    ).rejects.toSatisfy((error: unknown) => {
      expect(error).toBeInstanceOf(PullRequestPermissionError);
      expect(String(error)).toContain("pull-requests: write");
      expect(String(error)).toContain(PULL_REQUEST_PERMISSION_ERROR);
      return true;
    });
  });

  it("does not fetch when identical blobs skip the commit", async () => {
    const { ports, fetch, run } = createHarness({
      [STATS_ABSOLUTE]: SVG,
    });

    const result = await ports.commitWidgets(
      commitInput({ mode: "pull-request" }),
    );

    expect(result.didCommit).toBe(false);
    expect(
      gitArgLists(run).some(
        (args) => args.includes("commit") || args.includes("push"),
      ),
    ).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("confirms an existing matching pull request after a duplicate response", async () => {
    const { ports, fetch } = createHarness();
    fetch.mockResolvedValueOnce(jsonResponse(422));
    fetch.mockResolvedValueOnce(
      jsonResponse(200, [
        {
          head: { label: "owner:profile-bits/widgets" },
          base: { ref: "main" },
        },
      ]),
    );

    await expect(
      ports.commitWidgets(commitInput({ mode: "pull-request" })),
    ).resolves.toMatchObject({ didCommit: true });
    expect(new URL(fetchUrl(fetch, 1)).searchParams.get("head")).toBe(
      "owner:profile-bits/widgets",
    );
    expect(fetchInit(fetch, 1)?.redirect).toBe("error");
    expect(fetchInit(fetch, 1)?.signal).toBe(fetchInit(fetch)?.signal);
  });

  it("rejects an oversized duplicate lookup without reading its response", async () => {
    const { ports, fetch } = createHarness();
    fetch.mockResolvedValueOnce(jsonResponse(422));
    fetch.mockResolvedValueOnce(
      new Response("[]", {
        headers: { "content-length": String(2 * 1024 * 1024) },
      }),
    );

    await expect(
      ports.commitWidgets(commitInput({ mode: "pull-request" })),
    ).rejects.toThrow("could not verify the existing pull request response");
  });

  it.each(["POST", "GET"])(
    "cancels a pull request %s response delivered after timeout",
    async (method) => {
      const { ports, fetch, run } = createHarness();
      const deadline = new AbortController();
      const mockTimeout = vi
        .spyOn(AbortSignal, "timeout")
        .mockReturnValue(deadline.signal);
      const started = Promise.withResolvers<void>();
      const headers = Promise.withResolvers<Response>();
      const reason = new DOMException("pull request deadline", "TimeoutError");
      try {
        if (method === "GET") {
          fetch.mockResolvedValueOnce(jsonResponse(422));
        }
        fetch.mockImplementationOnce(() => {
          started.resolve();
          return headers.promise;
        });
        const result = ports.commitWidgets(
          commitInput({ mode: "pull-request" }),
        );
        const failure = expect(result).rejects.toBe(reason);
        await started.promise;
        deadline.abort(reason);
        await failure;

        const cancel = vi.fn();
        headers.resolve(new Response(new ReadableStream({ cancel })));
        await new Promise<void>((resolve) => setImmediate(resolve));

        expect(cancel).toHaveBeenCalledOnce();
        expect(fetch).toHaveBeenCalledTimes(method === "GET" ? 2 : 1);
        expect(
          gitArgLists(run).filter((args) => args.includes("push")),
        ).toHaveLength(1);
      } finally {
        mockTimeout.mockRestore();
      }
    },
  );
});

describe("explicit Git publishing authentication", () => {
  const committer = "ghp_fixture_only";
  const target = "https://github.com/owner/profile.git";
  const encoded = Buffer.from(`x-access-token:${committer}`).toString("base64");
  const header = `Authorization: Basic ${encoded}`;

  function explicitHost(remote = target, configured?: string) {
    const harness = createHarness();
    harness.run.mockResolvedValueOnce({
      code: 0,
      stdout: `${remote}\n`,
      stderr: "",
    });
    harness.run.mockResolvedValueOnce({
      code: configured === undefined ? 1 : 0,
      stdout: configured ?? "",
      stderr: "",
    });
    return {
      ...harness,
      ports: createGitOutputPorts({
        ...harness.host,
        committerToken: committer,
      }),
    };
  }

  it("supplies a scoped header to Git push in the child environment only", async () => {
    const { run, ports } = explicitHost();
    await expect(ports.commitWidgets(commitInput())).resolves.toMatchObject({
      didCommit: true,
    });
    const calls = run.mock.calls;
    const push = calls.find(([args]) => args.includes("push"));
    expect(push?.[0].slice(-5)).toEqual([
      "push",
      "--no-follow-tags",
      "--force-with-lease=refs/heads/main:",
      target,
      `${HEAD}:refs/heads/main`,
    ]);
    expect(push?.[0]).toContain(
      `--config-env=http.${target}.extraHeader=PROFILE_BITS_GIT_AUTHORIZATION`,
    );
    expect(push?.[0]).toContain(`http.${target}.followRedirects=false`);
    expect(push?.[0]).toContain(`http.${target}.sslVerify=true`);
    expect(push?.[1]?.env?.PROFILE_BITS_GIT_AUTHORIZATION).toBe(header);
    expect(push?.[1]?.env?.GIT_TRACE_CURL).toBe("0");
    expect(calls.flatMap(([args]) => args).join("\n")).not.toContain(committer);
    expect(calls.flatMap(([args]) => args).join("\n")).not.toContain(encoded);
    const credentialedCalls = calls.filter(
      ([, opts]) => opts?.env?.PROFILE_BITS_GIT_AUTHORIZATION !== undefined,
    );
    expect(
      credentialedCalls.map(([args]) =>
        args.includes("ls-remote")
          ? "ls-remote"
          : args.includes("push")
            ? "push"
            : undefined,
      ),
    ).toEqual(["ls-remote", "push"]);
    expect(process.env.PROFILE_BITS_GIT_AUTHORIZATION).not.toBe(header);
  });

  it("preserves existing checkout configuration when it uses the same credential", async () => {
    const { run, ports } = explicitHost(
      target,
      `AUTHORIZATION: basic ${encoded}\n`,
    );
    await ports.commitWidgets(commitInput());
    const push = run.mock.calls.find(([args]) => args.includes("push"));
    expect(push?.[0]).toEqual([
      "push",
      "--no-follow-tags",
      "--force-with-lease=refs/heads/main:",
      "origin",
      `${HEAD}:refs/heads/main`,
    ]);
    expect(push?.[1]?.env?.PROFILE_BITS_GIT_AUTHORIZATION).toBeUndefined();
  });

  it.each([
    "https://github.com/other/profile.git",
    "https://unrelated.example/owner/profile.git",
    "http://github.com/owner/profile.git",
    "https://developer:encoded@github.com/owner/profile.git",
    "https://github.com/owner/profile.git?redirect=1",
    "git@github.com:owner/profile.git",
    `${target}\nhttps://unrelated.example/owner/profile.git`,
  ])(
    "rejects an unsupported destination before materializing files",
    async (remote) => {
      const { ports, run, writeFile } = explicitHost(remote);
      await expect(ports.commitWidgets(commitInput())).rejects.toThrow(
        /committer_token requires/,
      );
      expect(writeFile).not.toHaveBeenCalled();
      expect(run.mock.calls).toHaveLength(1);
    },
  );

  it("does not pass publishing credentials to a local origin", async () => {
    const { host, run } = createHarness();
    run.mockResolvedValueOnce({
      code: 0,
      stdout: "/local-fixture/origin.git\n",
      stderr: "",
    });
    const ports = createGitOutputPorts({ ...host, committerToken: committer });
    await ports.commitWidgets(commitInput());
    const push = run.mock.calls.find(([args]) => args.includes("push"));
    expect(push?.[0]).toEqual([
      "push",
      "--no-follow-tags",
      "--force-with-lease=refs/heads/main:",
      "origin",
      `${HEAD}:refs/heads/main`,
    ]);
    expect(
      run.mock.calls.some(
        ([, opts]) => opts?.env?.PROFILE_BITS_GIT_AUTHORIZATION !== undefined,
      ),
    ).toBe(false);
  });

  it("redacts raw and encoded credentials from a Git error", async () => {
    const { run, ports } = explicitHost();
    run.mockImplementation(async (args) => ({
      code: args.includes("push") ? 1 : 0,
      stdout: args.includes("--show-object-format")
        ? "sha1"
        : args[0] === "rev-parse" && args[1] === "HEAD"
          ? HEAD
          : "",
      stderr: args.includes("push")
        ? `remote rejected ${committer} ${encoded}`
        : "",
    }));

    await expect(ports.commitWidgets(commitInput())).rejects.toSatisfy(
      (error: unknown) => {
        const message = String(error);
        expect(message).toContain("git push failed: remote rejected");
        expect(message).not.toContain(committer);
        expect(message).not.toContain(encoded);
        return true;
      },
    );
  });
});

const gitProcess = promisify(execFile);

async function inDisposableRepository(
  runCase: (cwd: string, run: GitHost["run"]) => Promise<void>,
) {
  const temp = await mkdtemp(join(tmpdir(), "profile-bits-git-fixture-"));
  try {
    const cwd = join(temp, "workspace");
    const origin = join(temp, "origin.git");
    await mkdir(cwd);
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
    );
    const run: GitHost["run"] = async (args, opts) => {
      try {
        const { stdout, stderr } = await gitProcess("git", [...args], {
          cwd: opts?.cwd ?? cwd,
          timeout: 30_000,
          env: {
            ...env,
            GIT_CONFIG_GLOBAL: "/dev/null",
            GIT_CONFIG_NOSYSTEM: "1",
          },
        });
        return { code: 0, stdout, stderr };
      } catch (error) {
        const failure = error as {
          code?: number | string;
          stdout?: string;
          stderr?: string;
          signal?: string;
        };
        return {
          code: typeof failure.code === "number" ? failure.code : 1,
          stdout: failure.stdout ?? "",
          stderr: failure.stderr || failure.signal || String(error),
        };
      }
    };
    for (const args of [
      ["init", "--initial-branch=main"],
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "commit",
        "--allow-empty",
        "-m",
        "first",
      ],
      ["clone", "--bare", "--local", cwd, origin],
      ["remote", "add", "origin", origin],
    ]) {
      const result = await run(args);
      expect(result.code, `${args.join(" ")}\n${result.stderr}`).toBe(0);
    }
    await runCase(cwd, run);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

describe("Git output in a disposable repository", () => {
  const dashboard = {
    outputDir: OUTPUT_DIR,
    paths: [STATS_RELATIVE, LANGUAGES_RELATIVE],
  };
  const pairedFiles = dashboard.paths.map((path) => ({ path, contents: SVG }));

  it("blocks incomplete or empty generations before calling Git", async () => {
    const { ports, run, writeFile } = createHarness();
    for (const files of [
      [],
      pairedFiles.slice(1),
      pairedFiles.toReversed(),
      [pairedFiles[0], { path: LANGUAGES_RELATIVE, contents: "" }],
    ]) {
      await expect(
        ports.commitWidgets(commitInput({ dashboard, files })),
      ).rejects.toThrow(/Incomplete dashboard publication/);
    }
    expect(run).not.toHaveBeenCalled();
    expect(writeFile).not.toHaveBeenCalled();
  });

  it("retains a stale file on the publishing branch even when absent locally", async () => {
    await inDisposableRepository(async (cwd, run) => {
      const ports = createGitOutputPorts({ cwd, run, env: {} });
      const input = commitInput({ dashboard, files: pairedFiles });
      await ports.commitWidgets(input);
      const head = await run(["rev-parse", "HEAD"]);
      await rm(join(cwd, LANGUAGES_RELATIVE));
      const reduced = commitInput({
        dashboard: { outputDir: OUTPUT_DIR, paths: [STATS_RELATIVE] },
        files: [{ path: STATS_RELATIVE, contents: "new" }],
      });
      await expect(ports.commitWidgets(reduced)).rejects.toThrow(
        /fresh, dedicated output_dir/,
      );
      expect(await readFile(join(cwd, STATS_RELATIVE), "utf8")).toBe(SVG);
      expect(await run(["rev-parse", "HEAD"])).toEqual(head);
      expect(
        (await run(["ls-remote", "origin", "refs/heads/main"])).stdout,
      ).toContain(head.stdout.trim());
    });
  }, 60_000);

  it("reconciles a dashboard push with lost acknowledgement and guards unchanged members", async () => {
    await inDisposableRepository(async (cwd, run) => {
      await writeFile(join(cwd, "README.md"), "untouched");
      let pushes = 0;
      const ports = createGitOutputPorts({
        cwd,
        env: {},
        run: async (args, opts) => {
          const result = await run(args, opts);
          if (args[0] !== "push") return result;
          expect(result.code).toBe(0);
          pushes++;
          return { code: 1, stdout: "", stderr: "lost acknowledgement" };
        },
      });
      const input = commitInput({ dashboard, files: pairedFiles });
      await expect(ports.commitWidgets(input)).rejects.toThrow(
        /lost acknowledgement/,
      );
      const head = await run(["rev-parse", "HEAD"]);
      expect(
        (await run(["ls-remote", "origin", "refs/heads/main"])).stdout,
      ).toContain(head.stdout.trim());
      await expect(ports.commitWidgets(input)).resolves.toEqual({
        didCommit: false,
        files: [],
      });
      expect(pushes).toBe(1);
      expect(
        (await run(["ls-tree", "-r", "--name-only", "HEAD"])).stdout
          .trim()
          .split("\n"),
      ).toEqual(dashboard.paths.toSorted());
      await writeFile(join(cwd, STATS_RELATIVE), "local edit");
      await expect(
        ports.commitWidgets({
          ...input,
          files: [
            { path: STATS_RELATIVE, contents: SVG },
            { path: LANGUAGES_RELATIVE, contents: "changed" },
          ],
        }),
      ).rejects.toThrow(/uncommitted working tree/);
      expect(await readFile(join(cwd, STATS_RELATIVE), "utf8")).toBe(
        "local edit",
      );
      expect(await readFile(join(cwd, LANGUAGES_RELATIVE), "utf8")).toBe(SVG);
      expect(await readFile(join(cwd, "README.md"), "utf8")).toBe("untouched");
      expect(await run(["rev-parse", "HEAD"])).toEqual(head);
    });
  }, 60_000);

  it("reads the exact dashboard PR before retrying an uncertain creation", async () => {
    await inDisposableRepository(async (cwd, run) => {
      const methods: string[] = [];
      const ports = createGitOutputPorts({
        cwd,
        run,
        env: {
          GITHUB_REPOSITORY: "owner/profile",
          GITHUB_TOKEN: TOKEN,
          GITHUB_REF_NAME: "main",
        },
        fetch: async (url, options) => {
          const method = options?.method ?? "GET";
          methods.push(method);
          if (method === "POST") throw new Error("request timed out");
          expect(new URL(url).searchParams.get("head")).toBe("owner:review");
          return jsonResponse(
            200,
            methods.length === 1
              ? []
              : [{ head: { label: "owner:review" }, base: { ref: "main" } }],
          );
        },
      });
      const input = commitInput({
        mode: "pull-request",
        branch: "review",
        dashboard,
        files: pairedFiles,
      });
      await expect(ports.commitWidgets(input)).rejects.toThrow(
        "request timed out",
      );
      const tip = await run(["rev-parse", "HEAD"]);
      await expect(ports.commitWidgets(input)).resolves.toEqual({
        didCommit: false,
        files: [],
      });
      expect(await run(["rev-parse", "HEAD"])).toEqual(tip);
      expect(methods).toEqual(["GET", "POST", "GET"]);
    });
  }, 60_000);

  it.each([
    "staged",
    "staged deletion",
    "intent to add",
    "unstaged",
    "untracked",
    "unstaged executable mode",
  ] as const)(
    "preserves %s output changes before switching branches or publishing any file",
    async (kind) => {
      await inDisposableRepository(async (cwd, run) => {
        const original = "<svg id='original' />";
        const changed = "<svg id='user-edit' />";
        const stats = join(cwd, STATS_RELATIVE);
        const languages = join(cwd, LANGUAGES_RELATIVE);
        await mkdir(dirname(stats));
        if (kind !== "untracked" && kind !== "intent to add") {
          await writeFile(stats, original);
          expect((await run(["add", "--", STATS_RELATIVE])).code).toBe(0);
          expect(
            (
              await run([
                "-c",
                "user.name=Fixture",
                "-c",
                "user.email=fixture@example.invalid",
                "commit",
                "-m",
                "tracked output",
              ])
            ).code,
          ).toBe(0);
          expect(
            (await run(["push", "origin", "HEAD:refs/heads/main"])).code,
          ).toBe(0);
        }
        await writeFile(stats, changed);
        if (kind === "unstaged executable mode") {
          expect((await run(["config", "core.filemode", "true"])).code).toBe(0);
          await writeFile(stats, SVG);
          await chmod(stats, 0o755);
        }
        if (kind === "staged") {
          expect((await run(["add", "--", STATS_RELATIVE])).code).toBe(0);
          await writeFile(stats, SVG);
        }
        if (kind === "staged deletion") {
          expect((await run(["rm", "-f", "--", STATS_RELATIVE])).code).toBe(0);
        }
        if (kind === "intent to add") {
          await writeFile(stats, "");
          expect((await run(["add", "-N", "--", STATS_RELATIVE])).code).toBe(0);
        }
        const head = await run(["rev-parse", "HEAD"]);
        const index = await run(["ls-files", "--stage"]);
        const status = await run([
          "status",
          "--porcelain",
          "--",
          STATS_RELATIVE,
        ]);
        const output = createGitOutputPorts({ cwd, run, env: {} });

        await expect(
          output.commitWidgets(
            commitInput({
              branch: "delivery",
              files: [
                { path: LANGUAGES_RELATIVE, contents: SVG },
                {
                  path: STATS_RELATIVE,
                  contents: kind === "intent to add" ? "" : SVG,
                },
              ],
            }),
          ),
        ).rejects.toThrow(/widget output has uncommitted/);
        if (kind === "staged deletion") {
          await expect(readFile(stats, "utf8")).rejects.toMatchObject({
            code: "ENOENT",
          });
        } else {
          await expect(readFile(stats, "utf8")).resolves.toBe(
            kind === "staged" || kind === "unstaged executable mode"
              ? SVG
              : kind === "intent to add"
                ? ""
                : changed,
          );
          if (kind === "unstaged executable mode") {
            expect((await stat(stats)).mode & 0o100).toBe(0o100);
          }
        }
        await expect(readFile(languages, "utf8")).rejects.toMatchObject({
          code: "ENOENT",
        });
        expect(await run(["rev-parse", "HEAD"])).toEqual(head);
        expect(await run(["ls-files", "--stage"])).toEqual(index);
        expect(
          await run(["status", "--porcelain", "--", STATS_RELATIVE]),
        ).toEqual(status);
        expect((await run(["branch", "--show-current"])).stdout.trim()).toBe(
          "main",
        );
        expect(
          (await run(["ls-remote", "origin", "refs/heads/delivery"])).stdout,
        ).toBe("");
      });
    },
    60_000,
  );

  it("cancels after delayed Git preflight without switching branches or writing destinations", async () => {
    await inDisposableRepository(async (cwd, run) => {
      const controller = new AbortController();
      const reason = new Error("fixture canceled before publication");
      const delayed: GitHost["run"] = async (args, options) => {
        const result = await run(args, options);
        if (args.includes("ls-files")) {
          controller.abort(reason);
        }
        return result;
      };
      const output = createGitOutputPorts({ cwd, run: delayed, env: {} });
      await expect(
        output.commitWidgets(
          commitInput({ branch: "delivery", signal: controller.signal }),
        ),
      ).rejects.toBe(reason);
      expect((await run(["branch", "--show-current"])).stdout.trim()).toBe(
        "main",
      );
      expect((await run(["ls-files", "--stage"])).stdout).toBe("");
      expect(
        (await run(["ls-remote", "origin", "refs/heads/delivery"])).stdout,
      ).toBe("");
      await expect(readFile(join(cwd, STATS_RELATIVE))).rejects.toMatchObject({
        code: "ENOENT",
      });
    });
  }, 60_000);

  it.each([undefined, "main"])(
    "retries an owned pending commit on branch %s",
    async (branch) => {
      await inDisposableRepository(async (cwd, run) => {
        await writeFile(join(cwd, "unrelated.txt"), "pending user change");
        expect((await run(["add", "--", "unrelated.txt"])).code).toBe(0);
        const failure = vi.fn<GitHost["run"]>(async (args, options) => {
          if (args[0] === "push") {
            return {
              code: 1,
              stdout: "",
              stderr: "transient fixture push failure",
            };
          }
          return run(args, options);
        });
        const input = commitInput({ branch });
        const first = createGitOutputPorts({ cwd, run: failure, env: {} });
        await expect(first.commitWidgets(input)).rejects.toThrow(
          /transient fixture push failure/,
        );
        const pending = (await run(["rev-parse", "HEAD"])).stdout.trim();
        expect(
          (await run(["ls-remote", "origin", "refs/heads/main"])).stdout,
        ).not.toContain(pending);
        const retry = createGitOutputPorts({ cwd, run, env: {} });
        await expect(retry.commitWidgets(input)).resolves.toEqual({
          didCommit: false,
          files: [],
        });
        expect(
          (await run(["ls-remote", "origin", "refs/heads/main"])).stdout.trim(),
        ).toBe(`${pending}\trefs/heads/main`);
        expect((await run(["rev-parse", "HEAD"])).stdout.trim()).toBe(pending);
        expect(
          (await run(["diff", "--cached", "--name-only"])).stdout.trim(),
        ).toBe("unrelated.txt");
        await expect(retry.commitWidgets(input)).resolves.toEqual({
          didCommit: false,
          files: [],
        });
      });
    },
    60_000,
  );

  it.each(["commit", "pull-request"] as const)(
    "retries a failed first push for %s without creating another commit",
    async (mode) => {
      await inDisposableRepository(async (cwd, run) => {
        const destination = "refs/heads/delivery";
        const failure: GitHost["run"] = async (args, options) =>
          args[0] === "push"
            ? { code: 1, stdout: "", stderr: "transient fixture push failure" }
            : run(args, options);
        const fetch = vi
          .fn<GitHost["fetch"]>()
          .mockResolvedValue(jsonResponse(201));
        const env = {
          GITHUB_REPOSITORY: "owner/profile",
          GITHUB_TOKEN: TOKEN,
          GITHUB_REF_NAME: "main",
        };
        const input = commitInput({ mode, branch: "delivery" });
        const first = createGitOutputPorts({ cwd, run: failure, fetch, env });

        await expect(first.commitWidgets(input)).rejects.toThrow(
          "transient fixture push failure",
        );
        expect((await run(["ls-remote", "origin", destination])).stdout).toBe(
          "",
        );
        const pending = (await run(["rev-parse", "HEAD"])).stdout.trim();
        expect(fetch).not.toHaveBeenCalled();

        const retry = createGitOutputPorts({ cwd, run, fetch, env });
        await expect(retry.commitWidgets(input)).resolves.toEqual({
          didCommit: false,
          files: [],
        });
        expect(
          (await run(["ls-remote", "origin", destination])).stdout.trim(),
        ).toBe(`${pending}\t${destination}`);
        expect((await run(["rev-parse", "HEAD"])).stdout.trim()).toBe(pending);
        expect(fetch).toHaveBeenCalledTimes(mode === "pull-request" ? 1 : 0);
      });
    },
    60_000,
  );

  it.each(["created", "deleted"] as const)(
    "preserves a branch concurrently %s before the generated push",
    async (change) => {
      await inDisposableRepository(async (cwd, run) => {
        const destination = "refs/heads/delivery";
        const parent = (await run(["rev-parse", "HEAD"])).stdout.trim();
        if (change === "deleted") {
          expect(
            (await run(["push", "origin", `${parent}:${destination}`])).code,
          ).toBe(0);
        }
        const racing: GitHost["run"] = async (args, options) => {
          if (args[0] === "push") {
            const source = change === "created" ? parent : "";
            expect(
              (await run(["push", "origin", `${source}:${destination}`])).code,
            ).toBe(0);
          }
          return run(args, options);
        };
        const ports = createGitOutputPorts({ cwd, run: racing, env: {} });
        await expect(
          ports.commitWidgets(commitInput({ branch: "delivery" })),
        ).rejects.toThrow("git push failed");
        expect(
          (await run(["ls-remote", "origin", destination])).stdout.trim(),
        ).toBe(change === "created" ? `${parent}\t${destination}` : "");
      });
    },
    60_000,
  );

  it("rejects a pending commit that also contains an unrelated file", async () => {
    await inDisposableRepository(async (cwd, run) => {
      const remote = (await run(["ls-remote", "origin", "refs/heads/main"]))
        .stdout;
      await mkdir(join(cwd, OUTPUT_DIR));
      await writeFile(join(cwd, STATS_RELATIVE), SVG);
      await writeFile(join(cwd, "unrelated.txt"), "owned by the user");
      expect(
        (await run(["add", "--", STATS_RELATIVE, "unrelated.txt"])).code,
      ).toBe(0);
      expect(
        (
          await run([
            "-c",
            "user.name=github-actions[bot]",
            "-c",
            "user.email=41898282+github-actions[bot]@users.noreply.github.com",
            "commit",
            "-m",
            INSTALLATION_COMMIT_MESSAGE,
          ])
        ).code,
      ).toBe(0);
      const pending = (await run(["rev-parse", "HEAD"])).stdout;
      await expect(
        createGitOutputPorts({ cwd, run, env: {} }).commitWidgets(
          commitInput(),
        ),
      ).rejects.toThrow(/differs from its remote tip/);
      expect(
        (await run(["ls-remote", "origin", "refs/heads/main"])).stdout,
      ).toBe(remote);
      expect((await run(["rev-parse", "HEAD"])).stdout).toBe(pending);
    });
  }, 60_000);

  it("leaves the remote in place when it advances before the generated push", async () => {
    await inDisposableRepository(async (cwd, run) => {
      const parent = (await run(["rev-parse", "HEAD"])).stdout.trim();
      const tree = (await run(["rev-parse", "HEAD^{tree}"])).stdout.trim();
      const outside = await run([
        "-c",
        "user.name=Other Writer",
        "-c",
        "user.email=writer@example.invalid",
        "commit-tree",
        tree,
        "-p",
        parent,
        "-m",
        "other update",
      ]);
      expect(outside.code).toBe(0);
      const newRemote = outside.stdout.trim();
      const racing: GitHost["run"] = async (args, options) => {
        if (args[0] === "push") {
          expect(
            (await run(["push", "origin", `${newRemote}:refs/heads/main`]))
              .code,
          ).toBe(0);
        }
        return run(args, options);
      };
      const port = createGitOutputPorts({ cwd, run: racing, env: {} });
      await expect(port.commitWidgets(commitInput())).rejects.toThrow(
        "git push failed",
      );
      expect(
        (await run(["ls-remote", "origin", "refs/heads/main"])).stdout,
      ).toContain(newRemote);
      const retry = createGitOutputPorts({ cwd, run, env: {} });
      await expect(retry.commitWidgets(commitInput())).rejects.toThrow(
        "differs from its remote tip",
      );
    });
  }, 60_000);

  it("publishes from detached HEAD without including an unrelated staged file", async () => {
    await inDisposableRepository(async (cwd, run) => {
      expect(await run(["switch", "--detach", "HEAD"])).toMatchObject({
        code: 0,
      });
      await writeFile(join(cwd, "unrelated.txt"), "pending user change");
      expect(await run(["add", "--", "unrelated.txt"])).toMatchObject({
        code: 0,
      });
      const ports = createGitOutputPorts({
        cwd,
        run,
        env: { GITHUB_REF: "refs/heads/main" },
      });

      await expect(ports.commitWidgets(commitInput())).resolves.toEqual({
        didCommit: true,
        files: [STATS_RELATIVE],
      });
      expect(
        await run(["show", "--format=", "--name-only", "HEAD"]),
      ).toMatchObject({ stdout: `${STATS_RELATIVE}\n` });
      expect(await run(["diff", "--cached", "--name-only"])).toMatchObject({
        stdout: "unrelated.txt\n",
      });
      await expect(ports.commitWidgets(commitInput())).resolves.toEqual({
        didCommit: false,
        files: [],
      });
      await expect(
        ports.commitWidgets(
          commitInput({
            files: [{ path: STATS_RELATIVE, contents: "<svg id='updated' />" }],
          }),
        ),
      ).resolves.toEqual({ didCommit: true, files: [STATS_RELATIVE] });
    });
  }, 60_000);

  it("retries a failed PR without another file write or commit", async () => {
    await inDisposableRepository(async (cwd, run) => {
      const fetch = vi
        .fn<GitHost["fetch"]>()
        .mockResolvedValueOnce(jsonResponse(503))
        .mockResolvedValueOnce(jsonResponse(201));
      const ports = createGitOutputPorts({
        cwd,
        run,
        fetch,
        env: {
          GITHUB_REPOSITORY: "owner/profile",
          GITHUB_TOKEN: TOKEN,
          GITHUB_REF_NAME: "main",
        },
      });
      const input = commitInput({ mode: "pull-request" });
      await expect(ports.commitWidgets(input)).rejects.toThrow(/HTTP 503/);
      const before = await run(["rev-parse", "HEAD"]);
      await expect(ports.commitWidgets(input)).resolves.toEqual({
        didCommit: false,
        files: [],
      });
      expect(await run(["rev-parse", "HEAD"])).toEqual(before);
      expect(fetch).toHaveBeenCalledTimes(2);
    });
  }, 60_000);
});

describe("createGitOutputPorts", () => {
  it("stubs gistWidgets for T301", async () => {
    const { ports, fetch, run } = createHarness();

    await expect(
      ports.gistWidgets({
        files: [{ path: STATS_RELATIVE, contents: SVG }],
        format: "svg",
        canGist: true,
        dryRun: false,
      }),
    ).rejects.toThrow(/use T301 gist\.ts/);
    expect(fetch).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });
});
