import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  PREVIEW_CACHE_CONTROL,
  PREVIEW_ROBOTS_TAG,
  type PreviewRequest,
  type PreviewResponse,
} from "../../../src/preview/types";

const mocks = vi.hoisted(() => ({
  assertPreviewOrigin: vi.fn(),
  renderPreview: vi.fn(),
}));

vi.mock("../../../src/preview/server/origin", async () => {
  const actual = await vi.importActual<
    typeof import("../../../src/preview/server/origin")
  >("../../../src/preview/server/origin");
  return {
    ...actual,
    assertPreviewOrigin: mocks.assertPreviewOrigin,
  };
});

vi.mock("../../../src/preview/server/render-preview", () => ({
  renderPreview: mocks.renderPreview,
}));

import { GET, POST, runtime } from "./route";

const PREVIEW_BODY: PreviewRequest = {
  scope: "plugin",
  plugin: "github",
  options: { format: "svg", theme: "dark", output_pair: false },
  format: "svg",
  theme: "dark",
  output_pair: false,
  user: "octocat",
};

const MOCHA_CUSTOM_THEME = {
  custom: {
    bg: "#1e1e2e",
    card: "#181825",
    text: "#cdd6f4",
    muted: "#a6adc8",
    accent: "#cba6f7",
    border: "#6c7086",
  },
} as const;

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

function postRequest(body: unknown): Request {
  return new Request("https://docs.local/api/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/preview", () => {
  beforeEach(() => {
    mocks.assertPreviewOrigin.mockReset();
    mocks.renderPreview.mockReset();
    mocks.assertPreviewOrigin.mockReturnValue(undefined);
    mocks.renderPreview.mockResolvedValue(PREVIEW_RESULT);
  });

  it("uses the nodejs runtime", () => {
    expect(runtime).toBe("nodejs");
  });

  it("returns 200 with preview JSON after origin allowlist", async () => {
    const request = postRequest(PREVIEW_BODY);
    const response = await POST(request);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json).toEqual(PREVIEW_RESULT);
    expect(mocks.assertPreviewOrigin).toHaveBeenCalledOnce();
    expect(mocks.assertPreviewOrigin).toHaveBeenCalledWith(request);
    expect(mocks.renderPreview).toHaveBeenCalledOnce();
    expect(mocks.renderPreview).toHaveBeenCalledWith(PREVIEW_BODY, {
      signal: expect.any(AbortSignal),
    });
    expect(mocks.assertPreviewOrigin.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.renderPreview.mock.invocationCallOrder[0],
    );
  });

  it.each(["", "   "])(
    "renders a fixture for an unconfigured user (%j)",
    async (user) => {
      const response = await POST(postRequest({ ...PREVIEW_BODY, user }));

      expect(response.status).toBe(200);
      expect(mocks.renderPreview).toHaveBeenCalledExactlyOnceWith(
        PREVIEW_BODY,
        {
          fixturesOnly: true,
          signal: expect.any(AbortSignal),
        },
      );
    },
  );

  it("never forwards a token-shaped value pasted into the user field", async () => {
    const response = await POST(
      postRequest({ ...PREVIEW_BODY, user: "ghp_sampleCredential" }),
    );

    expect(response.status).toBe(200);
    expect(mocks.renderPreview).toHaveBeenCalledExactlyOnceWith(PREVIEW_BODY, {
      fixturesOnly: true,
      signal: expect.any(AbortSignal),
    });
  });

  it.each([
    {
      scope: "widget",
      plugin: "rss",
      widget: "feed",
      options: { feed: { url: "https://news.example/feed.xml" } },
    },
    {
      scope: "plugin",
      plugin: "http",
      enabled: ["json"],
      options: { json: { url: "https://data.example/stats" } },
    },
  ])(
    "permits an explicitly configured public source without a user (%j)",
    async (override) => {
      const body = { ...PREVIEW_BODY, ...override };
      const response = await POST(postRequest({ ...body, user: "" }));

      expect(response.status).toBe(200);
      expect(mocks.renderPreview).toHaveBeenCalledExactlyOnceWith(body, {
        fixturesOnly: false,
        signal: expect.any(AbortSignal),
      });
    },
  );

  it("keeps unselected and credential-bearing sources fixture-only", async () => {
    for (const body of [
      {
        enabled: ["chips"],
        options: { json: { url: "https://data.example/stats" } },
      },
      {
        enabled: ["json"],
        options: { json: { url: "https://data.example/stats?api_key=sample" } },
      },
    ]) {
      const response = await POST(
        postRequest({ ...PREVIEW_BODY, ...body, plugin: "http", user: "" }),
      );
      expect(response.status).toBe(200);
      expect(mocks.renderPreview).toHaveBeenLastCalledWith(
        expect.objectContaining({ user: "octocat" }),
        { fixturesOnly: true, signal: expect.any(AbortSignal) },
      );
    }
  });

  it("allows a bounded dashboard selection only on a public JSON widget POST", async () => {
    const metric = { path: "rows[0].amount", label: "Revenue", theme: "light" };
    const url = "https://data.example/report";
    const body = {
      ...PREVIEW_BODY,
      user: "",
      scope: "widget",
      plugin: "http",
      widget: "json",
      options: { json: { url } },
      dashboardMetrics: [metric],
    };
    const response = await POST(postRequest(body));
    expect(response.status).toBe(200);
    expect(mocks.renderPreview).toHaveBeenCalledExactlyOnceWith(
      { ...body, user: "octocat" },
      { fixturesOnly: false, signal: expect.any(AbortSignal) },
    );
    mocks.renderPreview.mockClear();
    for (const invalid of [
      { user: "octocat" },
      { scope: "plugin" },
      { plugin: "rss", widget: "feed" },
      { widget: "chips" },
      { format: "gif" },
      { options: {} },
      { options: { json: { url: "https://visitor@example.org/report" } } },
      {
        options: {
          json: { url: "https://example.org/report?api_key=example" },
        },
      },
      { options: { json: { url, headers: { Accept: "text/html" } } } },
      { options: { json: { url, jmespath: "ignored" } } },
      { options: { json: { url }, feed: { url } } },
      { dashboardMetrics: [] },
      { dashboardMetrics: Array(33).fill(metric) },
      ...[
        { path: "sum(rows[*])" },
        { path: "x".repeat(257) },
        { label: " " },
        { label: "x".repeat(81) },
        { theme: "unknown" },
        { url },
        { headers: {} },
      ].map((patch) => ({ dashboardMetrics: [{ ...metric, ...patch }] })),
    ]) {
      expect((await POST(postRequest({ ...body, ...invalid }))).status).toBe(
        400,
      );
    }
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it.each([
    { input: ["repo", "stats", "stats"], selected: ["stats", "repo"] },
    { input: [], selected: [] },
  ])(
    "forwards only the normalized explicit widget set ($selected)",
    async ({ input, selected }) => {
      const response = await POST(
        postRequest({ ...PREVIEW_BODY, enabled: input }),
      );
      expect(response.status).toBe(200);
      expect(mocks.renderPreview).toHaveBeenCalledExactlyOnceWith(
        { ...PREVIEW_BODY, enabled: selected },
        { signal: expect.any(AbortSignal) },
      );
    },
  );

  it.each([
    { enabled: ["stats", "json"] },
    { enabled: "stats" },
    { enabled: ["stats"], widget: "demo" },
    { enabled: ["stats"], scope: "widget", widget: "stats" },
  ])(
    "rejects malformed or contradictory explicit widget sets (%j)",
    async (override) => {
      const response = await POST(
        postRequest({ ...PREVIEW_BODY, ...override }),
      );
      expect(response.status).toBe(400);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(mocks.renderPreview).not.toHaveBeenCalled();
    },
  );

  it("sends Cache-Control no-store and X-Robots-Tag noindex", async () => {
    const response = await POST(postRequest(PREVIEW_BODY));

    expect(response.headers.get("Cache-Control")).toBe(PREVIEW_CACHE_CONTROL);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe(PREVIEW_ROBOTS_TAG);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });

  it("rejects unsupported content types before rendering", async () => {
    const response = await POST(
      new Request("https://docs.local/api/preview", {
        method: "POST",
        body: JSON.stringify(PREVIEW_BODY),
      }),
    );
    expect(response.status).toBe(415);
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it.each([null, "1", "65537"])(
    "limits bytes even with missing or misleading Content-Length (%s)",
    async (length) => {
      const headers = new Headers({
        "content-type": "application/json; charset=UTF-8",
      });
      if (length !== null) {
        headers.set("content-length", length);
      }
      const response = await POST(
        new Request("https://docs.local/api/preview", {
          method: "POST",
          headers,
          body: JSON.stringify({ ...PREVIEW_BODY, pad: "é".repeat(34_000) }),
        }),
      );
      expect(response.status).toBe(413);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(mocks.renderPreview).not.toHaveBeenCalled();
    },
  );

  it("rejects a body that inherits required fields via __proto__", async () => {
    const response = await POST(
      new Request("https://docs.local/api/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: `{"__proto__":${JSON.stringify(PREVIEW_BODY)}}`,
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("rejects excess concurrent requests and admits new work after completion", async () => {
    const gate = Promise.withResolvers<PreviewResponse>();
    mocks.renderPreview.mockReturnValue(gate.promise);
    const pending = Array.from({ length: 4 }, () =>
      POST(postRequest(PREVIEW_BODY)),
    );
    try {
      const busy = await POST(postRequest(PREVIEW_BODY));
      expect(busy.status).toBe(503);
      expect(busy.headers.get("Retry-After")).toBe("1");
      expect(busy.headers.get("Cache-Control")).toBe("no-store");
    } finally {
      gate.resolve(PREVIEW_RESULT);
      await Promise.all(pending);
    }
    expect((await POST(postRequest(PREVIEW_BODY))).status).toBe(200);
  });

  it("cancels a streaming body when the request is interrupted", async () => {
    const controller = new AbortController();
    const canceled = vi.fn();
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      duplex: "half",
      body: new ReadableStream({ cancel: canceled }),
    };
    const pending = POST(new Request("https://docs.local/api/preview", init));
    controller.abort();
    expect((await pending).status).toBe(408);
    expect(canceled).toHaveBeenCalledOnce();
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("returns only an error when the encoded preview exceeds the response budget", async () => {
    mocks.renderPreview.mockResolvedValue({
      ...PREVIEW_RESULT,
      files: [
        {
          ...PREVIEW_RESULT.files[0],
          bytesBase64: "A".repeat(8 * 1024 * 1024 + 4),
        },
      ],
    });
    const response = await POST(postRequest(PREVIEW_BODY));
    expect(response.status).toBe(422);
    expect(await response.json()).not.toHaveProperty("files");
  });

  it("accepts a custom theme object with no token fields", async () => {
    const body = {
      ...PREVIEW_BODY,
      theme: MOCHA_CUSTOM_THEME,
      github_token: "ghp_secret",
      token: "secret-token",
    };
    const response = await POST(postRequest(body));
    const forwarded = mocks.renderPreview.mock.calls[0]?.[0];

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(PREVIEW_CACHE_CONTROL);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.renderPreview).toHaveBeenCalledOnce();
    expect(forwarded.theme).toEqual(MOCHA_CUSTOM_THEME);
    expect(forwarded).not.toHaveProperty("github_token");
    expect(forwarded).not.toHaveProperty("token");
    expect(JSON.stringify(forwarded)).not.toContain("ghp_secret");
  });

  it("returns 400 for a custom theme with an unknown swatch", async () => {
    const response = await POST(
      postRequest({
        ...PREVIEW_BODY,
        theme: {
          custom: {
            bg: "catppuccin-mocha.bg",
            card: "catppuccin-mocha.card",
            text: "catppuccin-mocha.text",
            muted: "catppuccin-mocha.muted",
            accent: "catppuccin-mocha.mau",
            border: "catppuccin-mocha.border",
          },
        },
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(response.status).not.toBe(500);
    expect(json).toEqual({ error: "Invalid preview body" });
    expect(json).not.toHaveProperty("stack");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("returns 400 when custom output_pair is true without pair", async () => {
    const response = await POST(
      postRequest({
        ...PREVIEW_BODY,
        theme: MOCHA_CUSTOM_THEME,
        output_pair: true,
      }),
    );
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(response.status).not.toBe(500);
    expect(json).toEqual({ error: "Invalid preview body" });
    expect(json).not.toHaveProperty("stack");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("rejects the string custom as a catalog id", async () => {
    const response = await POST(
      postRequest({
        ...PREVIEW_BODY,
        theme: "custom",
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("disables private crawl flags without dropping public widget options", async () => {
    const response = await POST(
      postRequest({
        ...PREVIEW_BODY,
        options: {
          stats: { include_private: true, include_forks: true },
          languages: { include_private: true, include_archived: true },
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(mocks.renderPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          stats: expect.objectContaining({
            include_private: false,
            include_forks: true,
          }),
          languages: expect.objectContaining({
            include_private: false,
            include_archived: true,
          }),
        }),
      }),
      { signal: expect.any(AbortSignal) },
    );
  });

  it("does not forward token fields or zip to renderPreview", async () => {
    const response = await POST(
      postRequest({
        ...PREVIEW_BODY,
        github_token: "ghp_secret",
        committer_token: "ghs_secret",
        token: "secret-token",
        wakatime_token: "waka_secret",
        http_token_env: "HTTP_TOKEN",
        http_token: "http_secret",
        zip: "widgets.zip",
      }),
    );
    const forwarded = mocks.renderPreview.mock.calls[0]?.[0];
    const serialized = JSON.stringify(forwarded);

    expect(response.status).toBe(200);
    expect(forwarded).toEqual(PREVIEW_BODY);
    expect(forwarded).not.toHaveProperty("github_token");
    expect(forwarded).not.toHaveProperty("committer_token");
    expect(forwarded).not.toHaveProperty("token");
    expect(forwarded).not.toHaveProperty("wakatime_token");
    expect(forwarded).not.toHaveProperty("http_token_env");
    expect(forwarded).not.toHaveProperty("http_token");
    expect(forwarded).not.toHaveProperty("zip");
    expect(serialized).not.toContain("ghp_secret");
    expect(serialized).not.toContain("widgets.zip");
  });

  it("returns 400 for an empty body instead of 200 empty files", async () => {
    const response = await POST(postRequest({}));
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json).toEqual({ error: "Invalid preview body" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(mocks.assertPreviewOrigin).toHaveBeenCalledOnce();
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("returns 400 for unknown plugins and widgets", async () => {
    const unknownPlugin = await POST(
      postRequest({
        ...PREVIEW_BODY,
        plugin: "strava",
      }),
    );
    const unknownWidget = await POST(
      postRequest({
        scope: "widget",
        plugin: "github",
        widget: "unknown-widget",
        options: {},
        format: "svg",
        theme: "dark",
        output_pair: false,
        user: "octocat",
      }),
    );

    expect(unknownPlugin.status).toBe(400);
    expect(unknownWidget.status).toBe(400);
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("returns 400 when widget does not belong to plugin", async () => {
    const githubChips = await POST(
      postRequest({
        scope: "widget",
        plugin: "github",
        widget: "chips",
        options: {},
        format: "svg",
        theme: "dark",
        output_pair: false,
        user: "octocat",
      }),
    );
    const githubJson = await POST(
      postRequest({
        scope: "widget",
        plugin: "github",
        widget: "json",
        options: {},
        format: "svg",
        theme: "dark",
        output_pair: false,
        user: "octocat",
      }),
    );
    const githubCoding = await POST(
      postRequest({
        scope: "widget",
        plugin: "github",
        widget: "coding",
        options: {},
        format: "svg",
        theme: "dark",
        output_pair: false,
        user: "octocat",
      }),
    );

    expect(githubChips.status).toBe(400);
    expect(githubJson.status).toBe(400);
    expect(githubCoding.status).toBe(400);
    expect(await githubChips.json()).toEqual({ error: "Invalid preview body" });
    expect(githubChips.headers.get("Cache-Control")).toBe("no-store");
    expect(githubChips.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it.each([
    ["wakatime", "coding", { coding: { range: "last_30_days", limit: 3 } }],
    [
      "rss",
      "feed",
      { feed: { url: "https://news.example/feed.xml", limit: 4 } },
    ],
    [
      "http",
      "json",
      { json: { url: "https://data.example/metrics", timeout_ms: 1500 } },
    ],
    [
      "http",
      "chips",
      {
        chips: {
          preset: "shieldcn",
          types: ["stars"],
          repo: "octocat/Hello-World",
        },
      },
    ],
  ] as const)(
    "forwards POST plugin %s widget %s to renderPreview",
    async (plugin, widget, options) => {
      const body = {
        scope: "widget" as const,
        plugin,
        widget,
        options,
        format: "svg" as const,
        theme: "dark" as const,
        output_pair: false,
        user: "octocat",
      };
      const response = await POST(postRequest(body));
      const forwarded = mocks.renderPreview.mock.calls[0]?.[0];

      expect(response.status).toBe(200);
      expect(forwarded).toEqual(body);
      expect(forwarded).not.toHaveProperty("github_token");
      expect(forwarded).not.toHaveProperty("wakatime_token");
      expect(forwarded).not.toHaveProperty("http_token");
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
    },
  );

  it("accepts plugin-scope http/wakatime/rss", async () => {
    for (const plugin of ["wakatime", "rss", "http"] as const) {
      mocks.renderPreview.mockClear();
      const body = {
        ...PREVIEW_BODY,
        plugin,
      };
      const response = await POST(postRequest(body));
      expect(response.status).toBe(200);
      expect(mocks.renderPreview).toHaveBeenCalledWith(
        expect.objectContaining({ scope: "plugin", plugin }),
        { signal: expect.any(AbortSignal) },
      );
    }
  });

  it("returns 400 when required fields are missing", async () => {
    const response = await POST(
      postRequest({
        scope: "plugin",
        plugin: "github",
        user: "octocat",
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("returns 403 no-store when origin allowlist rejects", async () => {
    const { PreviewOriginError } = await import(
      "../../../src/preview/server/origin"
    );
    mocks.assertPreviewOrigin.mockImplementation(() => {
      throw new PreviewOriginError();
    });

    const response = await POST(postRequest(PREVIEW_BODY));

    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.renderPreview).not.toHaveBeenCalled();
  });

  it("returns 422 JSON when renderPreview throws TakumiRenderError", async () => {
    const { TakumiRenderError } = await import("@profile-bits/renderer");
    mocks.renderPreview.mockRejectedValue(
      new TakumiRenderError("empty Takumi tree"),
    );

    const response = await POST(postRequest(PREVIEW_BODY));
    const json = await response.json();

    expect(response.status).toBe(422);
    expect(json).toEqual({ error: "Preview render failed" });
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });
});

describe("GET /api/preview", () => {
  beforeEach(() => {
    mocks.assertPreviewOrigin.mockReset();
    mocks.renderPreview.mockReset();
  });

  it("rejects GET with 405 Allow POST", () => {
    const response = GET(new Request("https://docs.local/api/preview"));

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(mocks.renderPreview).not.toHaveBeenCalled();
    expect(mocks.assertPreviewOrigin).not.toHaveBeenCalled();
  });

  it("sends no-store and noindex on GET 405", () => {
    const response = GET(new Request("https://docs.local/api/preview"));

    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
  });
});
