import {
  type ImportResult,
  MAX_IMPORT_BYTES,
  parseLocalDocument,
  READ_ERROR,
  SIZE_ERROR,
} from "./local-data";

export type ReadJob = { id: number; input?: File | string };
export type ReadResult = ImportResult & { id: number };

self.postMessage("ready");
let reader: FileReader | undefined;
self.onmessage = ({ data: { id, input } }: MessageEvent<ReadJob>) => {
  reader?.abort();
  reader = undefined;
  const reply = (result: ImportResult) =>
    self.postMessage({ id, ...result } satisfies ReadResult);
  if (input === undefined) return;
  if (typeof input === "string") return reply(parseLocalDocument(input));
  if (input.size > MAX_IMPORT_BYTES) return reply({ error: SIZE_ERROR });
  const file = new FileReader();
  reader = file;
  file.onloadend = () => {
    if (reader === file) reader = undefined;
  };
  file.onerror = () => reply({ error: READ_ERROR });
  file.onload = () => {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        file.result as ArrayBuffer,
      );
      reply(parseLocalDocument(text));
    } catch {
      reply({ error: READ_ERROR });
    }
  };
  file.readAsArrayBuffer(input);
};
