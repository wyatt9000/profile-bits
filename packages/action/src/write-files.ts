import type { Stats } from "node:fs";
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  rmdir,
  writeFile,
} from "node:fs/promises";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { findWidgetOutputPathConflict } from "@profile-bits/core";
import type { WriteWidgetFiles } from "./engine.ts";
import type { DashboardDelivery, WidgetBlob } from "./output.ts";

export class WriteFilesError extends Error {
  override readonly name = "WriteFilesError";
}

export type WriteFilesHost = {
  cwd: string;
  mkdir: (path: string) => Promise<void>;
  writeFile: (path: string, contents: Uint8Array) => Promise<void>;
  replaceFile: (source: string, destination: string) => Promise<void>;
};

type LocatedFile = {
  relative: string;
  absolute: string;
  bytes: Uint8Array;
};

type StagedFile = {
  destination: string;
  directory: string;
  original?: string;
};

const LOCK = ".profile-bits-write.lock";
const BUSY = `widget delivery lock exists (${LOCK}); check for another run or an interrupted delivery`;
export const STALE_OUTPUT =
  "Dashboard output contains unplanned files. Preserve them and choose a fresh, dedicated output_dir.";

function validateDashboard(
  dashboard: DashboardDelivery,
  paths: readonly string[],
) {
  const { outputDir, paths: planned } = dashboard;
  if (
    normalizeWidgetPath(outputDir) !== outputDir ||
    !planned.length ||
    paths.length !== planned.length ||
    paths.some(
      (path, i) =>
        normalizeWidgetPath(path) !== path ||
        !path.startsWith(`${outputDir}/`) ||
        path !== planned[i],
    )
  ) {
    throw new WriteFilesError(
      "Dashboard requires all planned files under one dedicated output_dir",
    );
  }
  validateWidgetPaths(paths);
}

async function directoryExists(path: string): Promise<boolean> {
  try {
    if (!(await lstat(path)).isDirectory())
      throw new WriteFilesError("Unsafe dashboard directory");
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** Never replace a directory containing unrelated or stale user files. */
export async function inspectDashboard(
  cwd: string,
  dashboard: DashboardDelivery,
  root = join(cwd, dashboard.outputDir),
): Promise<boolean> {
  const { outputDir, paths } = dashboard;
  validateDashboard(dashboard, paths);
  await assertSafeWriteTargets(cwd, paths);
  if (!(await directoryExists(root))) return false;
  const visit = async (dir: string, prefix: string) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = `${prefix}/${entry.name}`;
      if (
        entry.isDirectory() &&
        paths.some((file) => file.startsWith(`${path}/`))
      ) {
        await visit(join(dir, entry.name), path);
      } else if (!entry.isFile() || !paths.includes(path)) {
        throw new WriteFilesError(STALE_OUTPUT);
      }
    }
  };
  await visit(root, outputDir);
  return true;
}

function inventory({ outputDir, paths }: DashboardDelivery): string {
  return JSON.stringify([outputDir, paths.toSorted()]);
}

/**
 * A killed process may leave the previous directory between the two renames.
 * Only take over a dead local PID's exact plan. An unknown lock is never stolen.
 */
export async function recoverInterruptedDashboard(
  cwd: string,
  dashboard: DashboardDelivery,
) {
  const lock = join(cwd, LOCK);
  if (!(await directoryExists(lock))) return;
  const marker = join(lock, "owner");
  let owner: string;
  try {
    const info = await lstat(marker);
    if (!info.isFile() || info.nlink !== 1 || info.size > 64 * 1024)
      throw new Error();
    owner = await readFile(marker, "utf8");
    const { pid, host, plan } = JSON.parse(owner);
    if (
      host !== hostname() ||
      !Number.isSafeInteger(pid) ||
      pid <= 0 ||
      plan !== inventory(dashboard)
    )
      throw new Error();
    try {
      process.kill(pid, 0);
      throw new Error();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
    }
  } catch {
    throw new WriteFilesError(BUSY);
  }
  const claim = join(lock, "recovering");
  try {
    await mkdir(claim);
  } catch {
    throw new WriteFilesError(BUSY);
  }
  try {
    if ((await readFile(marker, "utf8")) !== owner)
      throw new WriteFilesError(BUSY);
    const previous = join(lock, "previous");
    const next = join(lock, "next");
    const entries = await readdir(lock);
    if (
      entries.some(
        (name) => !["previous", "next", "owner", "recovering"].includes(name),
      )
    )
      throw new WriteFilesError(BUSY);
    const exists = await inspectDashboard(cwd, dashboard);
    const staged = await inspectDashboard(cwd, dashboard, next);
    if (await inspectDashboard(cwd, dashboard, previous)) {
      if (!exists) {
        await rename(previous, join(cwd, dashboard.outputDir));
      } else {
        // A completed swap can leave only the backup, never another candidate.
        if (staged) throw new WriteFilesError(BUSY);
        for (const file of dashboard.paths) {
          if (!(await existingFile(join(cwd, file))))
            throw new WriteFilesError(BUSY);
        }
      }
    }
  } catch (error) {
    await rmdir(claim);
    throw error;
  }
  await rm(lock, { recursive: true });
}

/** Serialize delivery in a checkout, including writes from concurrent processes. */
export async function withWidgetDeliveryLock<Value>(
  cwd: string,
  deliver: () => Promise<Value>,
  dashboard?: DashboardDelivery,
): Promise<Value> {
  const lock = join(cwd, LOCK);
  if (dashboard) await recoverInterruptedDashboard(cwd, dashboard);
  try {
    await mkdir(lock, { mode: 0o700 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new WriteFilesError(BUSY);
    }
    throw error;
  }
  try {
    if (dashboard) {
      const owner = {
        pid: process.pid,
        host: hostname(),
        plan: inventory(dashboard),
      };
      await writeFile(join(lock, "owner"), JSON.stringify(owner), {
        flag: "wx",
      });
    }
    return await deliver();
  } finally {
    if (dashboard) {
      // Leave an uncertain rollback intact for recovery instead of discarding it.
      if (!(await directoryExists(join(lock, "previous"))))
        await rm(lock, { recursive: true });
    } else {
      await rmdir(lock);
    }
  }
}

/**
 * Disk-only {@link WriteWidgetFiles}. Engine already prefixes `output_dir`
 * onto each blob path. Does not git-commit.
 */
export function createWriteWidgetFiles(
  host: Partial<WriteFilesHost> = {},
): WriteWidgetFiles {
  const resolved = resolveHost(host);
  return async (files, dashboard) => {
    const located = locateFiles(files, resolved.cwd);
    if (dashboard)
      validateDashboard(
        dashboard,
        located.map(({ relative }) => relative),
      );
    if (located.length === 0) return [];
    return withWidgetDeliveryLock(
      resolved.cwd,
      () =>
        dashboard
          ? stageDashboard(located, resolved, dashboard)
          : stageAndWrite(located, resolved),
      dashboard,
    );
  };
}

/** For publishers that already hold the checkout delivery lock. */
export async function writeStagedWidgetFiles(
  files: readonly WidgetBlob[],
  cwd: string,
  dashboard?: DashboardDelivery,
): Promise<readonly string[]> {
  const located = locateFiles(files, cwd);
  const host = resolveHost({ cwd });
  return dashboard
    ? stageDashboard(located, host, dashboard)
    : stageAndWrite(located, host);
}

/**
 * Verify every staged byte before the two directory renames. Readers can see a
 * brief absence during replacement but never a mix of the two generations.
 */
async function stageDashboard(
  located: readonly LocatedFile[],
  host: WriteFilesHost,
  dashboard: DashboardDelivery,
) {
  const { outputDir, paths, signal } = dashboard;
  validateDashboard(
    dashboard,
    located.map(({ relative }) => relative),
  );
  signal?.throwIfAborted();
  const destination = join(host.cwd, outputDir);
  const next = join(host.cwd, LOCK, "next");
  const previous = join(host.cwd, LOCK, "previous");
  const exists = await inspectDashboard(host.cwd, dashboard);
  let identical = exists;
  await mkdir(next);
  if (exists) await chmod(next, (await lstat(destination)).mode & 0o777);
  for (const { relative, absolute, bytes } of located) {
    signal?.throwIfAborted();
    const original = await existingFile(absolute);
    if (!original || !(await readFile(absolute)).equals(bytes))
      identical = false;
    const staged = join(next, relative.slice(outputDir.length + 1));
    await host.mkdir(dirname(staged));
    await host.writeFile(staged, bytes);
    if (original) await chmod(staged, original.mode & 0o777);
  }
  await inspectDashboard(host.cwd, dashboard, next);
  for (const { relative, bytes } of located) {
    const staged = join(next, relative.slice(outputDir.length + 1));
    if (
      !bytes.length ||
      !(await existingFile(staged)) ||
      !(await readFile(staged)).equals(bytes)
    ) {
      throw new WriteFilesError("Staged dashboard failed byte validation");
    }
  }
  signal?.throwIfAborted();
  if (identical) return paths;
  await host.mkdir(dirname(destination));
  if ((await inspectDashboard(host.cwd, dashboard)) !== exists)
    throw new WriteFilesError(STALE_OUTPUT);
  if (exists) await rename(destination, previous);
  try {
    // A user file may have appeared since the final working-tree check.
    if (exists) await inspectDashboard(host.cwd, dashboard, previous);
    signal?.throwIfAborted();
    await host.replaceFile(next, destination);
  } catch (error) {
    if (!(await directoryExists(next)) && (await directoryExists(destination)))
      await rename(destination, next);
    if (exists) await rename(previous, destination);
    throw error;
  }
  if (exists) await rm(previous, { recursive: true });
  return paths;
}

function locateFiles(files: readonly WidgetBlob[], cwd: string): LocatedFile[] {
  const located = files.map((file) => locateFile(cwd, file));
  validateWidgetPaths(located.map((file) => file.relative));
  return located;
}

async function stageAndWrite(
  located: readonly LocatedFile[],
  host: WriteFilesHost,
): Promise<readonly string[]> {
  const paths = located.map((file) => file.relative);
  await assertSafeWriteTargets(host.cwd, paths);
  const tempDirectories: string[] = [];
  const staged: StagedFile[] = [];
  const replaced: StagedFile[] = [];
  let preserveBackups = false;
  try {
    for (const { relative, absolute, bytes } of located) {
      const parent = dirname(absolute);
      await host.mkdir(parent);
      const directory = await mkdtemp(join(parent, ".profile-bits-stage-"));
      tempDirectories.push(directory);
      await writeFile(join(directory, "target"), relative);
      const next = join(directory, "next");
      const previous = await existingFile(absolute);
      const original =
        previous === undefined ? undefined : join(directory, "original");
      if (original !== undefined) {
        await copyFile(absolute, original);
      }
      await host.writeFile(next, bytes);
      if (previous !== undefined) {
        await chmod(next, previous.mode & 0o777);
      }
      staged.push({ destination: absolute, directory, original });
    }
    await assertSafeWriteTargets(host.cwd, paths);
    for (const file of staged) {
      await host.replaceFile(join(file.directory, "next"), file.destination);
      replaced.push(file);
    }
  } catch (error) {
    const rollbackErrors: unknown[] = [];
    for (const file of replaced.reverse()) {
      try {
        if (file.original === undefined) {
          await rm(file.destination);
        } else {
          await rename(file.original, file.destination);
        }
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    if (rollbackErrors.length > 0) {
      preserveBackups = true;
      throw new AggregateError(
        [error, ...rollbackErrors],
        `widget delivery incomplete; recovery data remains in ${tempDirectories.join(", ")}`,
      );
    }
    throw error;
  } finally {
    if (!preserveBackups) {
      await Promise.all(
        tempDirectories.map((directory) =>
          rm(directory, { recursive: true, force: true }),
        ),
      );
    }
  }
  return paths;
}

async function existingFile(path: string): Promise<Stats | undefined> {
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.nlink !== 1) {
      throw new WriteFilesError("widget target changed before staging");
    }
    return info;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

function locateFile(cwd: string, file: WidgetBlob): LocatedFile {
  const relative = normalizeWidgetPath(file.path);
  return {
    relative,
    absolute: join(cwd, relative),
    bytes: blobBytes(file.contents),
  };
}

function normalizeWidgetPath(relativePath: string, allowRoot = false): string {
  const portable = relativePath.replaceAll("\\", "/");
  if (portable.startsWith("/") || portable.includes(":")) {
    throw new WriteFilesError("widget file path escapes output_dir");
  }
  for (const character of portable) {
    const code = character.charCodeAt(0);
    if (code < 32 || code === 127) {
      throw new WriteFilesError(
        "widget file path contains a control character",
      );
    }
  }
  const segments = portable
    .split("/")
    .filter((part) => part !== "" && part !== ".");
  if (segments.includes("..")) {
    throw new WriteFilesError("widget file path escapes output_dir");
  }
  if (segments.length === 0 && !allowRoot) {
    throw new WriteFilesError("widget file path must name a file");
  }
  for (const segment of segments) {
    if (segment.endsWith(".") || segment.endsWith(" ")) {
      throw new WriteFilesError(
        "widget file path has an unsupported trailing dot or space",
      );
    }
    const protectedName = segment.toLowerCase();
    if (protectedName === "readme.md") {
      throw new WriteFilesError("Action must not patch README.md");
    }
    if (protectedName === ".git" || protectedName === "git~1") {
      throw new WriteFilesError("Action must not write Git metadata");
    }
    if (protectedName === ".profile-bits-write.lock") {
      throw new WriteFilesError(
        "widget file path conflicts with the delivery lock",
      );
    }
  }
  return segments.join("/");
}

export function underWidgetOutputDir(outputDir: string, path: string): string {
  const root = normalizeWidgetPath(outputDir, true);
  const relative = normalizeWidgetPath(path);
  if (root === "" || relative.startsWith(`${root}/`)) {
    return relative;
  }
  if (relative === root) {
    throw new WriteFilesError(
      "widget file path must name a file under output_dir",
    );
  }
  return `${root}/${relative}`;
}

export function validateWidgetPaths(paths: readonly string[]): void {
  const conflict = findWidgetOutputPathConflict(paths);
  if (conflict === "duplicate") {
    throw new WriteFilesError("multiple widgets produce the same output file");
  }
  if (conflict === "file-directory") {
    throw new WriteFilesError(
      "a widget output file conflicts with a directory",
    );
  }
}

export async function assertSafeWriteTargets(
  cwd: string,
  paths: readonly string[],
): Promise<void> {
  const inspectedParents = new Set<string>();
  for (const path of paths) {
    const segments = path.split("/");
    let absolute = cwd;
    for (const [index, segment] of segments.entries()) {
      absolute = join(absolute, segment);
      const isFile = index === segments.length - 1;
      if (inspectedParents.has(absolute)) {
        continue;
      }
      let info: Stats;
      try {
        info = await lstat(absolute);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          break;
        }
        throw error;
      }
      if (
        info.isSymbolicLink() ||
        (isFile ? !info.isFile() || info.nlink !== 1 : !info.isDirectory())
      ) {
        throw new WriteFilesError(
          "widget file path conflicts with an unsafe file or directory",
        );
      }
      if (!isFile) {
        inspectedParents.add(absolute);
      }
    }
  }
}

function blobBytes(contents: string | Uint8Array): Uint8Array {
  return typeof contents === "string"
    ? new TextEncoder().encode(contents)
    : contents;
}

function resolveHost(options: Partial<WriteFilesHost>): WriteFilesHost {
  const cwd = options.cwd ?? process.env.GITHUB_WORKSPACE ?? process.cwd();
  return {
    cwd,
    writeFile:
      options.writeFile ?? ((path, contents) => writeFile(path, contents)),
    replaceFile: options.replaceFile ?? rename,
    mkdir:
      options.mkdir ??
      ((path) => mkdir(path, { recursive: true }).then(() => undefined)),
  };
}
