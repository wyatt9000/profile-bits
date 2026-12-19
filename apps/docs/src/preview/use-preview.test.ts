import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parse, serialize } from "./permalink";
import {
  PREVIEW_TOKEN_QUERY_KEYS,
  type PreviewCustomTheme,
  type PreviewRequest,
  type PreviewResponse,
} from "./types";
import {
  createPreviewController,
  createPreviewSession,
  isAutoPreviewScope,
  PREVIEW_DEBOUNCE_MS,
  PREVIEW_ENDPOINT,
  PREVIEW_FETCH_HEADERS,
  type PreviewFetch,
  type PreviewSessionState,
  postPreview,
  prefersReducedMotion,
  previewPermalink,
  toPreviewBody,
} from "./use-preview";

const PREVIEW_RESULT: PreviewResponse = {
  files: [
    {
      id: "github-demo",
      mime: "image/svg+xml",
      bytesBase64: "PHN2Zy8+",
      filename: "demo.svg",
    },
  ],
  provenance: "fixture",
  generatedAt: "2026-08-16T00:00:00.000Z",
};

const DEMO: PreviewRequest = {
  scope: "widget",
  plugin: "github",
  widget: "demo",
  options: { demo: { text: "hello", animate: true } },
  format: "svg",
  theme: "dark",
  output_pair: false,
  user: "octocat",
};

const STATS: PreviewRequest = {
  scope: "widget",
  plugin: "github",
  widget: "stats",
  options: { stats: { animate: true } },
  format: "svg",
  theme: "dark",
  output_pair: false,
  user: "octocat",
};

const LANGUAGES: PreviewRequest = {
  scope: "widget",
  plugin: "github",
  widget: "languages",
  options: { languages: { animate: true } },
  format: "svg",
  theme: "dark",
  output_pair: false,
  user: "octocat",
};

const BIT: PreviewRequest = {
  scope: "bit",
  bit: "Theme",
  options: {},
  format: "svg",
  theme: "dark",
  output_pair: false,
  user: "octocat",
};

const COMPLETE_CUSTOM: PreviewCustomTheme = {
  custom: {
    bg: "catppuccin-mocha.bg",
    card: "catppuccin-mocha.card",
    text: "catppuccin-mocha.text",
    muted: "catppuccin-mocha.muted",
    accent: "catppuccin-mocha.accent",
    border: "catppuccin-mocha.border",
  },
};

const INCOMPLETE_CUSTOM: PreviewCustomTheme = {
  custom: {
    bg: "",
    card: "dark.card",
    text: "dark.text",
    muted: "dark.muted",
    accent: "dark.accent",
    border: "dark.border",
  },
};

const PARTIAL_CUSTOM: PreviewCustomTheme = {
  custom: {
    bg: "dark.bg",
    card: "dark.card",
    text: "dark.text",
    muted: "",
    accent: "dark.accent",
    border: "dark.border",
  },
};

const INCOMPLETE_DEMO: PreviewRequest = { ...DEMO, theme: INCOMPLETE_CUSTOM };
const PARTIAL_DEMO: PreviewRequest = { ...DEMO, theme: PARTIAL_CUSTOM };
const COMPLETE_CUSTOM_DEMO: PreviewRequest = {
  ...DEMO,
  theme: COMPLETE_CUSTOM,
};
const COMPLETE_CUSTOM_STATS: PreviewRequest = {
  ...STATS,
  theme: COMPLETE_CUSTOM,
};
const INCOMPLETE_STATS: PreviewRequest = { ...STATS, theme: INCOMPLETE_CUSTOM };

function tokenBag(
  state: PreviewRequest,
): PreviewRequest & Record<(typeof PREVIEW_TOKEN_QUERY_KEYS)[number], string> {
  return {
    ...state,
    github_token: "ghp_secret",
    committer_token: "ghs_secret",
    token: "secret-token",
    pat: "pat_secret",
    access_token: "access_secret",
    authorization: "Bearer secret",
    gist_token: "gist_secret",
    wakatime_token: "waka_secret",
    http_token_env: "HTTP_TOKEN",
    http_token: "http_secret",
  };
}

function mockFetch(result: PreviewResponse = PREVIEW_RESULT): PreviewFetch {
  return vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => result,
  });
}

function postedCall(fetchFn: PreviewFetch): {
  url: string;
  init: RequestInit;
  body: Record<string, unknown>;
} {
  const mocked = vi.mocked(fetchFn);
  const [url, init] = mocked.mock.calls[0] ?? [];
  expect(url).toBe(PREVIEW_ENDPOINT);
  expect(init?.body).toEqual(expect.any(String));
  return {
    url: String(url),
    init: init as RequestInit,
    body: JSON.parse(String(init?.body)) as Record<string, unknown>,
  };
}

describe("isAutoPreviewScope", () => {
  it("auto-previews demo widget and bit scope", () => {
    expect(isAutoPreviewScope(DEMO)).toBe(true);
    expect(isAutoPreviewScope(BIT)).toBe(true);
    expect(
      isAutoPreviewScope({
        ...DEMO,
        scope: "plugin",
        plugin: "github",
        widget: "demo",
      }),
    ).toBe(true);
  });

  it("does not auto-preview stats, languages, or plugin-all", () => {
    expect(isAutoPreviewScope(STATS)).toBe(false);
    expect(isAutoPreviewScope(LANGUAGES)).toBe(false);
    expect(
      isAutoPreviewScope({
        scope: "plugin",
        plugin: "github",
        options: {},
        format: "svg",
        theme: "dark",
        output_pair: false,
        user: "octocat",
      }),
    ).toBe(false);
  });
});

describe("toPreviewBody / permalink tokens", () => {
  it("drops token fields from the POST body", () => {
    const body = toPreviewBody(tokenBag(DEMO));
    const blob = JSON.stringify(body);
    for (const key of PREVIEW_TOKEN_QUERY_KEYS) {
      expect(body).not.toHaveProperty(key);
      expect(blob).not.toContain(key);
      expect(blob).not.toContain("secret");
    }
    expect(body).toEqual(toPreviewBody(DEMO));
  });

  it("previewPermalink matches serialize and never includes tokens", () => {
    const params = previewPermalink(tokenBag(STATS));
    expect(params.toString()).toBe(serialize(STATS).toString());
    const query = params.toString();
    for (const key of PREVIEW_TOKEN_QUERY_KEYS) {
      expect(query).not.toContain(key);
    }
    expect(query).not.toContain("secret");
  });

  it.each(["gif", "apng", "webp"] as const)(
    "preserves requested %s encoding through POST and permalinks",
    (format) => {
      const request: PreviewRequest = {
        ...DEMO,
        format,
        options: { animated: true },
      };
      expect(toPreviewBody(request)).toMatchObject({
        format,
        options: { animated: true },
      });
      expect(parse(previewPermalink(request)).options.animated).toBe(true);
    },
  );

  it("returns undefined until custom theme has all six roles", () => {
    expect(toPreviewBody(INCOMPLETE_DEMO)).toBeUndefined();
    expect(toPreviewBody(PARTIAL_DEMO)).toBeUndefined();
    expect(toPreviewBody({ ...BIT, theme: INCOMPLETE_CUSTOM })).toBeUndefined();
    expect(toPreviewBody(COMPLETE_CUSTOM_DEMO)).toMatchObject({
      theme: COMPLETE_CUSTOM,
    });
    expect(toPreviewBody(DEMO)).toMatchObject({ theme: "dark" });
  });
});

describe("createPreviewController debounce", () => {
  let fetchFn: PreviewFetch;

  beforeEach(() => {
    vi.useFakeTimers();
    fetchFn = mockFetch();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it(`debounces demo POST by ${PREVIEW_DEBOUNCE_MS}ms`, async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(DEMO);
    expect(fetchFn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS - 1);
    expect(fetchFn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFn).toHaveBeenCalledOnce();
    const { init, body } = postedCall(fetchFn);
    expect(init.method).toBe("POST");
    expect(init.method).not.toBe("GET");
    expect(body.scope).toBe("widget");
    expect(body.widget).toBe("demo");
    expect(body).not.toHaveProperty("token");
    controller.dispose();
  });

  it("resets the debounce window when demo state changes", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(DEMO);
    await vi.advanceTimersByTimeAsync(150);
    controller.observe({
      ...DEMO,
      options: { demo: { text: "later", animate: true } },
    });
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS - 1);
    expect(fetchFn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFn).toHaveBeenCalledOnce();
    const { body } = postedCall(fetchFn);
    expect(body).toMatchObject({
      options: { demo: { text: "later", animate: true } },
    });
    controller.dispose();
  });

  it("debounces bit-scope POST", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(BIT);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS - 1);
    expect(fetchFn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(postedCall(fetchFn).body.scope).toBe("bit");
    controller.dispose();
  });

  it("renders a GitHub example automatically when requested without enabling public URL fetching", async () => {
    const controller = createPreviewController({ fetch: fetchFn });
    controller.observe(STATS, true);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);
    expect(postedCall(fetchFn).body.widget).toBe("stats");
    controller.observe(
      {
        ...STATS,
        plugin: "http",
        widget: "json",
        options: { json: { url: "https://data.example/feeds.json" } },
      },
      true,
    );
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);
    expect(fetchFn).toHaveBeenCalledOnce();
    controller.dispose();
  });

  it("does not auto POST stats until generate()", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(STATS);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS * 5);
    expect(fetchFn).not.toHaveBeenCalled();

    await controller.generate(STATS);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(postedCall(fetchFn).body.widget).toBe("stats");
    controller.dispose();
  });

  it("clears loading and discards a manual response superseded by new settings", async () => {
    const gate = Promise.withResolvers<Response>();
    const onLoading = vi.fn();
    const onResult = vi.fn();
    const controller = createPreviewController(
      { fetch: () => gate.promise },
      { onLoading, onResult },
    );
    const pending = controller.generate(STATS);
    controller.observe({ ...STATS, theme: "light" });
    gate.resolve(Response.json(PREVIEW_RESULT));
    await pending;
    expect(onLoading.mock.calls).toEqual([[true], [false]]);
    expect(onResult).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("does not auto POST incomplete custom demo", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(INCOMPLETE_DEMO);
    controller.observe(PARTIAL_DEMO);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS * 5);
    expect(fetchFn).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("auto POSTs demo once custom theme is complete", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(INCOMPLETE_DEMO);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);
    expect(fetchFn).not.toHaveBeenCalled();

    controller.observe(COMPLETE_CUSTOM_DEMO);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(postedCall(fetchFn).body.theme).toEqual(COMPLETE_CUSTOM);
    controller.dispose();
  });

  it("does not auto POST stats or languages for a complete custom theme", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(COMPLETE_CUSTOM_STATS);
    controller.observe({ ...LANGUAGES, theme: COMPLETE_CUSTOM });
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS * 5);
    expect(fetchFn).not.toHaveBeenCalled();
    controller.dispose();
  });

  it("does not POST generate until custom theme is complete", async () => {
    const onError = vi.fn();
    const controller = createPreviewController(
      {
        fetch: fetchFn,
      },
      { onError },
    );

    await controller.generate(INCOMPLETE_DEMO);
    await controller.generate(INCOMPLETE_STATS);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();

    await controller.generate(COMPLETE_CUSTOM_DEMO);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(postedCall(fetchFn).body.theme).toEqual(COMPLETE_CUSTOM);
    controller.dispose();
  });

  it("does not auto POST languages until generate()", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(LANGUAGES);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS * 5);
    expect(fetchFn).not.toHaveBeenCalled();

    await controller.generate(LANGUAGES);
    expect(fetchFn).toHaveBeenCalledOnce();
    expect(postedCall(fetchFn).body.widget).toBe("languages");
    controller.dispose();
  });

  it("explicit generate POSTs stats immediately and strips tokens", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    await controller.generate(tokenBag(STATS));
    expect(fetchFn).toHaveBeenCalledOnce();
    const { init, body } = postedCall(fetchFn);
    expect(init.method).toBe("POST");
    expect(init.method).not.toBe("GET");
    expect(body.widget).toBe("stats");
    for (const key of PREVIEW_TOKEN_QUERY_KEYS) {
      expect(body).not.toHaveProperty(key);
    }
    expect(JSON.stringify(body)).not.toContain("secret");
    expect(JSON.stringify(init)).not.toContain("secret");
    controller.dispose();
  });

  it("sends the requested APNG and preserves animation options", async () => {
    const controller = createPreviewController({
      fetch: fetchFn,
    });
    const motion: PreviewRequest = {
      ...DEMO,
      format: "apng",
      options: { demo: { text: "hello", animate: true } },
    };

    await controller.generate(motion);
    const { body } = postedCall(fetchFn);
    expect(body.format).toBe("apng");
    expect(body).toMatchObject({
      options: { demo: { animate: true } },
    });
    controller.dispose();
  });

  it("never reads sessionStorage for visitor tokens", async () => {
    const getItem = vi.fn(() => "ghp_secret");
    const setItem = vi.fn();
    vi.stubGlobal("sessionStorage", { getItem, setItem, removeItem: vi.fn() });
    const controller = createPreviewController({
      fetch: fetchFn,
    });

    controller.observe(DEMO);
    await vi.advanceTimersByTimeAsync(PREVIEW_DEBOUNCE_MS);
    await controller.generate(STATS);

    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(fetchFn).mock.calls)).not.toContain(
      "ghp_secret",
    );
    controller.dispose();
  });
});

describe("preview session results", () => {
  function previewSessionWith(fetch: PreviewFetch) {
    let state: PreviewSessionState = { loading: false };
    const session = createPreviewSession({ fetch }, (update) => {
      state = update(state);
    });
    return { session, readState: () => state };
  }

  it("discards the previous response on a same-input failure and restores only the retry response", async () => {
    const previous = { ...PREVIEW_RESULT, missing: ["github-languages"] };
    const fresh: PreviewResponse = {
      files: [
        {
          id: "github-demo",
          mime: "image/svg+xml",
          bytesBase64: "PHN2Zz48IS0tIGZyZXNoIC0tPjwvc3ZnPg==",
          filename: "demo.svg",
        },
      ],
      provenance: "live",
      generatedAt: "2026-08-16T00:01:00.000Z",
    };
    let reply = Promise.resolve(Response.json(previous));
    const { session, readState } = previewSessionWith(() => reply);

    await session.generate(STATS);
    expect(readState().result?.response).toEqual(previous);

    reply = Promise.resolve(new Response(null, { status: 503 }));
    await session.generate(STATS);
    expect(readState().failure?.error.message).toBe(
      "Preview is busy. Try again shortly.",
    );
    expect(readState().loading).toBe(false);
    expect(readState().result).toBeUndefined();

    const gate = Promise.withResolvers<Response>();
    reply = gate.promise;
    const retry = session.generate(STATS);
    expect(readState().failure).toBeUndefined();
    expect(readState().loading).toBe(true);
    expect(readState().result).toBeUndefined();

    gate.resolve(Response.json(fresh));
    await retry;
    expect(readState().loading).toBe(false);
    expect(readState().failure).toBeUndefined();
    expect(readState().result?.response).toEqual(fresh);
    session.dispose();
  });

  it("retains the successful response after a canceled refresh or a different input fails", async () => {
    let reply = Promise.resolve(Response.json(PREVIEW_RESULT));
    const { session, readState } = previewSessionWith(() => reply);
    await session.generate(STATS);
    const result = readState().result;
    expect(result?.response).toEqual(PREVIEW_RESULT);

    const gate = Promise.withResolvers<Response>();
    reply = gate.promise;
    const canceled = session.generate(STATS);
    session.observe(LANGUAGES);
    gate.resolve(new Response(null, { status: 503 }));
    await canceled;
    expect(readState().failure).toBeUndefined();
    expect(readState().result).toBe(result);

    reply = Promise.resolve(new Response(null, { status: 503 }));
    await session.generate(LANGUAGES);
    expect(readState().failure?.request).toBe(
      JSON.stringify(toPreviewBody(LANGUAGES)),
    );
    expect(readState().result).toBe(result);
    session.dispose();
  });
});

describe("postPreview", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("POSTs /api/preview with Accept JSON, same-origin, and no client cache", async () => {
    const fetchFn = mockFetch();
    await postPreview(DEMO, { fetch: fetchFn });
    const { init, body } = postedCall(fetchFn);
    expect(init.method).toBe("POST");
    expect(init.method).not.toBe("GET");
    expect(init.credentials).toBe("same-origin");
    expect(init.headers).toEqual(PREVIEW_FETCH_HEADERS);
    expect(init.cache).toBeUndefined();
    expect(JSON.stringify(init.headers ?? {})).not.toMatch(/cache/i);
    expect(body).toEqual(toPreviewBody(DEMO));
  });

  it("does not fetch when custom theme is incomplete", async () => {
    const fetchFn = mockFetch();
    await expect(
      postPreview(INCOMPLETE_DEMO, { fetch: fetchFn }),
    ).resolves.toBeUndefined();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("never uses GET", async () => {
    const fetchFn = mockFetch();
    await postPreview(DEMO, { fetch: fetchFn });
    for (const [, init] of vi.mocked(fetchFn).mock.calls) {
      expect(init?.method).toBe("POST");
      expect(String(init?.method).toUpperCase()).not.toBe("GET");
    }
  });
});

describe("prefersReducedMotion", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is true only when the reduced-motion media query matches", () => {
    expect(prefersReducedMotion({ matches: true })).toBe(true);
    expect(prefersReducedMotion({ matches: false })).toBe(false);
    expect(prefersReducedMotion(undefined)).toBe(false);
  });
});

describe("usePreview source contract", () => {
  it("is a client hook that receives the current request and POSTs without GET or cache", async () => {
    const source = await readFile(
      new URL("./use-preview.ts", import.meta.url),
      "utf8",
    );
    expect(source.startsWith('"use client";')).toBe(true);
    expect(source).toMatch(
      /export function usePreview\(\s*request: PreviewRequest/,
    );
    expect(source).not.toContain("setRequest");
    expect(source).toContain("createPreviewController");
    expect(source).toContain("PREVIEW_DEBOUNCE_MS");
    expect(source).toContain("isAutoPreviewScope");
    expect(source).toContain("isPreviewTheme");
    expect(source).toContain("toPreviewBody");
    expect(source).toContain("serialize");
    expect(source).toContain('Accept: "application/json"');
    expect(source).toContain('credentials: "same-origin"');
    expect(source).toContain("window.matchMedia");
    expect(source).toContain('method: "POST"');
    expect(source).not.toMatch(/method:\s*["']GET["']/);
    expect(source).not.toContain("cache:");
    expect(source).not.toMatch(
      /sessionStorage\.(getItem|setItem|removeItem|clear)/,
    );
    expect(source).not.toContain("localStorage");
    expect(source).not.toContain("Authorization");
  });
});
