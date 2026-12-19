import { waitWithSignal } from "../../integrations/src/transport.ts";

type Entry<T> = {
  result: Promise<T>;
  controller: AbortController;
  waiters: number;
  settled: boolean;
};

/** One cache per adapter/client, so credentials never enter a request key. */
export class RenderSnapshots<T> {
  private readonly entries = new Map<string, Entry<T>>();

  private readonly cacheFailures: boolean;
  constructor(options: { cacheFailures?: boolean } = {}) {
    this.cacheFailures = options.cacheFailures ?? false;
  }

  async get(
    key: string,
    signal: AbortSignal | undefined,
    load: (signal?: AbortSignal) => Promise<T>,
  ): Promise<T> {
    signal?.throwIfAborted();
    let entry = this.entries.get(key);
    if (!entry) {
      const controller = new AbortController();
      const result = Promise.resolve()
        .then(() => {
          controller.signal.throwIfAborted();
          return load(signal ? controller.signal : undefined);
        })
        .then(snapshot);
      const pending = { controller, result, waiters: 0, settled: false };
      this.entries.set(key, pending);
      result.then(
        () => {
          pending.settled = true;
        },
        () => {
          pending.settled = true;
          if (!this.cacheFailures && this.entries.get(key) === pending)
            this.entries.delete(key);
        },
      );
      entry = pending;
    }
    const current = entry;
    current.waiters++;
    try {
      return await waitWithSignal(() => current.result, signal);
    } finally {
      if (
        --current.waiters === 0 &&
        !current.settled &&
        this.entries.get(key) === current
      ) {
        this.entries.delete(key);
        current.controller.abort(signal?.reason);
      }
    }
  }
}

/** The provider owns its response. Freeze a private copy for all card readers. */
function snapshot<T>(payload: T): T {
  const copy = structuredClone(payload);
  const queue: unknown[] = [copy];
  while (queue.length) {
    const value = queue.pop();
    if (value === null || typeof value !== "object" || Object.isFrozen(value))
      continue;
    Object.freeze(value);
    for (const child of Object.values(value)) queue.push(child);
  }
  return copy;
}
