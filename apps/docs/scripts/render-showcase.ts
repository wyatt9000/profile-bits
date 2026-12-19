/** Build paired inline gallery images using the same offline preview requests as the editor. */
import { strict as assert } from "node:assert";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { galleryAsOf } from "../src/preview/server/github-fixtures";
import { renderPreview } from "../src/preview/server/render-preview";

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
