"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import {
  containsGithubCredential,
  type PreviewFile,
} from "@/src/preview/types";
import type { ExportWorkflowResult } from "./export-workflow";

/** Playground README-mode pane. Bytes come from PreviewFile props. */

export const README_CARD_WIDTH = 480;
export const README_CARD_HEIGHT = 160;
export const README_OUTPUT_DIR = "profile-bits";
export const README_APNG_MIME = "image/png";
export const README_EMBED_EXAMPLE = "![](./profile-bits/…)";

const README_IMAGE_EXT = /\.(?:svg|png|jpe?g|gif|webp|ico)$/i;
const REMOTE_URL = /https?:\/\//i;
type WidgetOutputFile = ExportWorkflowResult["outputPlan"][number];

export const README_MODE_CHECKLIST = [
  {
    id: "baked-svg",
    label:
      "Baked still SVG: default renderSvg has no CSS @keyframes, SMIL, or foreignObject. GitHub README does not treat that file as a live CSS document.",
  },
  {
    id: "no-css-keyframes",
    label:
      "GitHub SVG does not run CSS @keyframes or SMIL. CSS @keyframes are authoring input to renderAnimation, not GitHub SVG runtime.",
  },
  {
    id: "apng-as-png",
    label: "APNG is served and named as PNG (image/png, .png).",
  },
  {
    id: "card-size",
    label: `Default card size is ${README_CARD_WIDTH}×${README_CARD_HEIGHT}.`,
  },
  {
    id: "action-commits",
    label: "The Action commits widget files; it does not patch README.md.",
  },
  {
    id: "relative-embed",
    label: `Embed with a relative path: ${README_EMBED_EXAMPLE}. Do not hotlink a CDN or Camo URL.`,
  },
  {
    id: "gist-optional",
    label:
      "Gist is optional publish. Default embed is relative committed files. Do not hotlink gist raw as a CDN.",
  },
  {
    id: "not-camo-oracle",
    label:
      "This editor previews layout and animation. It is not a Camo, ?sanitize=true, or README HTML-sanitizer oracle. The checklist states baked-output constraints only and does not predict rewriting.",
  },
] as const;

export type ReadmeModeChecklistItem = (typeof README_MODE_CHECKLIST)[number];

const README_MODE_CSS = `
[data-slot="readme-mode"] {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  color: var(--color-fd-foreground);
}
[data-slot="readme-mode-caption"] {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.25rem;
  color: var(--color-fd-muted-foreground);
}
[data-slot="readme-mode-files"] {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
}
[data-slot="readme-mode-file"] {
  margin: 0;
}
[data-slot="readme-mode-file"] img {
  display: block;
  width: ${README_CARD_WIDTH}px;
  max-width: 100%;
  height: auto;
  aspect-ratio: ${README_CARD_WIDTH} / ${README_CARD_HEIGHT};
  background: var(--color-fd-muted);
}
[data-slot="readme-mode-file"] figcaption {
  margin-top: 0.375rem;
  font-size: 0.75rem;
  line-height: 1rem;
  color: var(--color-fd-muted-foreground);
}
[data-slot="readme-mode-empty"] {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.25rem;
  color: var(--color-fd-muted-foreground);
}
[data-slot="readme-mode-checklist"] {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.4rem;
}
[data-slot="readme-mode-checklist"] h2 {
  margin: 0 0 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.25rem;
}
[data-slot="readme-mode-checklist"] ul {
  margin: 0;
  padding-left: 1.25rem;
}
`;

function mediaType(mime: string): string {
  return mime.split(";")[0]?.trim().toLowerCase() ?? "";
}

function isApng(file: PreviewFile): boolean {
  return (
    mediaType(file.mime) === "image/apng" || /\.apng$/i.test(file.filename)
  );
}

function isRemoteOrToken(value: string): boolean {
  return REMOTE_URL.test(value) || containsGithubCredential(value);
}

function normalizeFilename(filename: string): string {
  return filename
    .replace(/^\/+/, "")
    .replace(/^\.\//, "")
    .replace(/\.apng$/i, ".png");
}

function fileStem(filename: string): string {
  return normalizeFilename(filename)
    .replace(/^.*\//, "")
    .replace(/\.[^.]+$/, "");
}

function isReadmeDisplayFile(file: PreviewFile): boolean {
  if (isRemoteOrToken(file.filename) || isRemoteOrToken(file.id)) {
    return false;
  }
  const mime = mediaType(file.mime);
  const name = readmeDisplayFilename(file);
  return mime.startsWith("image/") || README_IMAGE_EXT.test(name);
}

/** APNG preview uses image/png. Other PreviewFile mime types pass through. */
export function readmeModeDisplayMime(file: PreviewFile): string {
  if (isApng(file)) {
    return README_APNG_MIME;
  }
  return mediaType(file.mime) || "application/octet-stream";
}

/** README delivery names APNG `.png`. */
export function readmeDisplayFilename(file: PreviewFile): string {
  return file.filename.replace(/\.apng$/i, ".png");
}

/** Data URL from PreviewFile.bytesBase64 (no re-encode, no renderer call). */
export function previewFileToDataUrl(file: PreviewFile): string {
  return `data:${readmeModeDisplayMime(file)};base64,${file.bytesBase64}`;
}

/** Relative README embed path the Action commits under output_dir. */
export function readmeEmbedMarkdown(
  filename: string,
  alt?: string,
  outputDir = README_OUTPUT_DIR,
): string {
  const name = normalizeFilename(filename);
  const path = readmeEmbedPath(name, outputDir);
  if (path === "") return "";
  const resolvedAlt = escapeAlt(alt ?? fileStem(name))
    .replace(/[\r\n]/g, " ")
    .replace(/[\\[\]]/g, "\\$&");
  return `![${resolvedAlt}](${path})`;
}

function escapeAlt(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replace(/[\r\n]/g, " ");
}

function readmeEmbedPath(name: string, outputDir: string): string {
  const dir = outputDir.trim().replace(/^\.\//, "").replace(/\/+$/, "");
  const relative = name.startsWith(`${dir}/`) ? name : `${dir}/${name}`;
  const parts = relative.split("/");
  if (
    isRemoteOrToken(relative) ||
    parts.some((part) => part === "." || part === ".." || part === "")
  ) {
    return "";
  }
  const encoded = parts
    .map((part) =>
      encodeURIComponent(part).replace(/\(/g, "%28").replace(/\)/g, "%29"),
    )
    .join("/");
  return `./${encoded}`;
}

function markdownForWidgetId(
  id: string,
  outputDir: string,
): string | undefined {
  const trimmed = id.trim();
  if (trimmed === "" || isRemoteOrToken(trimmed)) {
    return undefined;
  }
  let filename = `${trimmed}.svg`;
  if (README_IMAGE_EXT.test(trimmed)) {
    filename = trimmed;
  } else if (/\.apng$/i.test(trimmed)) {
    filename = trimmed.replace(/\.apng$/i, ".png");
  }
  return readmeEmbedMarkdown(filename, fileStem(filename), outputDir);
}

function markdownForFile(
  file: PreviewFile,
  outputDir: string,
): string | undefined {
  if (!isReadmeDisplayFile(file)) {
    return undefined;
  }
  const filename = readmeDisplayFilename(file);
  const alt = file.id.trim() || fileStem(filename);
  return readmeEmbedMarkdown(filename, alt, outputDir);
}

/**
 * Paste-ready README markdown using paths relative to the repository.
 * Accepts PreviewFile rows or widget ids. Never remote URLs or tokens.
 */
export function exportReadmeMarkdown(
  filesOrIds: readonly PreviewFile[] | readonly string[],
  outputDir = README_OUTPUT_DIR,
): string {
  const lines: string[] = [];
  for (const item of filesOrIds) {
    const line =
      typeof item === "string"
        ? markdownForWidgetId(item, outputDir)
        : markdownForFile(item, outputDir);
    if (line) {
      lines.push(line);
    }
  }
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}

const CARD_ALTERNATIVES: Partial<Record<WidgetOutputFile["id"], string>> = {
  repo: "Featured GitHub repository and selected project metrics",
  "top-repos": "Top GitHub repositories by stars",
  latest: "Latest article, source and date",
  contributions: "GitHub contribution calendar and streaks",
  coding: "WakaTime coding activity",
  stats: "GitHub profile statistics",
  languages: "Programming language breakdown",
};

/** Group only the light and dark files belonging to one image instance. */
export function readmeImage(
  variants: readonly Pick<
    WidgetOutputFile,
    "filename" | "polarity" | "width"
  >[],
  outputDir: string,
  alt: string,
): string {
  const light = variants.find(({ polarity }) => polarity === "light");
  const dark = variants.find(({ polarity }) => polarity === "dark");
  const lightPath = light && readmeEmbedPath(light.filename, outputDir);
  const darkPath = dark && readmeEmbedPath(dark.filename, outputDir);
  if (light && dark) {
    if (!lightPath || !darkPath) return "";
    return `<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="${darkPath}">\n  <img src="${lightPath}" alt="${escapeAlt(alt)}" width="${light.width}">\n</picture>`;
  }
  const single = light ?? dark;
  return single ? readmeEmbedMarkdown(single.filename, alt, outputDir) : "";
}

export function exportWidgetReadme(
  files: readonly WidgetOutputFile[],
  outputDir: string,
): string {
  const lines: string[] = [];
  const byWidget = Map.groupBy(files, ({ id }) => id);
  for (const [id, variants] of byWidget) {
    const alt =
      id === "top-repos" && variants[0]?.ranking === "pinned"
        ? "Pinned GitHub repositories"
        : (CARD_ALTERNATIVES[id] ?? `${id.replaceAll("-", " ")} profile card`);
    const line = readmeImage(variants, outputDir, alt);
    if (line) lines.push(line);
  }
  return lines.length === 0 ? "" : `${lines.join("\n\n")}\n`;
}

export type ReadmeModeProps = Omit<ComponentProps<"section">, "children"> & {
  files?: readonly PreviewFile[];
  isPaused?: (file: PreviewFile) => boolean;
};

function ReadmeFilePreview({
  file,
  paused,
}: {
  file: PreviewFile;
  paused: boolean;
}) {
  const filename = readmeDisplayFilename(file);
  const src = paused
    ? file.layoutBytesBase64 &&
      `data:image/png;base64,${file.layoutBytesBase64}`
    : previewFileToDataUrl(file);
  const width = paused ? README_CARD_WIDTH : (file.width ?? README_CARD_WIDTH);
  const height = paused
    ? README_CARD_HEIGHT
    : (file.height ?? README_CARD_HEIGHT);

  return (
    <figure
      data-slot="readme-mode-file"
      data-file-id={file.id}
      data-polarity={file.polarity}
      data-card-width={README_CARD_WIDTH}
      data-card-height={README_CARD_HEIGHT}
    >
      {src ? (
        <img
          src={src}
          alt={
            file.summary ??
            `${(file.widget ?? file.id).replaceAll("-", " ")} card`
          }
          width={width}
          height={height}
          decoding="async"
        />
      ) : (
        <p>
          Still preview unavailable. The original file is available to download.
        </p>
      )}
      <figcaption>
        {filename}
        {file.polarity
          ? ` · ${file.polarity === "dark" ? "Dark" : "Light"}`
          : ""}
        {file.source
          ? ` · ${file.source === "live" ? "Live data" : "Sample data"}`
          : ""}
      </figcaption>
    </figure>
  );
}

/**
 * Playground-only README mode: show actual renderSvg / renderAnimation bytes
 * from PreviewFile props, plus the GitHub README constraint checklist.
 * Missing renderer is fine — bytes come from props, never from a live render call.
 */
export function ReadmeMode({
  files = [],
  isPaused,
  className,
  ...props
}: ReadmeModeProps) {
  const visible = files.filter(isReadmeDisplayFile);

  return (
    <section
      {...props}
      data-slot="readme-mode"
      data-readme-mode="pane"
      aria-labelledby="readme-mode-heading"
      className={cn(className)}
    >
      <style href="profile-bits-readme-mode" precedence="default">
        {README_MODE_CSS}
      </style>
      <p data-slot="readme-mode-caption">
        {isPaused && visible.some(isPaused) ? (
          <>Animations are paused here. Downloads contain the original files.</>
        ) : (
          <>
            Actual <code>renderSvg</code> / <code>renderAnimation</code> bytes.
          </>
        )}{" "}
        Layout preview only.
        {visible.length > 0
          ? " Copy the embed for paired or single images from Repository files → README Markdown."
          : null}
      </p>
      {visible.length === 0 ? (
        <p data-slot="readme-mode-empty">
          No <code>renderSvg</code> / <code>renderAnimation</code> bytes yet.
          Constraints below still apply.
        </p>
      ) : (
        <div data-slot="readme-mode-files">
          {visible.map((file) => (
            <ReadmeFilePreview
              key={file.id}
              file={file}
              paused={isPaused?.(file) ?? false}
            />
          ))}
        </div>
      )}
      <ReadmeModeChecklist />
    </section>
  );
}

function ReadmeModeChecklist() {
  return (
    <div data-slot="readme-mode-checklist">
      <h2 id="readme-mode-heading">GitHub README constraints</h2>
      <ul>
        {README_MODE_CHECKLIST.map((item) => (
          <li key={item.id} data-checklist-id={item.id}>
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default ReadmeMode;
