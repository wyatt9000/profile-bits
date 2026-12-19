import {
  type BrowserRenderRequest,
  createBrowserRenderer,
} from "@profile-bits/renderer/browser";

export type RenderJob = { id: number; request: BrowserRenderRequest };
export type WorkerReply =
  | { kind: "ready"; memoryBytes: number }
  | { kind: "failed" }
  | {
      kind: "rendered";
      id: number;
      memoryBytes: number;
      bytes?: Uint8Array<ArrayBuffer>;
    };

function reply(message: WorkerReply, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer });
}

async function start() {
  const renderer = await createBrowserRenderer();
  self.onmessage = async ({
    data: { id, request },
  }: MessageEvent<RenderJob>) => {
    try {
      const bytes = await renderer.render(request);
      reply(
        { kind: "rendered", id, bytes, memoryBytes: renderer.memoryBytes },
        [bytes.buffer],
      );
    } catch {
      // A backend exception may include local values. Only return the job ID.
      reply({ kind: "rendered", id, memoryBytes: renderer.memoryBytes });
    }
  };
  reply({ kind: "ready", memoryBytes: renderer.memoryBytes });
}

void start().catch(() => reply({ kind: "failed" }));
