import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createWriteWidgetFiles } from "./write-files.ts";

const CWD = "/repo";
const RELATIVE = "profile-bits/wakatime.svg";
const SVG = "<svg />";

function bytes(contents: string): Uint8Array {
  return new TextEncoder().encode(contents);
}

function createHarness() {
  const writeFile = vi.fn(async () => {});
  const mkdir = vi.fn(async () => {});
  const writeFiles = createWriteWidgetFiles({
    cwd: CWD,
    writeFile,
    mkdir,
  });
  return { writeFiles, writeFile, mkdir };
}

async function inWorkspace(test: (cwd: string) => Promise<void>) {
  const cwd = await mkdtemp(join(tmpdir(), "profile-bits-files-fixture-"));
  try {
    await test(cwd);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

describe("complete dashboard delivery", () => {
  const paths = [
    "tiles/card",
    "tiles/card-dark",
    "summary",
    "summary-dark",
  ].map((stem) => `images/set/${stem}.svg`);
  const dashboard = { outputDir: "images/set", paths };
  const files = (generation: string) =>
    paths.map((path) => ({ path, contents: `${generation} ${path}` }));
  const read = (cwd: string) =>
    Promise.all(paths.map((path) => readFile(join(cwd, path), "utf8")));

  it.each([false, true])(
    "rejects short staging, interruption and concurrent delivery (seeded: %s)",
    async (seeded) => {
      await inWorkspace(async (cwd) => {
        const publish = createWriteWidgetFiles({ cwd });
        if (seeded) await publish(files("old"), dashboard);
        const previous = async () => {
          if (seeded)
            expect(await read(cwd)).toEqual(
              files("old").map(({ contents }) => contents),
            );
          else
            await expect(
              stat(join(cwd, dashboard.outputDir)),
            ).rejects.toMatchObject({ code: "ENOENT" });
          await expect(
            stat(join(cwd, ".profile-bits-write.lock")),
          ).rejects.toMatchObject({ code: "ENOENT" });
        };
        await expect(
          publish(files("new").slice(0, -1), dashboard),
        ).rejects.toThrow(/all planned/);
        await previous();
        const broken = createWriteWidgetFiles({
          cwd,
          writeFile: (path, bytes) =>
            writeFile(
              path,
              path.endsWith("summary-dark.svg") ? bytes.slice(1) : bytes,
            ),
        });
        await expect(broken(files("new"), dashboard)).rejects.toThrow(
          /byte validation/,
        );
        await previous();
        const interrupted = createWriteWidgetFiles({
          cwd,
          replaceFile: async (next, target) => {
            await expect(publish(files("racer"), dashboard)).rejects.toThrow(
              /delivery lock exists/,
            );
            await rename(next, target);
            throw new Error("interrupted after replacement");
          },
        });
        await expect(interrupted(files("new"), dashboard)).rejects.toThrow(
          /interrupted after replacement/,
        );
        await previous();
        await publish(files("new"), dashboard);
        const installed = await stat(join(cwd, paths[0]));
        await publish(files("new"), dashboard);
        expect((await stat(join(cwd, paths[0]))).ino).toBe(installed.ino);
        expect(await read(cwd)).toEqual(
          files("new").map(({ contents }) => contents),
        );
      });
    },
  );

  it.each(["old.png", "tiles/old.png", "README.md", "demo.svg"])(
    "refuses an unplanned %s without erasing user files",
    async (name) => {
      await inWorkspace(async (cwd) => {
        const publish = createWriteWidgetFiles({ cwd });
        await publish(files("old"), dashboard);
        const extra = join(cwd, dashboard.outputDir, name);
        await writeFile(extra, "keep");
        await expect(publish(files("new"), dashboard)).rejects.toThrow(
          /fresh, dedicated output_dir/,
        );
        expect(await read(cwd)).toEqual(
          files("old").map(({ contents }) => contents),
        );
        expect(await readFile(extra, "utf8")).toBe("keep");
      });
    },
  );
});

describe("createWriteWidgetFiles", () => {
  it("writes svg bytes under a cwd-relative path and returns paths", async () => {
    await inWorkspace(async (cwd) => {
      const writeFiles = createWriteWidgetFiles({ cwd });
      await expect(
        writeFiles([{ path: RELATIVE, contents: bytes(SVG) }]),
      ).resolves.toEqual([RELATIVE]);
      await expect(readFile(join(cwd, RELATIVE), "utf8")).resolves.toBe(SVG);
      await expect(readdir(join(cwd, dirname(RELATIVE)))).resolves.toEqual([
        "wakatime.svg",
      ]);
    });
  });

  it("encodes string contents as utf8", async () => {
    await inWorkspace(async (cwd) => {
      const stage = vi.fn(async (path: string, contents: Uint8Array) =>
        writeFile(path, contents),
      );
      const writeFiles = createWriteWidgetFiles({ cwd, writeFile: stage });
      await writeFiles([{ path: RELATIVE, contents: SVG }]);
      expect(stage).toHaveBeenCalledExactlyOnceWith(
        expect.stringMatching(/\.profile-bits-stage-[^/]+\/next$/),
        bytes(SVG),
      );
      await expect(readFile(join(cwd, RELATIVE), "utf8")).resolves.toBe(SVG);
    });
  });

  it.each([false, true])(
    "restores the light/dark set after the second publish fails (light existed: %s)",
    async (hasLight) => {
      await inWorkspace(async (cwd) => {
        const paired = "profile-bits/wakatime-dark.svg";
        const light = join(cwd, RELATIVE);
        const dark = join(cwd, paired);
        await mkdir(dirname(light));
        if (hasLight) await writeFile(light, "old light", { mode: 0o640 });
        await writeFile(dark, "old dark");
        const replaceFile = vi
          .fn<typeof rename>()
          .mockImplementationOnce(rename)
          .mockRejectedValueOnce(
            new Error("fixture failed during dark rename"),
          );
        const publish = createWriteWidgetFiles({ cwd, replaceFile });

        await expect(
          publish([
            { path: RELATIVE, contents: "new light" },
            { path: paired, contents: "new dark" },
          ]),
        ).rejects.toThrow("fixture failed during dark rename");
        if (hasLight) {
          await expect(readFile(light, "utf8")).resolves.toBe("old light");
          expect((await stat(light)).mode & 0o777).toBe(0o640);
        } else {
          await expect(stat(light)).rejects.toMatchObject({ code: "ENOENT" });
        }
        await expect(readFile(dark, "utf8")).resolves.toBe("old dark");
        await expect(readdir(dirname(light))).resolves.toEqual(
          hasLight
            ? ["wakatime-dark.svg", "wakatime.svg"]
            : ["wakatime-dark.svg"],
        );
        await expect(readdir(cwd)).resolves.toEqual(["profile-bits"]);
      });
    },
  );

  it("rejects a competing delivery and can retry after the first completes", async () => {
    await inWorkspace(async (cwd) => {
      const started = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      const first = createWriteWidgetFiles({
        cwd,
        replaceFile: async (source, destination) => {
          started.resolve();
          await release.promise;
          await rename(source, destination);
        },
      });
      const second = createWriteWidgetFiles({ cwd });
      const pending = first([{ path: RELATIVE, contents: "first" }]);
      await started.promise;
      try {
        await expect(
          second([{ path: RELATIVE, contents: "second" }]),
        ).rejects.toThrow(/delivery lock exists/);
      } finally {
        release.resolve();
        await pending;
      }
      await expect(readFile(join(cwd, RELATIVE), "utf8")).resolves.toBe(
        "first",
      );
      await expect(
        second([{ path: RELATIVE, contents: "second" }]),
      ).resolves.toEqual([RELATIVE]);
      await expect(readFile(join(cwd, RELATIVE), "utf8")).resolves.toBe(
        "second",
      );
    });
  });

  it("rejects README.md without writing", async () => {
    const { writeFiles, writeFile, mkdir } = createHarness();

    await expect(
      writeFiles([{ path: "README.md", contents: "# patched" }]),
    ).rejects.toThrow(/README\.md/);

    expect(writeFile).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
  });

  it("rejects .. path segments without writing", async () => {
    const { writeFiles, writeFile, mkdir } = createHarness();

    await expect(
      writeFiles([{ path: "../secrets.svg", contents: SVG }]),
    ).rejects.toThrow(/escapes/);

    expect(writeFile).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
  });

  it("returns [] for an empty list without writing", async () => {
    const { writeFiles, writeFile, mkdir } = createHarness();

    const paths = await writeFiles([]);

    expect(paths).toEqual([]);
    expect(writeFile).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
  });

  it.each([
    "/absolute.svg",
    "C:/absolute.svg",
    "nested/.git/config",
    "nested/readme.md",
    "card\noutput.svg",
  ])("rejects unsafe output path before writing any files", async (unsafe) => {
    const { writeFiles, writeFile, mkdir } = createHarness();
    await expect(
      writeFiles([
        { path: RELATIVE, contents: SVG },
        { path: unsafe, contents: SVG },
      ]),
    ).rejects.toThrow();
    expect(writeFile).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
  });

  it("rejects equivalent output paths before any disk writes", async () => {
    const { writeFiles, writeFile, mkdir } = createHarness();
    await expect(
      writeFiles([
        { path: RELATIVE, contents: SVG },
        { path: "profile-bits/./wakatime.svg", contents: SVG },
      ]),
    ).rejects.toThrow(/same output file/);
    expect(writeFile).not.toHaveBeenCalled();
    expect(mkdir).not.toHaveBeenCalled();
  });

  it("rejects a linked target without materializing the earlier valid file", async () => {
    const root = await mkdtemp(join(tmpdir(), "profile-bits-files-fixture-"));
    try {
      const cwd = join(root, "checkout");
      const outside = join(root, "outside");
      await mkdir(cwd);
      await mkdir(outside);
      await writeFile(join(outside, "card.svg"), "outside original");
      await symlink(outside, join(cwd, "link"), "dir");

      await expect(
        createWriteWidgetFiles({ cwd })([
          { path: RELATIVE, contents: SVG },
          { path: "link/card.svg", contents: SVG },
        ]),
      ).rejects.toThrow(/unsafe file or directory/);
      await expect(readFile(join(outside, "card.svg"), "utf8")).resolves.toBe(
        "outside original",
      );
      await expect(stat(join(cwd, RELATIVE))).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
