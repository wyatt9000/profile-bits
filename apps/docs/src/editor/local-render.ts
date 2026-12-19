import type { BrowserRenderRequest } from "@profile-bits/renderer/browser";
import type { RenderJob, WorkerReply } from "./local-render.worker";

type Pending = {
  request: BrowserRenderRequest;
  resolve: (bytes: Uint8Array<ArrayBuffer>) => void;
  reject: (cause: unknown) => void;
  detach: () => void;
};

/** One private worker per editor. Queue pairs and composites in submission
 * order. Cancellation removes queued work immediately and drops late results
 * from a synchronous WASM call without having to reload assets offline. */
export function createLocalRenderer() {
  const worker = new Worker(
    new URL("./local-render.worker.ts", import.meta.url),
    {
      type: "module",
    },
  );
  const pending = new Map<number, Pending>();
  const startup = Promise.withResolvers<void>();
  // A caller can render directly without separately awaiting ready().
  void startup.promise.catch(() => {});
  let stopped: Error | undefined;
  let memoryBytes = 0;
  let serial = 0;
  let active: number | undefined;
  let timeout = setTimeout(fail, 30_000);

  function stop(error: Error) {
    if (stopped) return;
    stopped = error;
    clearTimeout(timeout);
    worker.terminate();
    startup.reject(error);
    for (const job of pending.values()) {
      job.detach();
      job.reject(error);
    }
    pending.clear();
  }

  function fail() {
    stop(new Error("Local renderer unavailable. Reload and try again."));
  }

  function next() {
    if (!memoryBytes || stopped || active !== undefined) return;
    for (const [id, job] of pending) {
      try {
        worker.postMessage({ id, request: job.request } satisfies RenderJob);
        active = id;
        timeout = setTimeout(fail, 30_000);
        return;
      } catch {
        pending.delete(id);
        job.detach();
        job.reject(
          new Error("Could not send this card to the local renderer."),
        );
      }
    }
  }

  worker.onerror = (event) => {
    event.preventDefault();
    fail();
  };
  worker.onmessageerror = fail;
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    if (stopped || data.kind === "failed") return fail();
    clearTimeout(timeout);
    memoryBytes = data.memoryBytes;
    if (data.kind === "ready") {
      startup.resolve();
    } else {
      if (data.id !== active) return fail();
      active = undefined;
      const job = pending.get(data.id);
      pending.delete(data.id);
      job?.detach();
      if (data.bytes) job?.resolve(data.bytes);
      else job?.reject(new Error("Could not render this card locally."));
    }
    next();
  };

  return {
    ready: () => (stopped ? Promise.reject(stopped) : startup.promise),
    get memoryBytes() {
      return memoryBytes;
    },
    render(request: BrowserRenderRequest, signal?: AbortSignal) {
      return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
        if (stopped) return reject(stopped);
        signal?.throwIfAborted();
        const id = ++serial;
        const abort = () => {
          pending.delete(id);
          reject(signal?.reason);
        };
        signal?.addEventListener("abort", abort, { once: true });
        pending.set(id, {
          request,
          resolve,
          reject,
          detach: () => signal?.removeEventListener("abort", abort),
        });
        next();
      });
    },
    dispose: () => stop(new DOMException("Editor closed", "AbortError")),
  };
}

export type LocalRenderer = ReturnType<typeof createLocalRenderer>;
