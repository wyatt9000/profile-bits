import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { redactSecrets } from "@profile-bits/core";
import {
  discardBody,
  readBoundedBytes,
  waitWithSignal,
} from "../../integrations/src/transport.ts";
import type {
  CommitWidgetsInput,
  CommitWidgetsResult,
  DashboardDelivery,
  GistWidgetsResult,
  OutputPorts,
  WidgetBlob,
} from "./output.ts";
import {
  assertSafeWriteTargets,
  inspectDashboard,
  STALE_OUTPUT,
  underWidgetOutputDir,
  validateWidgetPaths,
  WriteFilesError,
  withWidgetDeliveryLock,
  writeStagedWidgetFiles,
} from "./write-files.ts";

const BOT_NAME = "github-actions[bot]";
const BOT_EMAIL = "41898282+github-actions[bot]@users.noreply.github.com";
const DEFAULT_PR_HEAD = "profile-bits/widgets";
const DEFAULT_PR_BASE = "main";
const DEFAULT_API_URL = "https://api.github.com";
const DEFAULT_GITHUB_SERVER = "https://github.com";
const GIT_AUTH_HEADER_ENV = "PROFILE_BITS_GIT_AUTHORIZATION";
const GITHUB_API_VERSION = "2022-11-28";
const GIST_STUB_MESSAGE = "use T301 gist.ts";
const PULL_REQUEST_RESPONSE_LIMIT = 1024 * 1024;
const PULL_REQUEST_TIMEOUT = 10_000;

export const PULL_REQUEST_PERMISSION_ERROR =
  "output_action: pull-request requires workflow permissions: pull-requests: write (and contents: write)";

export class GitOutputError extends Error {
  override readonly name: string = "GitOutputError";
}

/**
 * Thrown when `output_action: pull-request` is used without
 * `permissions: pull-requests: write` (GitHub typically returns HTTP 403
 * "Resource not accessible by integration").
 */
export class PullRequestPermissionError extends GitOutputError {
  override readonly name = "PullRequestPermissionError";

  constructor(message = PULL_REQUEST_PERMISSION_ERROR) {
    super(message);
  }
}

export type GitRunResult = {
  code: number;
  stdout: string;
  stderr: string;
};

type GitRunOptions = {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
};

export type GitHost = {
  run(argv: readonly string[], opts?: GitRunOptions): Promise<GitRunResult>;
  readFile(path: string): Promise<Uint8Array>;
  publishFiles(
    files: readonly WidgetBlob[],
    dashboard?: DashboardDelivery,
  ): Promise<readonly string[]>;
  withDeliveryLock: typeof withWidgetDeliveryLock;
  fetch(input: string | URL, init?: RequestInit): Promise<Response>;
  token?: string;
  /** Configured Git publishing credential. Omit to use checkout auth. */
  committerToken?: string;
  env: NodeJS.ProcessEnv;
  cwd: string;
};

type LocatedBlob = {
  relative: string;
  absolute: string;
  bytes: Uint8Array;
};

type GitObjectFormat = "sha1" | "sha256";

type GitEntry = {
  mode: string;
  oid: string;
};

type Destination = {
  branch: string;
  explicit: boolean;
  localTip?: string;
  remoteTip?: string;
};

type PublishingRemote = {
  target: string;
  authorization?: string;
};

const CHECKOUT_REMOTE: PublishingRemote = { target: "origin" };

/**
 * Git commit/PR implementation of {@link OutputPorts.commitWidgets}.
 *
 * Gist publishing is T301 (`gist.ts`); this factory stubs `gistWidgets`.
 * Inject a {@link GitHost} so tests never touch a real git repo or network.
 */
export function createGitOutputPorts(
  options: Partial<GitHost> = {},
): OutputPorts {
  const host = resolveHost(options);
  return {
    gistWidgets: async (): Promise<GistWidgetsResult> => {
      throw new GitOutputError(GIST_STUB_MESSAGE);
    },
    commitWidgets: (input) => commitWidgets(input, host),
  };
}

async function commitWidgets(
  input: CommitWidgetsInput,
  host: GitHost,
): Promise<CommitWidgetsResult> {
  input.signal?.throwIfAborted();
  if (input.dryRun) {
    return { didCommit: false, files: [] };
  }
  if (input.outputCondition === "data-changed" && !input.dataChanged) {
    return { didCommit: false, files: [] };
  }
  if (
    input.dashboard &&
    (input.dashboard.outputDir !== input.outputDir ||
      !input.files.length ||
      input.files.length !== input.dashboard.paths.length ||
      input.files.some(
        (file, i) =>
          !file.contents.length || file.path !== input.dashboard?.paths[i],
      ))
  ) {
    throw new GitOutputError("Incomplete dashboard publication");
  }
  if (input.files.length === 0) {
    return { didCommit: false, files: [] };
  }
  return host.withDeliveryLock(
    host.cwd,
    () => publishWidgets(input, host),
    input.dashboard,
  );
}

async function publishWidgets(
  input: CommitWidgetsInput,
  host: GitHost,
): Promise<CommitWidgetsResult> {
  const located = locateBlobs(host.cwd, input);
  const paths = located.map((file) => file.relative);
  await verifyWriteTargets(host, paths);
  const { dashboard } = input;
  if (dashboard) await inspectDashboard(host.cwd, dashboard);
  const remote = await publishingRemote(host);
  input.signal?.throwIfAborted();
  const destination = await resolveDestination(input, host, remote);
  if (
    destination.remoteTip !== undefined &&
    destination.localTip === undefined &&
    !destination.explicit
  ) {
    throw new GitOutputError(
      "could not verify the local widget destination tip",
    );
  }
  const tree = destination.remoteTip ?? destination.localTip ?? "HEAD";
  if (dashboard) await verifyDashboardTree(host, tree, dashboard);
  const objectFormat = await gitObjectFormat(host);
  const changed = await changedBlobs(host, tree, located, objectFormat);
  input.signal?.throwIfAborted();
  if (changed.length === 0) {
    if (destination.remoteTip === undefined) {
      await retryFirstWidgetPush(
        input,
        host,
        remote,
        destination,
        located,
        objectFormat,
      );
    } else if (input.mode === "pull-request") {
      // The caller can already be on the published branch. Compare with the
      // actual PR base instead of HEAD before retrying a partial publication.
      await gitRemote(
        host,
        remote,
        ["fetch", "--no-tags"],
        `refs/heads/${pullRequestBase(host)}`,
      );
      const merged = await host.run(
        ["merge-base", "--is-ancestor", destination.remoteTip, "FETCH_HEAD"],
        { cwd: host.cwd },
      );
      if (merged.code > 1) {
        throw gitFailure("git merge-base", merged, host);
      }
      if (merged.code === 1) {
        input.signal?.throwIfAborted();
        await openPullRequest(input, host, destination.branch);
      }
    }
    return { didCommit: false, files: [] };
  }

  if (
    destination.remoteTip !== undefined &&
    destination.localTip !== undefined &&
    destination.localTip !== destination.remoteTip
  ) {
    if (
      await isOwnedPendingCommit(
        input,
        host,
        destination,
        changed,
        located,
        objectFormat,
      )
    ) {
      input.signal?.throwIfAborted();
      await pushWidgetCommit(
        host,
        remote,
        destination,
        destination.localTip,
        input.signal,
      );
      if (input.mode === "pull-request") {
        await openPullRequest(input, host, destination.branch);
      }
      return { didCommit: false, files: [] };
    }
    throw new GitOutputError(
      "local widget branch differs from its remote tip; reconcile it before publishing",
    );
  }

  // A directory swap replaces even unchanged members. Verify ownership for all of them.
  const owned = dashboard ? located : changed;
  let filesToWrite = await planWorkingTreeWrites(host, owned, objectFormat);
  input.signal?.throwIfAborted();
  if (destination.explicit) {
    await selectBranch(host, destination);
    await verifyWriteTargets(host, paths);
    filesToWrite = await planWorkingTreeWrites(host, owned, objectFormat);
  }
  input.signal?.throwIfAborted();
  const written = dashboard
    ? await host.publishFiles(input.files, dashboard)
    : await host.publishFiles(filesToWrite);
  if (
    dashboard &&
    (written.length !== paths.length ||
      written.some((path, i) => path !== paths[i]))
  ) {
    throw new GitOutputError("Incomplete dashboard staging");
  }

  const gitOpts = { cwd: host.cwd };
  const changedPaths = changed.map((file) => file.relative);
  const add = await host.run(
    ["--literal-pathspecs", "add", "--", ...changedPaths],
    gitOpts,
  );
  if (add.code !== 0) {
    throw gitFailure("git add", add, host);
  }

  const committed = await host.run(
    [
      "--literal-pathspecs",
      "-c",
      `user.name=${BOT_NAME}`,
      "-c",
      `user.email=${BOT_EMAIL}`,
      "commit",
      "--only",
      "-m",
      input.message,
      "--",
      ...changedPaths,
    ],
    gitOpts,
  );
  if (isNothingToCommit(committed)) {
    if (dashboard)
      throw new GitOutputError(
        "Dashboard differs from the destination but no commit was created",
      );
    return { didCommit: false, files: written };
  }
  if (committed.code !== 0) {
    throw gitFailure("git commit", committed, host);
  }

  const revision = (await gitRead(host, ["rev-parse", "HEAD"])).trim();
  if (!isObjectId(revision)) {
    throw new GitOutputError(
      "could not identify the widget commit after creation",
    );
  }

  if (dashboard) {
    await verifyDashboardTree(host, revision, dashboard);
    if (
      (await changedBlobs(host, revision, located, objectFormat)).length !== 0
    ) {
      throw new GitOutputError(
        "Dashboard commit differs from the staged generation; publication stopped",
      );
    }
    const parent = await ownedPendingParent(input, host, revision);
    if (
      !parent ||
      !(await matchesWidgetCommit(host, parent, revision, changed))
    ) {
      throw new GitOutputError(
        "Dashboard commit contains unexpected changes; publication stopped",
      );
    }
  }
  await pushWidgetCommit(host, remote, destination, revision, input.signal);

  if (input.mode === "pull-request") {
    await openPullRequest(input, host, destination.branch);
  }

  return { didCommit: true, files: written };
}

async function verifyDashboardTree(
  host: GitHost,
  tree: string,
  dashboard: DashboardDelivery,
) {
  const listed = await gitRead(host, [
    "--literal-pathspecs",
    "ls-tree",
    "-r",
    "-z",
    "--name-only",
    tree,
    "--",
    dashboard.outputDir,
  ]);
  const expected = new Set(dashboard.paths);
  if (listed.split("\0").some((path) => path && !expected.has(path))) {
    throw new GitOutputError(STALE_OUTPUT);
  }
}

async function retryFirstWidgetPush(
  input: CommitWidgetsInput,
  host: GitHost,
  remote: PublishingRemote,
  destination: Destination,
  files: readonly LocatedBlob[],
  objectFormat: GitObjectFormat,
): Promise<void> {
  const pending = destination.localTip;
  if (pending === undefined) return;
  const parent = await ownedPendingParent(input, host, pending);
  if (parent === undefined) return;
  const changes = await changedBlobs(host, parent, files, objectFormat);
  if (changes.length === 0) return;
  if (!(await matchesWidgetCommit(host, parent, pending, changes))) {
    throw new GitOutputError(
      "could not verify the pending first widget publication",
    );
  }
  input.signal?.throwIfAborted();
  const remoteHeads = await gitRemote(host, remote, ["ls-remote", "--heads"]);
  if (
    !remoteHeads
      .split("\n")
      .some((line) => line.startsWith(`${parent}\trefs/heads/`))
  ) {
    throw new GitOutputError(
      "could not verify the pending first widget publication",
    );
  }
  await pushWidgetCommit(host, remote, destination, pending, input.signal);
  if (input.mode === "pull-request") {
    await openPullRequest(input, host, destination.branch);
  }
}

async function isOwnedPendingCommit(
  input: CommitWidgetsInput,
  host: GitHost,
  { localTip, remoteTip }: Destination,
  changed: readonly LocatedBlob[],
  files: readonly LocatedBlob[],
  objectFormat: GitObjectFormat,
): Promise<boolean> {
  if (localTip === undefined || remoteTip === undefined) return false;
  return (
    (await ownedPendingParent(input, host, localTip)) === remoteTip &&
    (await matchesWidgetCommit(host, remoteTip, localTip, changed)) &&
    (await changedBlobs(host, localTip, files, objectFormat)).length === 0
  );
}

async function ownedPendingParent(
  input: CommitWidgetsInput,
  host: GitHost,
  localTip: string,
): Promise<string | undefined> {
  const metadata = await gitRead(host, [
    "show",
    "--no-patch",
    "--format=%P%x00%an%x00%ae%x00%B",
    localTip,
  ]);
  const [parent, name, email, message] = metadata.split("\0");
  return parent !== undefined &&
    isObjectId(parent) &&
    name === BOT_NAME &&
    email === BOT_EMAIL &&
    message?.trim() === input.message.trim()
    ? parent
    : undefined;
}

async function matchesWidgetCommit(
  host: GitHost,
  parent: string,
  commit: string,
  changed: readonly LocatedBlob[],
): Promise<boolean> {
  const changes = (
    await gitRead(host, [
      "diff-tree",
      "-r",
      "--raw",
      "--no-renames",
      "-z",
      parent,
      commit,
    ])
  ).split("\0");
  const expected = new Set(changed.map(({ relative }) => relative));
  if (changes.length !== expected.size * 2 + 1) return false;
  for (let index = 0; index < changes.length - 1; index += 2) {
    const path = changes[index + 1];
    if (path === undefined || !expected.delete(path)) return false;
    const [previousMode, mode] = changes[index]?.split(" ") ?? [];
    if (
      (mode !== "100644" && mode !== "100755") ||
      (previousMode === ":000000"
        ? mode !== "100644"
        : previousMode !== `:${mode}`)
    ) {
      return false;
    }
  }
  return expected.size === 0;
}

async function openPullRequest(
  input: CommitWidgetsInput,
  host: GitHost,
  head: string,
): Promise<void> {
  const token = firstNonEmpty(
    host.token,
    host.env.INPUT_COMMITTER_TOKEN,
    host.env.GITHUB_TOKEN,
  );
  if (token === undefined) {
    throw new PullRequestPermissionError(
      `${PULL_REQUEST_PERMISSION_ERROR}: missing GitHub token`,
    );
  }
  const repository = host.env.GITHUB_REPOSITORY?.trim();
  if (
    repository === undefined ||
    !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(repository)
  ) {
    throw new GitOutputError(
      "output_action: pull-request requires GITHUB_REPOSITORY as owner/repo",
    );
  }
  const [owner, repo] = repository.split("/");
  if (owner === undefined || repo === undefined || repo === "") {
    throw new GitOutputError(
      "output_action: pull-request requires GITHUB_REPOSITORY as owner/repo",
    );
  }

  const api = (host.env.GITHUB_API_URL ?? DEFAULT_API_URL).replace(/\/$/, "");
  const url = `${api}/repos/${owner}/${repo}/pulls`;
  const base = pullRequestBase(host);

  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": GITHUB_API_VERSION,
    "User-Agent": "profile-bits",
  };
  const timeout = AbortSignal.timeout(PULL_REQUEST_TIMEOUT);
  const signal = input.signal
    ? AbortSignal.any([timeout, input.signal])
    : timeout;
  // A timed-out POST can already have created the PR. Check the exact
  // destination before every dashboard attempt, including a no-change retry.
  if (input.dashboard && (await existingPull())) return;
  const response = await waitWithSignal(
    () =>
      host.fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title: input.message,
          head,
          base,
          body: input.message,
        }),
        redirect: "error",
        signal,
      }),
    signal,
    discardBody,
  );
  discardBody(response);
  if (response.status === 422 && (await existingPull())) return;
  interpretPullRequestResponse(response.status);

  async function existingPull(): Promise<boolean> {
    const query = new URLSearchParams({
      state: "open",
      head: `${owner}:${head}`,
      base,
    });
    const existing = await waitWithSignal(
      () =>
        host.fetch(`${url}?${query}`, { headers, redirect: "error", signal }),
      signal,
      discardBody,
    );
    if (!existing.ok) {
      discardBody(existing);
      interpretPullRequestResponse(existing.status);
    }
    let pulls: unknown;
    try {
      const bytes = await readBoundedBytes(
        existing,
        PULL_REQUEST_RESPONSE_LIMIT,
        signal,
      );
      pulls = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      signal.throwIfAborted();
      throw new GitOutputError(
        "could not verify the existing pull request response",
      );
    }
    if (!Array.isArray(pulls)) {
      throw new GitOutputError(
        "could not verify the existing pull request response",
      );
    }
    const matched = pulls.some(
      (pull) =>
        pull?.head?.label === `${owner}:${head}` && pull?.base?.ref === base,
    );
    if (input.dashboard && pulls.length && !matched)
      throw new GitOutputError("could not verify the dashboard pull request");
    return matched;
  }
}

function interpretPullRequestResponse(status: number): void {
  if (status === 403) {
    throw new PullRequestPermissionError();
  }
  if (status < 200 || status >= 300) {
    throw new GitOutputError(`failed to open pull request (HTTP ${status})`);
  }
}

function locateBlobs(cwd: string, input: CommitWidgetsInput): LocatedBlob[] {
  try {
    const files = input.files.map((file) => {
      const relative = underWidgetOutputDir(input.outputDir, file.path);
      return {
        relative,
        absolute: join(cwd, relative),
        bytes: blobBytes(file.contents),
      };
    });
    validateWidgetPaths(files.map((file) => file.relative));
    return files;
  } catch (error) {
    if (error instanceof WriteFilesError) {
      throw new GitOutputError(error.message);
    }
    throw error;
  }
}

async function verifyWriteTargets(
  host: GitHost,
  paths: readonly string[],
): Promise<void> {
  try {
    await assertSafeWriteTargets(host.cwd, paths);
  } catch (error) {
    if (error instanceof WriteFilesError) {
      throw new GitOutputError(error.message);
    }
    throw error;
  }
}

async function changedBlobs(
  host: GitHost,
  tree: string,
  files: readonly LocatedBlob[],
  objectFormat: GitObjectFormat,
): Promise<LocatedBlob[]> {
  const entries = await readTreeEntries(host, tree, files);
  return files.filter((file) => {
    const entry = entries.get(file.relative);
    return (
      !isRegularGitEntry(entry) ||
      entry.oid !== gitBlobOid(file.bytes, objectFormat)
    );
  });
}

async function readTreeEntries(
  host: GitHost,
  tree: string,
  files: readonly LocatedBlob[],
): Promise<Map<string, GitEntry>> {
  const output = await gitRead(host, [
    "--literal-pathspecs",
    "ls-tree",
    "-z",
    tree,
    "--",
    ...files.map((file) => file.relative),
  ]);
  const entries = new Map<string, GitEntry>();
  for (const record of output.split("\0")) {
    const tab = record.indexOf("\t");
    if (tab === -1) continue;
    const [mode, , oid] = record.slice(0, tab).split(" ");
    if (mode !== undefined && oid !== undefined) {
      entries.set(record.slice(tab + 1), { mode, oid });
    }
  }
  return entries;
}

async function gitObjectFormat(host: GitHost): Promise<GitObjectFormat> {
  const objectFormat = (
    await gitRead(host, ["rev-parse", "--show-object-format"])
  ).trim();
  if (objectFormat !== "sha1" && objectFormat !== "sha256") {
    throw new GitOutputError("unsupported Git object format");
  }
  return objectFormat;
}

function gitBlobOid(bytes: Uint8Array, objectFormat: GitObjectFormat): string {
  return createHash(objectFormat)
    .update(`blob ${bytes.length}\0`)
    .update(bytes)
    .digest("hex");
}

function isRegularGitEntry(entry: GitEntry | undefined): entry is GitEntry {
  return entry?.mode === "100644" || entry?.mode === "100755";
}

async function planWorkingTreeWrites(
  host: GitHost,
  changed: readonly LocatedBlob[],
  objectFormat: GitObjectFormat,
): Promise<WidgetBlob[]> {
  const paths = changed.map(({ relative }) => relative);
  const modeChanges = await gitRead(host, [
    "--literal-pathspecs",
    "diff-files",
    "--summary",
    "--diff-filter=M",
    "--no-renames",
    "--no-ext-diff",
    "--",
    ...paths,
  ]);
  if (modeChanges.trim() !== "") {
    throw new GitOutputError(
      "widget output has uncommitted executable mode changes",
    );
  }
  const head = await readTreeEntries(host, "HEAD", changed);
  const index = await gitRead(host, [
    "--literal-pathspecs",
    "ls-files",
    "--stage",
    "-z",
    "--",
    ...paths,
  ]);
  const entries = new Map<string, GitEntry>();
  for (const record of index.split("\0")) {
    const tab = record.indexOf("\t");
    if (tab === -1) continue;
    const [mode, oid, stage] = record.slice(0, tab).split(" ");
    if (stage !== "0" || mode === undefined || oid === undefined) {
      throw new GitOutputError("widget output has unresolved index entries");
    }
    entries.set(record.slice(tab + 1), { mode, oid });
  }
  const writes: WidgetBlob[] = [];
  const emptyBlobOid = gitBlobOid(new Uint8Array(), objectFormat);
  for (const file of changed) {
    const original = head.get(file.relative);
    const staged = entries.get(file.relative);
    const intended = gitBlobOid(file.bytes, objectFormat);
    if (
      (original !== undefined && !isRegularGitEntry(original)) ||
      (staged?.oid !== original?.oid && staged?.oid !== intended) ||
      // An intent-to-add entry names the empty blob. A new empty staged file
      // is likewise not enough evidence that this run owns the index entry.
      (original === undefined && staged?.oid === emptyBlobOid) ||
      (staged !== undefined && staged.mode !== (original?.mode ?? "100644"))
    ) {
      throw new GitOutputError(
        `widget output has uncommitted index changes: ${file.relative}`,
      );
    }
    const working = await readWorkingFile(host, file.absolute);
    const workingOid =
      working === undefined ? undefined : gitBlobOid(working, objectFormat);
    if (workingOid === intended) continue;
    if (workingOid !== original?.oid) {
      throw new GitOutputError(
        `widget output has uncommitted working tree changes: ${file.relative}`,
      );
    }
    writes.push({ path: file.relative, contents: file.bytes });
  }
  return writes;
}

async function readWorkingFile(
  host: GitHost,
  path: string,
): Promise<Uint8Array | undefined> {
  try {
    return await host.readFile(path);
  } catch (error) {
    if (isNotFound(error)) {
      return undefined;
    }
    throw error;
  }
}

function blobBytes(contents: string | Uint8Array): Uint8Array {
  return typeof contents === "string"
    ? new TextEncoder().encode(contents)
    : contents;
}

async function resolveDestination(
  input: CommitWidgetsInput,
  host: GitHost,
  remote: PublishingRemote,
): Promise<Destination> {
  const configured = input.branch?.trim();
  if (input.mode === "commit" && !configured) {
    const current = await host.run(
      ["symbolic-ref", "--quiet", "--short", "HEAD"],
      { cwd: host.cwd },
    );
    if (current.code > 1) {
      throw gitFailure("git symbolic-ref", current, host);
    }
    const branch = firstNonEmpty(current.stdout.trim(), workflowBranch(host));
    if (branch === undefined) {
      throw new GitOutputError(
        "detached HEAD requires a branch workflow ref or committer_branch",
      );
    }
    const localTip = (await gitRead(host, ["rev-parse", "HEAD"])).trim();
    return resolveRemoteTip(
      host,
      remote,
      {
        branch: assertSafeRef(branch),
        explicit: false,
        ...(isObjectId(localTip) ? { localTip } : {}),
      },
      input.signal,
    );
  }
  const branch = assertSafeRef(configured || DEFAULT_PR_HEAD);
  if (input.mode === "pull-request" && branch === pullRequestBase(host)) {
    throw new GitOutputError(
      "pull-request output branch must differ from the base branch",
    );
  }
  const local = await host.run(
    ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`],
    { cwd: host.cwd },
  );
  if (local.code > 1) {
    throw gitFailure("git rev-parse", local, host);
  }
  const localTip = local.stdout.trim();
  const destination: Destination = { branch, explicit: true };
  if (isObjectId(localTip)) {
    destination.localTip = localTip;
  }
  return resolveRemoteTip(host, remote, destination, input.signal);
}

async function resolveRemoteTip(
  host: GitHost,
  remote: PublishingRemote,
  destination: Destination,
  signal: AbortSignal | undefined,
): Promise<Destination> {
  const ref = `refs/heads/${destination.branch}`;
  const output = (
    await gitRemote(host, remote, ["ls-remote", "--heads"], ref)
  ).trim();
  signal?.throwIfAborted();
  if (output === "") return destination;
  const [remoteTip, remoteRef] = output.split("\t");
  if (remoteTip === undefined || !isObjectId(remoteTip) || remoteRef !== ref) {
    throw new GitOutputError(
      "unexpected response for widget destination branch",
    );
  }
  await gitRemote(host, remote, ["fetch", "--no-tags"], ref);
  if ((await gitRead(host, ["rev-parse", "FETCH_HEAD"])).trim() !== remoteTip) {
    throw new GitOutputError(
      "widget destination branch changed during fetch; rerun the Action",
    );
  }
  return { ...destination, remoteTip };
}

async function selectBranch(
  host: GitHost,
  destination: Destination,
): Promise<void> {
  const { branch, localTip, remoteTip } = destination;
  if (localTip !== undefined) {
    if (remoteTip !== undefined && localTip !== remoteTip) {
      throw new GitOutputError(
        "local widget branch differs from its remote tip; reconcile it before publishing",
      );
    }
    await gitRead(host, ["switch", branch]);
  } else {
    await gitRead(host, ["switch", "--create", branch, remoteTip ?? "HEAD"]);
  }
}

function isObjectId(value: string): boolean {
  return /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value);
}

function workflowBranch(host: GitHost): string | undefined {
  const ref = host.env.GITHUB_REF;
  if (ref?.startsWith("refs/heads/")) {
    return ref.slice("refs/heads/".length);
  }
  if (ref === undefined && host.env.GITHUB_REF_TYPE !== "tag") {
    return host.env.GITHUB_REF_NAME?.trim();
  }
}

function pullRequestBase(host: GitHost): string {
  return assertSafeRef(
    firstNonEmpty(host.env.GITHUB_BASE_REF?.trim(), workflowBranch(host)) ??
      DEFAULT_PR_BASE,
  );
}

function assertSafeRef(ref: string): string {
  if (
    ref.startsWith("-") ||
    ref.includes("..") ||
    ref.endsWith(".") ||
    ref
      .split("/")
      .some(
        (part) => part === "" || part.startsWith(".") || part.endsWith(".lock"),
      ) ||
    !/^[A-Za-z0-9._/-]+$/.test(ref)
  ) {
    throw new GitOutputError("unsafe Git destination branch");
  }
  return ref;
}

function isNothingToCommit(result: GitRunResult): boolean {
  return /nothing to commit/i.test(`${result.stdout}\n${result.stderr}`);
}

async function gitRead(host: GitHost, args: string[]): Promise<string> {
  const result = await host.run(args, { cwd: host.cwd });
  if (result.code !== 0) {
    const command = args[0] === "--literal-pathspecs" ? args[1] : args[0];
    throw gitFailure(`git ${command}`, result, host);
  }
  return result.stdout;
}

async function publishingRemote(host: GitHost): Promise<PublishingRemote> {
  const token = host.committerToken?.trim();
  if (!token) {
    return CHECKOUT_REMOTE;
  }

  const urls = (
    await gitRead(host, ["remote", "get-url", "--push", "--all", "origin"])
  )
    .trim()
    .split(/\r?\n/);
  const remote = urls[0];
  if (urls.length !== 1 || !remote) {
    throw new GitOutputError(
      "committer_token requires a single Git push URL for origin",
    );
  }
  if (isLocalRemote(remote)) {
    return CHECKOUT_REMOTE;
  }

  const target = verifyGithubOrigin(remote, host.env);
  if (target.includes(token)) {
    throw new GitOutputError(
      "committer_token must not appear in the Git origin URL",
    );
  }
  const encoded = gitAuthorizationValue(token);
  const configured = await host.run(
    ["config", "--get-urlmatch", "http.extraHeader", target],
    { cwd: host.cwd },
  );
  if (configured.code !== 0 && configured.code !== 1) {
    throw new GitOutputError(
      "could not verify existing Git checkout credentials",
    );
  }
  const existing = /^authorization:\s*basic\s+(\S+)\s*$/i.exec(
    configured.stdout,
  );
  if (configured.code === 0 && existing?.[1] === encoded) {
    return CHECKOUT_REMOTE;
  }
  return { target, authorization: `Authorization: Basic ${encoded}` };
}

function isLocalRemote(remote: string): boolean {
  if (!remote.includes(":") || /^[A-Za-z]:[\\/]/.test(remote)) {
    return !remote.startsWith("-");
  }
  const url = URL.parse(remote);
  return (
    url?.protocol === "file:" &&
    (url.hostname === "" || url.hostname === "localhost")
  );
}

function verifyGithubOrigin(remote: string, env: NodeJS.ProcessEnv): string {
  const url = URL.parse(remote);
  const server = URL.parse(
    env.GITHUB_SERVER_URL?.trim() || DEFAULT_GITHUB_SERVER,
  );
  const path = url?.pathname.replace(/\/$/, "");
  const repository = path?.slice(1).replace(/\.git$/, "");
  const expected = env.GITHUB_REPOSITORY?.trim();
  if (
    !url ||
    !server ||
    url.protocol !== "https:" ||
    server.protocol !== "https:" ||
    url.origin !== server.origin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    server.username ||
    server.password ||
    server.search ||
    server.hash ||
    server.pathname !== "/" ||
    !repository ||
    !/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
    (expected && expected.toLowerCase() !== repository.toLowerCase())
  ) {
    throw new GitOutputError(
      "committer_token requires an HTTPS origin for the verified GitHub repository",
    );
  }
  return `${url.origin}${path}`;
}

function gitAuthorizationValue(token: string): string {
  return Buffer.from(`x-access-token:${token}`, "utf8").toString("base64");
}

async function pushWidgetCommit(
  host: GitHost,
  remote: PublishingRemote,
  destination: Destination,
  revision: string,
  signal?: AbortSignal,
): Promise<void> {
  const { branch, remoteTip } = destination;
  if (remoteTip !== undefined) {
    const ancestor = await host.run(
      ["merge-base", "--is-ancestor", remoteTip, revision],
      { cwd: host.cwd },
    );
    if (ancestor.code > 1) throw gitFailure("git merge-base", ancestor, host);
    if (ancestor.code !== 0) {
      throw new GitOutputError(
        "widget commit does not extend the verified remote tip",
      );
    }
  }
  // The explicit lease also protects a branch that was absent at preflight.
  // The ancestry check keeps existing branches strictly fast-forward-only.
  const ref = `refs/heads/${branch}`;
  signal?.throwIfAborted();
  await gitRemote(
    host,
    remote,
    [
      "push",
      "--no-follow-tags",
      `--force-with-lease=${ref}:${remoteTip ?? ""}`,
    ],
    `${revision}:${ref}`,
  );
}

async function gitRemote(
  host: GitHost,
  remote: PublishingRemote,
  command: string[],
  refspec?: string,
): Promise<string> {
  const args = [
    ...command,
    remote.target,
    ...(refspec === undefined ? [] : [refspec]),
  ];
  const opts: GitRunOptions = { cwd: host.cwd };
  if (remote.authorization !== undefined) {
    const headerKey = `http.${remote.target}.extraHeader`;
    // Git applies URL-matched headers to its own HTTPS requests. Clear the
    // checkout header for this process so retries use just the selected token.
    args.unshift(
      "-c",
      `${headerKey}=`,
      `--config-env=${headerKey}=${GIT_AUTH_HEADER_ENV}`,
      "-c",
      `http.${remote.target}.followRedirects=false`,
      "-c",
      `http.${remote.target}.sslVerify=true`,
      "-c",
      "credential.helper=",
      "-c",
      "core.askPass=",
    );
    opts.env = scopedGitEnvironment(remote.authorization);
  }
  const result = await host.run(args, opts);
  if (result.code !== 0) {
    throw gitFailure(`git ${command[0]}`, result, host);
  }
  return result.stdout;
}

function scopedGitEnvironment(authorization: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    [GIT_AUTH_HEADER_ENV]: authorization,
    GIT_TERMINAL_PROMPT: "0",
  };
  for (const name of [
    "GIT_TRACE",
    "GIT_TRACE_PACKET",
    "GIT_TRACE_CURL",
    "GIT_CURL_VERBOSE",
    "GIT_TRACE2",
    "GIT_TRACE2_EVENT",
    "GIT_TRACE2_PERF",
  ]) {
    env[name] = "0";
  }
  delete env.GIT_TRACE2_CONFIG_PARAMS;
  delete env.GIT_TRACE2_ENV_VARS;
  delete env.GIT_SSL_NO_VERIFY;
  delete env.GIT_ASKPASS;
  delete env.SSH_ASKPASS;
  return env;
}

function gitFailure(
  step: string,
  result: GitRunResult,
  host: GitHost,
): GitOutputError {
  const detail =
    result.stderr.trim() || result.stdout.trim() || `exit ${result.code}`;
  const safe = redactSecrets(detail, [
    host.token,
    host.committerToken,
    host.committerToken
      ? gitAuthorizationValue(host.committerToken.trim())
      : undefined,
    host.env.INPUT_COMMITTER_TOKEN,
    host.env.INPUT_GITHUB_TOKEN,
    host.env.GITHUB_TOKEN,
  ]);
  return new GitOutputError(
    `${step} failed: ${safe.replace(/(https?:\/\/)[^\s/@]+@/gi, "$1[redacted]@")}`,
  );
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "ENOENT"
  );
}

function firstNonEmpty(
  ...values: Array<string | undefined>
): string | undefined {
  for (const value of values) {
    if (value !== undefined && value.trim() !== "") {
      return value;
    }
  }
  return undefined;
}

function resolveHost(options: Partial<GitHost>): GitHost {
  const env = options.env ?? process.env;
  const cwd = options.cwd ?? env.GITHUB_WORKSPACE ?? process.cwd();
  const committerToken = options.committerToken?.trim();
  return {
    cwd,
    env,
    ...(options.token === undefined ? {} : { token: options.token }),
    ...(options.committerToken === undefined
      ? {}
      : { committerToken: options.committerToken }),
    run:
      options.run ??
      ((argv, opts) => defaultGitRun(argv, opts, committerToken)),
    readFile: options.readFile ?? ((path) => readFile(path)),
    withDeliveryLock: options.withDeliveryLock ?? withWidgetDeliveryLock,
    publishFiles:
      options.publishFiles ??
      ((files, dashboard) => writeStagedWidgetFiles(files, cwd, dashboard)),
    fetch: options.fetch ?? globalThis.fetch.bind(globalThis),
  };
}

function defaultGitRun(
  argv: readonly string[],
  opts: GitRunOptions = {},
  committerToken?: string,
): Promise<GitRunResult> {
  return new Promise((resolve) => {
    // Git subprocesses need only the scoped header, never the raw override
    // inherited from the Action's input environment or a CLI token variable.
    let env = opts.env;
    if (committerToken) {
      env = { ...(env ?? process.env) };
      for (const [key, value] of Object.entries(env)) {
        if (value?.trim() === committerToken) delete env[key];
      }
    }
    const child = spawn("git", [...argv], {
      cwd: opts.cwd,
      ...(env === undefined ? {} : { env }),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const done = (result: GitRunResult) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(result);
    };
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      done({ code: 1, stdout, stderr: error.message });
    });
    child.on("close", (code) => {
      done({ code: code ?? 1, stdout, stderr });
    });
  });
}
