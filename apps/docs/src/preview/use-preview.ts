"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { parse, serialize } from "./permalink";
import {
  containsGithubCredential,
  type DashboardMetric,
  isPreviewTheme,
  type PreviewFile,
  type PreviewProvenance,
  type PreviewRequest,
  type PreviewResponse,
} from "./types";

export const PREVIEW_DEBOUNCE_MS = 200;
export const PREVIEW_ENDPOINT = "/api/preview";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export const PREVIEW_FETCH_HEADERS = {
  Accept: "application/json",
  "Content-Type": "application/json",
} as const;

export type PreviewFetch = (
  input: string,
  init: RequestInit,
) => Promise<Pick<Response, "ok" | "status" | "json">>;

export type PreviewControllerHost = {
  fetch: PreviewFetch;
};

export type PreviewControllerListener = {
  onLoading?: (loading: boolean) => void;
  onResult?: (result: PreviewResponse, request: PreviewRequest) => void;
  onError?: (error: Error, body: PreviewRequest) => void;
};

export type PreviewController = {
  observe: (request: PreviewRequest, sample?: boolean) => void;
  generate: (request: PreviewRequest) => Promise<void>;
  dispose: () => void;
};

export type UsePreviewResult = {
  files: PreviewFile[];
  missing: readonly string[];
  provenance: PreviewProvenance | undefined;
  generatedAt: string | undefined;
  loading: boolean;
  settingsChanged: boolean;
  error: Error | undefined;
  generate: () => void;
  reducedMotion: boolean;
};

/** Bit isolator and demo widget auto-POST; stats/languages wait for Generate. */
export function isAutoPreviewScope(request: PreviewRequest): boolean {
  if (request.scope === "bit") {
    return true;
  }
  return request.widget === "demo";
}

export function prefersReducedMotion(
  media:
    | Pick<MediaQueryList, "matches">
    | null
    | undefined = lookupReducedMotion(),
): boolean {
  return media?.matches === true;
}

function lookupReducedMotion(): Pick<MediaQueryList, "matches"> | undefined {
  const host =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window
      : globalThis;
  if (typeof host.matchMedia !== "function") {
    return undefined;
  }
  return host.matchMedia(REDUCED_MOTION_QUERY);
}

function subscribeReducedMotion(onChange: () => void): () => void {
  const matchMedia =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia.bind(window)
      : globalThis.matchMedia?.bind(globalThis);
  if (typeof matchMedia !== "function") {
    return () => {};
  }
  const mq = matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener("change", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
  };
}

function getReducedMotionSnapshot(): boolean {
  return prefersReducedMotion();
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

/** Reconstruct the allowed request shape; display preferences never change it. */
export function toPreviewBody(
  request: PreviewRequest,
): PreviewRequest | undefined {
  if (!isPreviewTheme(request.theme)) return undefined;
  const body = parse(serialize(request));
  return isPreviewTheme(body.theme) ? body : undefined;
}

/** Permalink query for the picker state. Never includes tokens. Not still-coerced. */
export function previewPermalink(request: PreviewRequest): URLSearchParams {
  return serialize(request);
}

export async function postPreview(
  request: PreviewRequest,
  init: {
    fetch?: PreviewFetch;
    signal?: AbortSignal;
    dashboardMetrics?: readonly DashboardMetric[];
  } = {},
): Promise<PreviewResponse | undefined> {
  const fetchFn = init.fetch ?? globalThis.fetch.bind(globalThis);
  const body = toPreviewBody(request);
  if (body === undefined) {
    return undefined;
  }
  const metrics = init.dashboardMetrics;
  if (
    metrics &&
    (body.scope !== "widget" ||
      body.plugin !== "http" ||
      body.widget !== "json" ||
      !body.options.json?.url ||
      metrics.some(
        ({ path, label }) =>
          containsGithubCredential(path) || containsGithubCredential(label),
      ))
  )
    return undefined;
  const response = await fetchFn(PREVIEW_ENDPOINT, {
    method: "POST",
    headers: { ...PREVIEW_FETCH_HEADERS },
    credentials: "same-origin",
    body: JSON.stringify(
      metrics
        ? {
            ...body,
            dashboardMetrics: metrics.map(({ label, path, theme }) => ({
              label,
              path,
              theme,
            })),
          }
        : body,
    ),
    signal: init.signal,
  });
  if (!response.ok) {
    if (response.status === 503) {
      throw new Error("Preview is busy. Try again shortly.");
    }
    if (response.status === 408 || response.status === 504) {
      throw new Error("Preview timed out. Try again or select fewer widgets.");
    }
    throw new Error(`Preview request failed (${response.status})`);
  }
  return (await response.json()) as PreviewResponse;
}

/**
 * Debounce + POST controller. `observe` auto-fetches demo/bit after 200ms
 * when the theme is preview-ready; stats/languages require `generate`.
 * Incomplete custom themes skip the network. Never reads sessionStorage.
 */
export function createPreviewController(
  host: PreviewControllerHost,
  listener: PreviewControllerListener = {},
): PreviewController {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: AbortController | undefined;
  let generation = 0;

  function cancelTimer(): void {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  }

  function cancelInFlight(): void {
    abort?.abort();
    abort = undefined;
  }

  function dispose(): void {
    cancelTimer();
    cancelInFlight();
  }

  async function generate(request: PreviewRequest): Promise<void> {
    cancelTimer();
    cancelInFlight();
    const body = toPreviewBody(request);
    if (body === undefined) {
      listener.onLoading?.(false);
      return;
    }
    generation += 1;
    const id = generation;
    const controller = new AbortController();
    abort = controller;
    listener.onLoading?.(true);
    try {
      const result = await postPreview(request, {
        fetch: host.fetch,
        signal: controller.signal,
      });
      if (
        id === generation &&
        !controller.signal.aborted &&
        result !== undefined
      ) {
        listener.onResult?.(result, body);
      }
    } catch (cause) {
      if (
        id !== generation ||
        controller.signal.aborted ||
        isAbortError(cause)
      ) {
        return;
      }
      listener.onError?.(
        cause instanceof Error ? cause : new Error(String(cause)),
        body,
      );
    } finally {
      if (abort === controller) {
        abort = undefined;
        listener.onLoading?.(false);
      }
    }
  }

  function observe(request: PreviewRequest, sample = false): void {
    cancelTimer();
    if (abort !== undefined) {
      cancelInFlight();
      listener.onLoading?.(false);
    }
    if (
      !isAutoPreviewScope(request) &&
      !(sample && request.plugin === "github")
    ) {
      return;
    }
    if (!isPreviewTheme(request.theme)) {
      listener.onLoading?.(false);
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      void generate(request);
    }, PREVIEW_DEBOUNCE_MS);
  }

  return { observe, generate, dispose };
}

function isAbortError(cause: unknown): boolean {
  return (
    typeof cause === "object" &&
    cause != null &&
    "name" in cause &&
    (cause as { name: string }).name === "AbortError"
  );
}

export type PreviewSessionState = {
  result?: { request: string; response: PreviewResponse };
  failure?: { request: string; error: Error };
  loading: boolean;
};

export function createPreviewSession(
  host: PreviewControllerHost,
  update: (
    updater: (state: PreviewSessionState) => PreviewSessionState,
  ) => void,
): PreviewController {
  return createPreviewController(host, {
    onLoading: (loading) => {
      update((state) => ({
        ...state,
        loading,
        failure: loading ? undefined : state.failure,
      }));
    },
    onResult: (response, body) => {
      const request = JSON.stringify(body);
      update((state) => ({ ...state, result: { request, response } }));
    },
    onError: (error, body) => {
      const request = JSON.stringify(body);
      update((state) => ({
        ...state,
        failure: { request, error },
        result: state.result?.request === request ? undefined : state.result,
      }));
    },
  });
}

/**
 * Client preview hook. POSTs `/api/preview` with a PreviewRequest body.
 * Visitor tokens stay in sessionStorage — this hook never reads or sends them.
 */
export function usePreview(
  request: PreviewRequest,
  active = true,
  sample = false,
): UsePreviewResult {
  const [{ result, failure, loading }, setState] =
    useState<PreviewSessionState>({ loading: false });
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  const sessionRef = useRef<PreviewController | undefined>(undefined);

  useEffect(() => {
    const session = createPreviewSession(
      { fetch: globalThis.fetch.bind(globalThis) },
      setState,
    );
    sessionRef.current = session;
    return () => {
      session.dispose();
      sessionRef.current = undefined;
    };
  }, []);

  const requestKey = active
    ? JSON.stringify(toPreviewBody(request))
    : undefined;
  useEffect(() => {
    const session = sessionRef.current;
    if (requestKey === undefined) {
      session?.dispose();
      setState((state) =>
        state.loading ? { ...state, loading: false } : state,
      );
      return;
    }
    session?.observe(JSON.parse(requestKey) as PreviewRequest, sample);
  }, [requestKey, sample]);

  const generate = useCallback(() => {
    if (active) void sessionRef.current?.generate(request);
  }, [active, request]);

  const response =
    result?.request === requestKey ? result?.response : undefined;
  return {
    files: response?.files ?? [],
    missing: response?.missing ?? [],
    provenance: response?.provenance,
    generatedAt: response?.generatedAt,
    loading: requestKey !== undefined && loading,
    settingsChanged:
      requestKey !== undefined && result !== undefined && !response,
    error: failure?.request === requestKey ? failure?.error : undefined,
    generate,
    reducedMotion,
  };
}
