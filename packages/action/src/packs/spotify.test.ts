import { Buffer } from "node:buffer";
import {
  type ActionInputs,
  ActionInputsSchema,
  type Capabilities,
  parseConfig,
} from "@profile-bits/core";
import { describe, expect, it, vi } from "vitest";
import type { WidgetRenderRequest } from "../engine.ts";
import {
  createSpotifyRenderWidget,
  type SpotifyDumpClient,
  UnhandledSpotifyWidgetError,
} from "./spotify.ts";

const PUBLIC_CAPABILITIES: Capabilities = {
  canPrivate: false,
  canContributions: false,
  canGist: false,
};

const SPOTIFY_YAML = `version: 1
format: svg
plugins:
  spotify:
    widgets:
      now-playing: {}
      top: {}
`;

function request(id: "now-playing" | "top"): WidgetRenderRequest {
  const config = parseConfig({ yaml: SPOTIFY_YAML });
  const options = config.plugins.spotify?.widgets?.[id];
  if (options === undefined) {
    throw new Error(`expected ${id} options`);
  }
  const inputs: ActionInputs = ActionInputsSchema.parse({
    github_token: "ghs_test_token",
    output_action: "none",
    spotify_token: "refresh-token",
  });
  return {
    id,
    options,
    config,
    inputs,
    capabilities: PUBLIC_CAPABILITIES,
    theme: "dark",
  };
}

describe("createSpotifyRenderWidget", () => {
  it.each(["now-playing", "top"] as const)(
    "renders %s with a custom filename and PNG bytes",
    async (id) => {
      const track = { name: "Alpha", artists: [{ name: "Fixture Artist" }] };
      const fetchDump = async () => ({
        currently_playing: { is_playing: true, item: track },
        recently_played: { items: [] },
        top_tracks: { items: [track] },
      });
      const render = createSpotifyRenderWidget({ client: { fetchDump } });
      const base = request(id);
      const filename = `${id}-card`;

      const result = await render({
        ...base,
        config: { ...base.config, format: "png" },
        options: { ...base.options, filename },
      });

      expect(result.outcome).toBe("render");
      expect(result.files).toHaveLength(1);
      const file = result.files?.[0];
      expect(file?.path).toBe(`${filename}.png`);
      if (!(file?.contents instanceof Uint8Array)) {
        throw new Error("expected raster bytes");
      }
      const bytes = Buffer.from(file.contents);
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(bytes.readUInt32BE(16)).toBe(480);
      expect(bytes.readUInt32BE(20)).toBe(160);
    },
  );

  it("loads one independent source per widget across repeated theme renders", async () => {
    const fetchDump = vi.fn<SpotifyDumpClient["fetchDump"]>(async () => ({
      currently_playing: null,
      recently_played: { items: [] },
      top_tracks: { items: [] },
    }));
    const render = createSpotifyRenderWidget({ client: { fetchDump } });

    const nowPlaying = await render(request("now-playing"));
    await render({ ...request("now-playing"), theme: "light" });
    const top = await render(request("top"));

    expect(fetchDump.mock.calls).toEqual([
      [{ widget: "now-playing" }],
      [{ widget: "top" }],
    ]);
    expect(nowPlaying).toMatchObject({
      id: "now-playing",
      outcome: "render",
      files: [{ path: "now-playing.svg" }],
    });
    expect(top).toMatchObject({
      id: "top",
      outcome: "render",
      files: [{ path: "top.svg" }],
    });
    expect(String(nowPlaying.files?.[0]?.contents)).toMatch(/width="480"/);
    expect(String(top.files?.[0]?.contents)).not.toContain("refresh-token");
  });

  it("maps a Spotify source failure without suppressing the other widget", async () => {
    const error = Object.assign(new Error("spotify missing track"), {
      outcome: "fail_widget" as const,
    });
    const fetchDump = vi.fn<SpotifyDumpClient["fetchDump"]>(async (context) => {
      if (context?.widget === "now-playing") {
        throw error;
      }
      return { top_tracks: { items: [] } };
    });
    const render = createSpotifyRenderWidget({ client: { fetchDump } });

    await expect(render(request("now-playing"))).resolves.toEqual({
      id: "now-playing",
      outcome: "fail_widget",
    });
    await expect(
      render({ ...request("now-playing"), theme: "light" }),
    ).resolves.toMatchObject({ outcome: "fail_widget" });
    await expect(render(request("top"))).resolves.toMatchObject({
      id: "top",
      outcome: "render",
    });
    expect(fetchDump.mock.calls).toEqual([
      [{ widget: "now-playing" }],
      [{ widget: "top" }],
    ]);
  });

  it("isolates the provider signal and passes the card signal to media preparation", async () => {
    const { signal } = new AbortController();
    const fetchDump = vi.fn<SpotifyDumpClient["fetchDump"]>(async () => ({
      top_tracks: { items: [] },
    }));
    const prepareMedia = vi.fn(async () => []);
    const render = createSpotifyRenderWidget({
      client: { fetchDump },
      prepareMedia,
    });
    await expect(render({ ...request("top"), signal })).resolves.toMatchObject({
      outcome: "render",
    });
    expect(fetchDump).toHaveBeenCalledExactlyOnceWith({
      widget: "top",
      signal: expect.any(AbortSignal),
    });
    expect(fetchDump.mock.calls[0]?.[0]?.signal).not.toBe(signal);
    expect(prepareMedia).toHaveBeenCalledExactlyOnceWith(
      expect.any(Object),
      signal,
    );
  });

  it("cancels one waiter without aborting a second reader of that snapshot", async () => {
    const ready = Promise.withResolvers<AbortSignal | undefined>();
    const response = Promise.withResolvers<unknown>();
    const fetchDump = vi.fn<SpotifyDumpClient["fetchDump"]>(async (demand) => {
      ready.resolve(demand?.signal);
      return response.promise;
    });
    const render = createSpotifyRenderWidget({ client: { fetchDump } });
    const first = new AbortController();
    const abandoned = render({ ...request("top"), signal: first.signal });
    const keep = render({
      ...request("top"),
      signal: new AbortController().signal,
    });
    const shared = await ready.promise;
    first.abort(new Error("removed card"));
    await expect(abandoned).rejects.toThrow("removed card");
    expect(shared?.aborted).toBe(false);
    response.resolve({ top_tracks: { items: [] } });
    await expect(keep).resolves.toMatchObject({ outcome: "render" });
    expect(fetchDump).toHaveBeenCalledOnce();
  });

  it("throws for a widget this pack does not own", async () => {
    const render = createSpotifyRenderWidget({
      client: { fetchDump: vi.fn() },
    });
    await expect(
      render({ ...request("top"), id: "solved" }),
    ).rejects.toBeInstanceOf(UnhandledSpotifyWidgetError);
  });
});
