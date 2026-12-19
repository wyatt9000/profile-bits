import {
  type ImportResult,
  MAX_IMPORT_BYTES,
  READ_ERROR,
  SIZE_ERROR,
} from "./local-data";
import type { ReadJob, ReadResult } from "./local-data.worker";

/** Keep the worker warm so replacing an import still works offline. */
export function createLocalReader(onReady?: (ready: boolean) => void) {
  let worker: Worker | undefined;
  let serial = 0;
  let active:
    | {
        id: number;
        callback: (value: ImportResult) => void;
        timer: ReturnType<typeof setTimeout>;
      }
    | undefined;

  function finish(result: ImportResult) {
    const job = active;
    if (!job) return;
    active = undefined;
    clearTimeout(job.timer);
    job.callback(result);
  }
  function fail() {
    onReady?.(false);
    worker?.terminate();
    worker = undefined;
    finish({ error: READ_ERROR });
  }
  function connect() {
    if (worker) return worker;
    const client = new Worker(
      new URL("./local-data.worker.ts", import.meta.url),
      { type: "module" },
    );
    client.onmessage = ({ data }: MessageEvent<ReadResult | "ready">) => {
      if (worker !== client) return;
      if (data === "ready") return onReady?.(true);
      if (active?.id === data.id) finish(data);
    };
    client.onerror = (event) => {
      event.preventDefault();
      if (worker === client) fail();
    };
    client.onmessageerror = fail;
    worker = client;
    return client;
  }
  function cancel() {
    if (!active) return;
    clearTimeout(active.timer);
    worker?.postMessage({ id: active.id } satisfies ReadJob);
    active = undefined;
  }

  return {
    warm() {
      try {
        connect();
      } catch {
        fail();
      }
    },
    read(input: File | string, callback: (value: ImportResult) => void) {
      cancel();
      if (
        (typeof input === "string" ? input.length : input.size) >
        MAX_IMPORT_BYTES
      ) {
        callback({ error: SIZE_ERROR });
        return;
      }
      const id = ++serial;
      active = { id, callback, timer: setTimeout(fail, 10_000) };
      try {
        connect().postMessage({ id, input } satisfies ReadJob);
      } catch {
        fail();
      }
    },
    cancel,
    dispose() {
      cancel();
      worker?.terminate();
      worker = undefined;
    },
  };
}
