"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  DEFAULT_GENERATE_REQUEST,
} from "@/src/generate/constants";
import { parse, pickOptions } from "@/src/preview/permalink";
import type {
  PreviewBitName,
  PreviewFile,
  PreviewRequest,
} from "@/src/preview/types";
import { PREVIEW_ENDPOINT, usePreview } from "@/src/preview/use-preview";

export type BitIsolatorProps = {
  bit: PreviewBitName;
  lazy?: boolean;
  files?: PreviewFile[];
  loading?: boolean;
};

/** Canonical POST /api/preview body for one v0 bit isolator. Empty query → dark. */
export function bitIsolatorRequest(bit: PreviewBitName): PreviewRequest {
  return {
    ...DEFAULT_GENERATE_REQUEST,
    scope: "bit",
    bit,
  };
}

/**
 * Overlay GenerateShell/GlobalBar permalink query onto a bit-scoped request.
 * Path owns `bit`; named `theme=` and custom `c*` tokens come from search.
 */
export function requestFromSearch(
  bit: PreviewBitName,
  search: string | URLSearchParams,
): PreviewRequest {
  const parsed = parse(search);
  return {
    ...bitIsolatorRequest(bit),
    options: pickOptions(parsed.options),
    format: parsed.format,
    theme: parsed.theme,
    output_pair: parsed.output_pair,
    user: parsed.user || DEFAULT_GENERATE_REQUEST.user,
  };
}

/**
 * 480×160 isolator stage. POSTs `scope: "bit"` via `usePreview`; the preview
 * route renders T315s `bitSampleElement` (Theme+Frame card). No bits import.
 * Theme follows the shared generate permalink, not a hardcoded dark request.
 */
export function BitIsolator({
  bit,
  lazy = false,
  files: filesProp,
  loading: loadingProp,
}: BitIsolatorProps) {
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() ?? "";
  const [visible, setVisible] = useState(!lazy);
  const figure = useRef<HTMLElement>(null);
  const preview = usePreview(requestFromSearch(bit, searchKey), visible);

  useEffect(() => {
    if (visible || figure.current === null) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        setVisible(true);
        observer.disconnect();
      },
      { rootMargin: "160px" },
    );
    observer.observe(figure.current);
    return () => observer.disconnect();
  }, [visible]);

  const files = filesProp ?? preview.files;
  const loading = loadingProp ?? preview.loading;
  const file = files[0];
  const label = `${bit} bit stage ${CARD_WIDTH} by ${CARD_HEIGHT}`;
  const caption =
    file !== undefined
      ? `${file.filename} (${CARD_WIDTH}×${CARD_HEIGHT})`
      : `${bit} (${CARD_WIDTH}×${CARD_HEIGHT})`;

  return (
    <figure
      ref={figure}
      data-slot="bit-stage"
      data-bit={bit}
      data-scope="bit"
      data-preview-endpoint={PREVIEW_ENDPOINT}
      data-loading={loading ? "true" : "false"}
      data-card-width={CARD_WIDTH}
      data-card-height={CARD_HEIGHT}
      aria-label={label}
      aria-busy={loading}
      style={{ width: CARD_WIDTH, height: CARD_HEIGHT, maxWidth: "100%" }}
    >
      {file !== undefined &&
      (!file.animated || !preview.reducedMotion || file.layoutBytesBase64) ? (
        <img
          alt={`${bit} building block sample`}
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          style={{ maxWidth: "100%", height: "auto" }}
          src={
            file.animated && preview.reducedMotion
              ? `data:image/png;base64,${file.layoutBytesBase64}`
              : `data:${file.mime};base64,${file.bytesBase64}`
          }
        />
      ) : preview.error ? (
        <button type="button" onClick={preview.generate}>
          Retry bit preview
        </button>
      ) : (
        <Skeleton
          style={{ width: CARD_WIDTH, height: CARD_HEIGHT, maxWidth: "100%" }}
        />
      )}
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
