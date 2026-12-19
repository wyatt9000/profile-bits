"use client";

import type { LayoutDocument } from "@profile-bits/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createBoardRenderer,
  currentFiles,
  prepareBoard,
} from "./board-render";
import type { LocalDocument } from "./local-data";

export type { BoardFile } from "./board-render";

type Request = ReturnType<typeof prepareBoard>;
type Result = Awaited<
  ReturnType<ReturnType<typeof createBoardRenderer>["render"]>
>;

export function useBoardArt(
  layout: LayoutDocument,
  locals: ReadonlyMap<string, LocalDocument>,
  fetches: ReadonlyMap<string, number>,
) {
  const [session] = useState(createBoardRenderer);
  const request = useMemo(() => {
    try {
      return prepareBoard(layout, locals, fetches);
    } catch {
      return undefined;
    }
  }, [layout, locals, fetches]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result & { request?: Request }>({
    ready: new Map(),
    error: undefined,
  });
  const retry = useCallback(() => {
    session.restart();
    session.invalidateFetch();
    setResult((previous) => ({
      ...previous,
      request: undefined,
      error: undefined,
      ready: new Map(
        [...previous.ready].filter(
          ([key, art]) =>
            key !== request?.boardKey && art[0].source !== "fetched",
        ),
      ),
    }));
    setAttempt((n) => n + 1);
  }, [session, request]);
  useEffect(() => session.dispose, [session]);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        try {
          const next = await session.render(request, signal);
          if (!signal.aborted) setResult({ ...next, request });
        } catch {
          if (!signal.aborted)
            setResult({
              ready: new Map(),
              request,
              error: "Could not render the dashboard. Try again.",
            });
        }
      },
      attempt === 0 ? 120 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, session, attempt]);
  const loading = Boolean(request && result.request !== request);
  return {
    files: request ? currentFiles(request, result.ready) : [],
    loading,
    error: !request
      ? "Check the layout settings and filenames."
      : loading
        ? undefined
        : result.error,
    retry,
  };
}
