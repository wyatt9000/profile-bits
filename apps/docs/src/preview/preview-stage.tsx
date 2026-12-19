"use client";

import { type ReactNode, useState, useSyncExternalStore } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  previewFileToDataUrl,
  ReadmeMode,
  readmeDisplayFilename,
} from "@/src/codegen/readme-mode";
import { sharePreviewFile } from "@/src/generate/share-result";
import type {
  PreviewFile,
  PreviewOutputFormat,
  PreviewResponse,
} from "./types";

/** Intrinsic card size. Display follows the available space. */
export const CARD_WIDTH = 480;
export const CARD_HEIGHT = 160;

export const PREVIEW_STAGE_TABS = ["layout", "readme"] as const;
export type PreviewStageTab = (typeof PREVIEW_STAGE_TABS)[number];

export const REDUCED_MOTION_NOTICE =
  "Reduced motion is enabled. Animated previews are paused.";

const ARCHIVE_MIME =
  /(?:application|multipart)\/(?:x-)?zip(?:-compressed)?|\+zip$/i;
const ARCHIVE_NAME = /\.zip$/i;
const DARK_SUFFIX = "-dark";

const PREVIEW_STAGE_CSS = `
[data-slot="preview-stage"] {
  display: grid;
  min-width: 0;
  gap: 0.75rem;
}
[data-slot="preview-pair"] {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
[data-slot="playground-stage"] [data-slot="preview-pair"] {
  justify-content: center;
  align-items: start;
  padding: clamp(0.75rem, 3vw, 1.75rem);
  border: 1px solid var(--color-fd-border);
  border-radius: 0.75rem;
  background: radial-gradient(var(--color-fd-border) 1px, transparent 1px) 0 0 / 16px 16px,
    var(--color-fd-muted);
}
[data-slot="preview-pair"] > figure {
  width: min(100%, ${CARD_WIDTH}px);
  min-width: 0;
  margin: 0;
}
[data-slot="preview-card-frame"] {
  width: 100%;
  aspect-ratio: ${CARD_WIDTH} / ${CARD_HEIGHT};
  border-radius: 0.375rem;
  overflow: hidden;
  background: var(--color-fd-muted);
}
[data-slot="playground-stage"] [data-slot="preview-card-frame"] {
  border: 1px solid var(--color-fd-border);
  border-radius: 0.5rem;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.09);
}
[data-slot="preview-card-frame"] img {
  display: block;
  width: 100%;
  height: auto;
}
[data-slot="preview-pair"] figcaption,
[data-slot="preview-status"],
[data-slot="preview-stage"] [data-slot="readme-mode-file"],
[data-slot="reduced-motion-notice"] {
  margin: 0.25rem 0 0;
  font-size: 0.75rem;
  overflow-wrap: anywhere;
  color: var(--color-fd-muted-foreground);
}
[data-slot="preview-widget-picker"] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
}
[data-slot="preview-widget-picker"] select {
  max-width: 100%;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.375rem;
  background: var(--color-fd-background);
}
[data-slot="preview-downloads"] {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
[data-slot="preview-downloads"] li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
[data-slot="preview-downloads"] a {
  display: inline-block;
  padding: 0.375rem 0.625rem;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.5rem;
  font-weight: 600;
}
[data-slot="preview-downloads"] a:hover { background: var(--color-fd-muted); }
[data-slot="preview-file-actions"] {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
}
[data-slot="preview-file-actions"] [data-slot="preview-downloads"] a {
  display: inline-flex;
  align-items: center;
  min-height: 2.75rem;
}
[data-slot="preview-sharing"] {
  width: fit-content;
  max-width: 100%;
  font-size: 0.875rem;
  color: var(--color-fd-muted-foreground);
}
[data-slot="preview-sharing"] summary { cursor: pointer; }
[data-slot="preview-sharing"] button {
  display: block;
  min-height: 2.75rem;
  text-align: start;
  text-decoration: underline;
  overflow-wrap: anywhere;
}
[data-slot="preview-stage"] :is(button, select, a, summary, [role="tabpanel"]):focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
`;

export type PreviewStageProps = {
  files?: readonly PreviewFile[];
  response?: PreviewResponse;
  loading?: boolean;
  output_pair?: boolean;
  format?: PreviewOutputFormat;
  /** Animated WebP (GIF and APNG are always animated). */
  motion?: boolean;
  reducedMotion?: boolean;
  inspection?: boolean;
  editAction?: ReactNode;
  emptyMessage?: string | null;
  showSource?: boolean;
  tab?: PreviewStageTab;
  onTabChange?: (tab: PreviewStageTab) => void;

  className?: string;
};

export function isMotionFormat(
  format: PreviewOutputFormat,
  motion = false,
): boolean {
  return format === "gif" || format === "apng" || (format === "webp" && motion);
}

export function fileIsMotion(
  file: PreviewFile,
  format: PreviewOutputFormat,
  motion = false,
): boolean {
  if (file.animated !== undefined) {
    return file.animated;
  }
  const mime = file.mime.split(";")[0]?.trim().toLowerCase();
  return (
    mime === "image/gif" ||
    mime === "image/apng" ||
    /\.(gif|apng)$/i.test(file.filename) ||
    (mime === "image/png" && format === "apng") ||
    (mime === "image/webp" && format === "webp" && motion)
  );
}

export function isZipPreviewFile(file: PreviewFile): boolean {
  const mime = file.mime.split(";")[0]?.trim() ?? "";
  return ARCHIVE_MIME.test(mime) || ARCHIVE_NAME.test(file.filename);
}

export function prefersReducedMotion(
  media: { matchMedia?: (query: string) => MediaQueryList } = globalThis,
): boolean {
  return (
    media.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof globalThis.matchMedia !== "function") {
    return () => {};
  }
  const query = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onStoreChange);
  return () => query.removeEventListener("change", onStoreChange);
}

function reducedMotionServerSnapshot(): boolean {
  return false;
}

export function visiblePreviewFiles(
  files: readonly PreviewFile[],
): PreviewFile[] {
  return files.filter((file) => !isZipPreviewFile(file));
}

function isDarkPairMember(file: PreviewFile, pair: boolean): boolean {
  return (
    pair &&
    (file.polarity ? file.polarity === "dark" : file.id.endsWith(DARK_SUFFIX))
  );
}

export function groupPreviewFiles(
  files: readonly PreviewFile[],
  pair: boolean,
): Map<string, PreviewFile[]> {
  const groups = new Map<string, PreviewFile[]>();
  for (const file of visiblePreviewFiles(files)) {
    const isDark = isDarkPairMember(file, pair);
    const id =
      file.widget ?? (isDark ? file.id.slice(0, -DARK_SUFFIX.length) : file.id);
    const group = groups.get(id) ?? [];
    // Match the stable light/dark output order, including a response containing only a dark member.
    if (isDark) {
      group.push(file);
    } else {
      group.unshift(file);
    }
    groups.set(id, group);
  }
  return groups;
}

function PairRow({ pair, children }: { pair: boolean; children: ReactNode }) {
  return (
    <div data-slot="preview-pair" data-output-pair={pair ? "true" : "false"}>
      {children}
    </div>
  );
}

function CardFrame({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="preview-card-frame"
      data-card-width={CARD_WIDTH}
      data-card-height={CARD_HEIGHT}
    >
      {children}
    </div>
  );
}

function PreviewLoading({ pair }: { pair: boolean }) {
  return (
    <PairRow pair={pair}>
      {(pair ? ["Light", "Dark"] : ["Preview"]).map((caption) => (
        <figure key={caption} data-slot="preview-skeleton" role="status">
          <CardFrame>
            <Skeleton className="h-full w-full motion-reduce:animate-none" />
          </CardFrame>
          <figcaption>Loading {caption.toLowerCase()}</figcaption>
        </figure>
      ))}
    </PairRow>
  );
}

function PreviewCard({
  file,
  pair,
  representation = "baked",
  showSource = true,
}: {
  file: PreviewFile;
  pair: boolean;
  representation?: "baked" | "layout" | "paused";
  showSource?: boolean;
}) {
  const layout = representation !== "baked";
  const filename = readmeDisplayFilename(file);
  const polarity = isDarkPairMember(file, pair) ? "Dark" : "Light";
  const caption = pair ? `${polarity} · ${filename}` : filename;
  const cardLabel = `${(file.widget ?? file.id).replaceAll("-", " ")} card`;
  const source = layout
    ? file.layoutBytesBase64 &&
      `data:image/png;base64,${file.layoutBytesBase64}`
    : previewFileToDataUrl(file);
  return (
    <figure
      data-slot={layout ? "preview-wasm" : "preview-card"}
      data-wasm={layout && source ? "rendered" : undefined}
      data-file-id={file.id}
    >
      {source ? (
        <CardFrame>
          <img
            alt={
              file.summary ?? (layout ? `Layout of ${cardLabel}` : cardLabel)
            }
            width={layout ? CARD_WIDTH : (file.width ?? CARD_WIDTH)}
            height={layout ? CARD_HEIGHT : (file.height ?? CARD_HEIGHT)}
            src={source}
            decoding="async"
          />
        </CardFrame>
      ) : (
        <p data-slot="preview-status" role="status">
          {representation === "paused"
            ? "Still preview unavailable. The original file is available to download."
            : "Layout preview unavailable."}
        </p>
      )}
      <figcaption>
        {caption}
        {showSource && file.source
          ? ` · ${file.source === "live" ? "Live data" : "Sample data"}`
          : ""}
      </figcaption>
    </figure>
  );
}

/** Playground stage receiving WASM layout and baked output from one fixture or live response. */
export function PreviewStage({
  files,
  response,
  loading = false,
  output_pair = false,
  format = "svg",
  motion = false,
  reducedMotion: reducedMotionProp,
  inspection = true,
  editAction,
  emptyMessage,
  showSource = true,
  tab,
  onTabChange,
  className,
}: PreviewStageProps) {
  const groups = groupPreviewFiles(files ?? response?.files ?? [], output_pair);
  const [selectedId, setSelectedId] = useState<string>();
  const [playbackPaused, setPlaybackPaused] = useState(false);
  const [shareStatus, setShareStatus] = useState<{
    file: PreviewFile;
    message: string;
  }>();
  const selected =
    selectedId && groups.has(selectedId)
      ? selectedId
      : groups.has("stats")
        ? "stats"
        : groups.keys().next().value;
  const selectedFiles =
    selected === undefined ? [] : (groups.get(selected) ?? []);
  const showDownloads = !loading && selectedFiles.length > 0;
  const reducedFromMedia = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    reducedMotionServerSnapshot,
  );
  const reduced = reducedMotionProp ?? reducedFromMedia;
  const hasMotion = selectedFiles.some((file) =>
    fileIsMotion(file, format, motion),
  );
  const poster = (file: PreviewFile) =>
    (reduced || playbackPaused) && fileIsMotion(file, format, motion);
  async function share(file: PreviewFile) {
    const result = await sharePreviewFile(file);
    if (result.reason === "aborted") return;
    setShareStatus({
      file,
      message: result.ok
        ? "Image shared."
        : "File sharing is unavailable. Download the image or copy the editor link instead.",
    });
  }

  return (
    <>
      <style href="profile-bits-preview-stage" precedence="default">
        {PREVIEW_STAGE_CSS}
      </style>
      <section
        data-slot="preview-stage"
        data-loading={loading ? "true" : "false"}
        data-output-pair={output_pair ? "true" : "false"}
        data-reduced-motion={reduced ? "true" : "false"}
        data-card-width={CARD_WIDTH}
        data-card-height={CARD_HEIGHT}
        aria-busy={loading}
        className={cn(className)}
      >
        {groups.size > 1 ? (
          <label data-slot="preview-widget-picker">
            Widget
            <select
              value={selected}
              disabled={loading}
              onChange={(event) => setSelectedId(event.currentTarget.value)}
            >
              {[...groups.keys()].map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {!loading && hasMotion && !reduced ? (
          <button
            type="button"
            data-slot="preview-playback"
            className="w-fit rounded border px-3 py-1.5 text-sm"
            onClick={() => setPlaybackPaused((paused) => !paused)}
          >
            {playbackPaused ? "Resume preview" : "Pause preview"}
          </button>
        ) : null}
        {inspection ? (
          <Tabs
            defaultValue="layout"
            value={tab}
            onValueChange={(value) => {
              if (value === "layout" || value === "readme") {
                onTabChange?.(value);
              }
            }}
          >
            <TabsList aria-label="Preview mode">
              <TabsTrigger value="layout">Layout</TabsTrigger>
              <TabsTrigger value="readme">README</TabsTrigger>
            </TabsList>
            <TabsContent value="layout" data-slot="preview-layout" tabIndex={0}>
              {loading ? (
                <PreviewLoading pair={output_pair} />
              ) : selectedFiles.length > 0 ? (
                <PairRow pair={output_pair}>
                  {selectedFiles.map((file) => (
                    <PreviewCard
                      key={file.id}
                      file={file}
                      pair={output_pair}
                      representation="layout"
                      showSource={showSource}
                    />
                  ))}
                </PairRow>
              ) : emptyMessage !== null ? (
                <p data-slot="preview-status" role="status">
                  {emptyMessage ?? "Generate a preview to see the layout."}
                </p>
              ) : null}
            </TabsContent>
            <TabsContent value="readme" tabIndex={0}>
              {loading ? (
                <PreviewLoading pair={output_pair} />
              ) : (
                <ReadmeMode files={selectedFiles} isPaused={poster} />
              )}
            </TabsContent>
          </Tabs>
        ) : loading ? (
          <PreviewLoading pair={output_pair} />
        ) : selectedFiles.length ? (
          <PairRow pair={output_pair}>
            {selectedFiles.map((file) => (
              <PreviewCard
                key={file.id}
                file={file}
                pair={output_pair}
                representation={poster(file) ? "paused" : "baked"}
                showSource={showSource}
              />
            ))}
          </PairRow>
        ) : emptyMessage !== null ? (
          <div data-slot="preview-pair">
            <p role="status">
              {emptyMessage ?? "Choose your settings, then select Generate."}
            </p>
          </div>
        ) : null}
        {editAction || showDownloads ? (
          <div data-slot="preview-file-actions">
            {editAction}
            {showDownloads ? (
              <ul data-slot="preview-downloads" aria-label="Preview files">
                {selectedFiles.map((file) => (
                  <li key={file.id}>
                    <a
                      href={previewFileToDataUrl(file)}
                      download={readmeDisplayFilename(file)}
                    >
                      Download {readmeDisplayFilename(file)}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {showDownloads && !inspection ? (
          <details data-slot="preview-sharing">
            <summary>Share image</summary>
            {selectedFiles.map((file) => (
              <button
                key={file.id}
                type="button"
                onClick={() => void share(file)}
              >
                Share {readmeDisplayFilename(file)}
              </button>
            ))}
          </details>
        ) : null}
        {shareStatus &&
        !inspection &&
        selectedFiles.includes(shareStatus.file) ? (
          <p role="status">{shareStatus.message}</p>
        ) : null}
        {hasMotion && reduced ? (
          <p data-slot="reduced-motion-notice" role="status">
            {REDUCED_MOTION_NOTICE}
          </p>
        ) : null}
      </section>
    </>
  );
}
