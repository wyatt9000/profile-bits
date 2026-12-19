import { type LayoutDocument, parseLayout } from "@profile-bits/core";
import { describe, expect, it, vi } from "vitest";
import { initialLayout } from "./board-model";
import {
  LAYOUT_MAX_BYTES,
  makeTemplate,
  openLayout,
  reviewableSources,
  saveLayout,
} from "./board-template";
import { mapField, SAMPLE_METRICS } from "./local-data";

function metricLayout(fields: number[]) {
  const layout = initialLayout("metric");
  const [first] = layout.dashboard.cards;
  layout.dashboard.columns = 4;
  layout.dashboard.cards = fields.map((field, index) => ({
    ...first,
    id: `private-${index}`,
    filename: `private-${index}`,
    label: `Private marker ${index}`,
    options: { jmespath: `private.marker[${field}].secret` },
    x: (index % 2) * 2,
    y: Math.floor(index / 2),
  }));
  return layout;
}

function privateLayout(): LayoutDocument {
  const layout = initialLayout("portfolio");
  layout.output_dir = "private-root";
  layout.dashboard.filename = "private-layout";
  layout.dashboard.sources[0].repo = "private-org/private-project";
  layout.dashboard.sources[1].repo = "open/project";
  const metrics = layout.dashboard.sources[2];
  metrics.id = "private-source";
  delete metrics.url;
  delete layout.bindings.metrics;
  layout.bindings[metrics.id] = "local";
  for (const [index, card] of layout.dashboard.cards.entries()) {
    card.filename = "private-output-" + index;
    card.id = "private-id-" + index;
    if (card.widget === "json") {
      card.source = metrics.id;
      card.theme = "dark";
      card.label = "private-label";
      card.options = { jmespath: "private.fields[" + index + "].secret" };
    }
  }
  return parseLayout(layout);
}

describe("layout and template boundaries", () => {
  it.each([6, 32])(
    "reopens %i distinct fields as usable sample metrics",
    (count) => {
      const fields = Array.from({ length: count }, (_, index) => index);
      const wire = JSON.stringify(makeTemplate(metricLayout(fields)));
      expect(wire).not.toMatch(/private|marker|secret/i);
      const reopened = openLayout(wire);
      expect(reopened.bindings).toEqual({ "source-1": "sample" });
      const paths = reopened.dashboard.cards.map((card) =>
        String(card.options?.jmespath),
      );
      expect(paths.slice(0, 5)).toEqual([
        "downloads",
        "builds",
        "value",
        "active",
        "visits",
      ]);
      expect(new Set(paths).size).toBe(count);
      const values = paths.map((path) => {
        const mapped = mapField(SAMPLE_METRICS, path);
        if ("error" in mapped) throw new Error(mapped.error);
        expect(mapped.empty).toBe(false);
        return mapped.value;
      });
      expect(new Set(values).size).toBe(count);
      expect(JSON.stringify(makeTemplate(reopened))).toEqual(wire);
    },
  );

  it("shares repeated field roles even after assigning extra sample fields", () => {
    const fields = [0, 1, 2, 3, 4, 5, 0, 5, 6];
    const template = makeTemplate(metricLayout(fields));
    const { cards } = openLayout(JSON.stringify(template)).dashboard;
    const roles = cards.map((card) => card.options?.jmespath);
    expect(new Set(roles).size).toBe(7);
    expect(roles[6]).toBe(roles[0]);
    expect(roles[7]).toBe(roles[5]);
    template.layout.dashboard.cards[5].options = { jmespath: "private.marker" };
    expect(() => openLayout(JSON.stringify(template))).toThrow(/unreviewed/);
  });

  it("saves an editable layout separately from the share file and imported values", () => {
    const layout = privateLayout();
    const serialized = saveLayout(layout);
    const opened = openLayout(serialized);
    expect(opened).toEqual(layout);
    expect(opened.bindings["private-source"]).toBe("local");
    expect(opened.dashboard.sources[2]).not.toHaveProperty("url");
    expect(opened.dashboard.cards[2].options?.jmespath).toBe(
      "private.fields[2].secret",
    );
    expect(() =>
      saveLayout({ ...layout, data: { hidden: 1 } } as LayoutDocument),
    ).toThrow();
    expect(() =>
      openLayout(JSON.stringify({ ...layout, locals: [{ hidden: 1 }] })),
    ).toThrow();
  });

  it("preserves geometry, styling and source relationships without private strings", () => {
    const layout = privateLayout();
    const safe = makeTemplate(layout);
    const json = JSON.stringify(safe);
    expect(json).not.toMatch(/private|secret|open\/project|Spoon-Knife/);
    expect(safe.publicSources).toEqual([]);
    expect(safe.layout.bindings).toEqual({
      "source-1": "sample",
      "source-2": "sample",
      "source-3": "sample",
    });
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("unexpected fetch");
    });
    try {
      const recipient = openLayout(json);
      expect(recipient).toEqual(safe.layout);
      const cards = recipient.dashboard.cards;
      expect(cards[2].source).toBe(cards[3].source);
      expect(cards[2]).toMatchObject({
        widget: "json",
        theme: "dark",
        label: "Downloads",
        x: 0,
        y: 1,
        w: 2,
        h: 1,
        options: { jmespath: "downloads" },
      });
      expect(cards[3].options?.jmespath).toBe("builds");
      expect(cards[0].options?.avatar).toBe(false);
      cards[0].options = { avatar: true };
      cards[2].label = "Edited";
      expect(openLayout(json)).toEqual(safe.layout);
      expect(layout.dashboard.cards[2].label).toBe("private-label");
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });

  it("includes a reviewed repository only, with no implicit acquisition or setup", () => {
    const layout = privateLayout();
    expect(reviewableSources(layout).map(({ id }) => id)).toEqual([
      "first",
      "second",
    ]);
    const template = makeTemplate(layout, ["second"]);
    expect(template.publicSources).toEqual(["source-2"]);
    const wire = JSON.stringify(template);
    expect(wire).toContain("open/project");
    expect(wire).not.toMatch(/private|secret/);
    const recipient = openLayout(wire);
    expect(recipient.dashboard.sources[1].repo).toBe("open/project");
    expect(recipient.bindings["source-2"]).toBe("sample");
    expect(() => makeTemplate(layout, ["private-source"])).toThrow();
  });

  it("strips private URLs, labels and local mapping keys even when another public source travels", () => {
    const layout = initialLayout("portfolio");
    layout.bindings.metrics = "remote";
    const metrics = layout.dashboard.sources[2];
    metrics.url = "https://data.public.org/private-marker?auth=fixture";
    expect(() => makeTemplate(layout, ["metrics"])).toThrow();
    expect(() => saveLayout(layout)).toThrow();
    expect(JSON.stringify(makeTemplate(layout, ["second"]))).not.toMatch(
      /private-marker|fixture|auth=/,
    );
    for (const url of [
      "https://127.0.0.1/view",
      "https://example.local/private",
      "https://data.example/report",
      "https://data.public.org/a?key=value",
    ]) {
      metrics.url = url;
      expect(() => makeTemplate(layout, ["metrics"])).toThrow();
    }
    metrics.url = "https://data.public.org/counts.json";
    layout.dashboard.cards[2].options = { jmespath: "private.field" };
    const template = makeTemplate(layout, ["metrics"]);
    expect(JSON.stringify(template)).not.toContain("private.field");
    expect(openLayout(JSON.stringify(template)).dashboard.sources[2].url).toBe(
      metrics.url,
    );
  });

  it("drops free-form text, provider hosts, workflow paths and language filters", () => {
    const sources = [
      { id: "language", plugin: "github", user: "private" },
      { id: "demo", plugin: "github" },
      { id: "chips", plugin: "http", repo: "private/repo" },
      { id: "waka", plugin: "wakatime" },
    ];
    const cards = [
      {
        source: "language",
        widget: "languages",
        options: {
          exclude: ["private-filter"],
          include_private: true,
          limit: 4,
        },
      },
      {
        source: "demo",
        widget: "demo",
        options: { text: "private-text", subtitle: "private-subtitle" },
      },
      {
        source: "chips",
        widget: "chips",
        options: {
          types: ["stars"],
          preset: "shieldcn",
          workflow: "private.yml",
        },
      },
      {
        source: "waka",
        widget: "coding",
        options: { api_domain: "private.org" },
      },
    ].map((card, y) => ({
      ...card,
      id: "private-" + y,
      filename: "private-" + y,
      x: 0,
      y,
      w: 2,
      h: 1,
    }));
    const layout = parseLayout({
      ...initialLayout("metric"),
      bindings: {
        language: "remote",
        demo: "sample",
        chips: "remote",
        waka: "remote",
      },
      dashboard: { filename: "private-widget", columns: 2, sources, cards },
    });
    expect(() => makeTemplate(layout, ["language"])).toThrow();
    const template = makeTemplate(layout);
    expect(JSON.stringify(template)).not.toContain("private");
    expect(template.layout.dashboard.cards[0].options).toEqual({ limit: 4 });
    expect(openLayout(JSON.stringify(template))).toEqual(template.layout);
  });

  it("rejects tampered templates, unknown keys, overlapping cards and oversized files", () => {
    const template = makeTemplate(privateLayout());
    expect(() =>
      openLayout(JSON.stringify({ ...template, unknown: true })),
    ).toThrow();
    template.layout.dashboard.cards[2].options = { jmespath: "stolen.path" };
    expect(() => openLayout(JSON.stringify(template))).toThrow();
    const altered = makeTemplate(privateLayout());
    altered.layout.dashboard.sources[1].repo = "unreviewed/repo";
    expect(() => openLayout(JSON.stringify(altered))).toThrow();
    const overlap = privateLayout();
    overlap.dashboard.cards[1].x = 0;
    expect(() => openLayout(JSON.stringify(overlap))).toThrow();
    expect(() => openLayout(" ".repeat(LAYOUT_MAX_BYTES + 1))).toThrow(/MiB/);
  });
});
