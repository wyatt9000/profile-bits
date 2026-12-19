/** Build paired inline gallery images using the same offline preview requests as the editor. */
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FIRST_PARTY_PLUGIN_IDS,
  FIRST_PARTY_WIDGET_IDS,
} from "@profile-bits/core";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  render,
  renderComposite,
  resolveWidgetTheme,
} from "@profile-bits/renderer";
import { NAMED_THEME_IDS } from "@profile-bits/themes";
import React from "react";
import { jsonTemplate } from "../../../packages/plugins/src/http/widgets/json/template";
import { editorRequest } from "../src/editor/route-state";
import {
  PROFILE_BITS_REPO_PATH,
  PROFILE_BITS_SNAPSHOT_DATE,
} from "../src/preview/profile-bits-example";
import { galleryAsOf } from "../src/preview/server/github-fixtures";
import { renderPreview } from "../src/preview/server/render-preview";
import { DEFAULT_PREVIEW_REQUEST } from "../src/preview/types";

// The workspace JSX lives outside the docs tsconfig when run under tsx.
Object.assign(globalThis, { React });
const docs = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readme = resolve(docs, "../../.github/assets");
const publicFiles = join(docs, "public/showcase");
const check = process.argv.includes("--check");
async function output(path: string, bytes: Buffer) {
  if (check) assert((await readFile(path)).equals(bytes), `Stale ${path}`);
  else await writeFile(path, bytes);
}

const statsRequest = editorRequest("/generate/github/stats", "");
assert(statsRequest?.scope === "widget");
const stats = await renderPreview(
  { ...statsRequest, user: DEFAULT_PREVIEW_REQUEST.user },
  { fixturesOnly: true, includeLayout: false },
);
assert.equal(stats.provenance, "fixture");
assert.equal(stats.files.length, 1);
const [statsFile] = stats.files;
assert(statsFile);
assert.equal(statsFile.mime, "image/svg+xml");
assert.equal(statsFile.filename, "stats.svg");
assert.equal(
  statsFile.summary,
  "GitHub statistics for octocat. Followers: 4.0k. Repos: 8. Stars: 2.3k",
);
await output(
  join(publicFiles, "github-stats-sample.svg"),
  Buffer.from(statsFile.bytesBase64, "base64"),
);

const repoUrl = new URL(PROFILE_BITS_REPO_PATH, "https://profile-bits.invalid");
const repoRequest = editorRequest(repoUrl.pathname, repoUrl.search);
assert(repoRequest?.scope === "widget");
const repo = await renderPreview(
  { ...repoRequest, user: DEFAULT_PREVIEW_REQUEST.user },
  {
    fixturesOnly: true,
    includeLayout: false,
    now: () => new Date(PROFILE_BITS_SNAPSHOT_DATE),
  },
);
assert.equal(repo.provenance, "fixture");
assert.equal(repo.files.length, 1);
const [repoFile] = repo.files;
assert(repoFile);
assert.equal(repoFile.mime, "image/svg+xml");
assert.equal(repoFile.filename, "repo.svg");
assert.equal(
  repoFile.summary,
  "Project snapshot wyatt9000/profile-bits. Language: TypeScript. License: MIT",
);
const repoBytes = Buffer.from(repoFile.bytesBase64, "base64");
await output(join(publicFiles, "profile-bits-repo.svg"), repoBytes);

// These count built-in capabilities in this checkout, never usage or popularity.
const projectMetrics = [
  ["Registered widgets", FIRST_PARTY_WIDGET_IDS.length, "catppuccin-mocha"],
  ["First-party packs", FIRST_PARTY_PLUGIN_IDS.length, "github-dimmed"],
  ["Named themes", NAMED_THEME_IDS.length, "nord"],
] as const;
const metricCards = await Promise.all(
  projectMetrics.map(async ([label, value, theme]) => {
    const bytes = await render(
      jsonTemplate({
        value,
        label,
        empty: false,
        theme: resolveWidgetTheme(theme),
      }),
      "png",
    );
    return { bytes, description: `${label}: ${value}` };
  }),
);
const gutter = 8;
const dashboard = await renderComposite({
  width: CARD_WIDTH * 2 + gutter,
  height: CARD_HEIGHT * 2 + gutter,
  format: "png",
  background: resolveWidgetTheme("dark").bg,
  cards: [
    { bytes: repoBytes, description: repoFile.summary },
    ...metricCards,
  ].map((card, index) => ({
    ...card,
    x: (index % 2) * (CARD_WIDTH + gutter),
    y: Math.floor(index / 2) * (CARD_HEIGHT + gutter),
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  })),
});
await output(
  join(publicFiles, "profile-bits-dashboard.png"),
  Buffer.from(dashboard),
);
console.log(
  "Profile Bits dashboard",
  Object.fromEntries(projectMetrics.map(([label, value]) => [label, value])),
);

for (const [plugin, widget] of [
  ["github", "repo"],
  ["github", "contributions"],
  ["rss", "latest"],
  ["wakatime", "coding"],
] as const) {
  const result = await renderPreview(
    {
      scope: "widget",
      plugin,
      widget,
      options: {},
      user: "",
      format: "png",
      theme: "light",
      output_pair: true,
    },
    {
      fixturesOnly: true,
      includeLayout: false,
      now: () => new Date(galleryAsOf),
    },
  );
  assert.equal(result.provenance, "fixture");
  assert.deepEqual(
    result.files.map((f) => f.polarity),
    ["light", "dark"],
  );
  for (const file of result.files) {
    assert.equal(file.mime, "image/png");
    const bytes = Buffer.from(file.bytesBase64, "base64");
    assert.deepEqual(
      [bytes.readUInt32BE(16), bytes.readUInt32BE(20)],
      [480, 160],
    );
    const name = `readme-showcase-${widget}${file.polarity === "dark" ? "" : "-light"}.png`;
    await output(join(readme, name), bytes);
    await output(join(publicFiles, name), bytes);
    console.log(name, bytes.length);
  }
}
await output(
  join(publicFiles, "github-stats.png"),
  await readFile(join(readme, "github-stats.png")),
);
