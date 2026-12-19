import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { text } from "@takumi-rs/helpers";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("./card-assets.js");
  vi.doUnmock("node:fs/promises");
  vi.doUnmock("node:module");
  vi.resetModules();
});

function failBackendLoads(...unavailable: string[]): void {
  vi.doMock("node:module", async (importOriginal) => {
    const actual = await importOriginal<typeof import("node:module")>();
    return {
      ...actual,
      createRequire(from: string | URL) {
        const require = actual.createRequire(from);
        return (specifier: string) => {
          if (unavailable.includes(specifier)) {
            throw new Error(`${specifier} unavailable`);
          }
          return require(specifier);
        };
      },
    };
  });
}

describe("shared renderer", () => {
  it("reads ncc paths beside the bundle and resolves browser assets to vendored fonts", async () => {
    const bundled = fileURLToPath(
      new URL("./Geist-Light.woff2", import.meta.url),
    );
    const regular = new URL("../fonts/Geist-Regular.woff2", import.meta.url);
    const medium = new URL("../fonts/Geist-Medium.woff2", import.meta.url);
    vi.doMock("./card-assets.js", () => ({
      GEIST_FACES: [
        { file: bundled, stem: "Geist-Light", weight: 300 },
        {
          file: new URL(
            "https://example.test/_next/static/media/Geist-Regular.hash.woff2",
          ),
          stem: "Geist-Regular",
          weight: 400,
        },
        {
          file: "/elsewhere/Geist-Medium.woff2",
          stem: "Geist-Medium",
          weight: 500,
        },
      ],
    }));
    const read = vi.fn((file: URL | string) =>
      readFile(
        file === bundled
          ? new URL("../fonts/Geist-Light.woff2", import.meta.url)
          : file,
      ),
    );
    vi.doMock("node:fs/promises", () => ({ readFile: read }));
    const { getWasmRenderer } = await import("./fonts.js");
    await getWasmRenderer();
    expect(read.mock.calls).toEqual([[bundled], [regular], [medium]]);
  });

  it("shares the vendored WASM renderer when the native loader fails", async () => {
    failBackendLoads("@takumi-rs/core");
    const { getRenderer, getRendererBackend } = await import("./fonts.js");
    const [first, second, backend] = await Promise.all([
      getRenderer(),
      getRenderer(),
      getRendererBackend(),
    ]);
    expect(backend).toBe("wasm");
    expect(second).toBe(first);

    const svg = await first.renderSvg(text("Geist fallback"), {
      width: 480,
      height: 160,
    });
    expect(svg).toMatch(/<svg\b[^>]+width="480"/);
    expect(svg).toContain("<path");
  });

  it("reports initialization failure when both backend loaders fail", async () => {
    failBackendLoads("@takumi-rs/core", "@takumi-rs/wasm/node");
    const { getRenderer } = await import("./fonts.js");
    await expect(getRenderer()).rejects.toMatchObject({
      name: "AggregateError",
      message: "Unable to initialize either Takumi renderer backend",
      errors: [expect.any(Error), expect.any(Error)],
    });
  });
});
