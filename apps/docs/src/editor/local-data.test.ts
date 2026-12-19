import { afterEach, expect, it, vi } from "vitest";
import {
  isFieldPath,
  MAX_IMPORT_BYTES,
  mapField,
  parseLocalDocument,
  SIZE_ERROR,
} from "./local-data";
import { createLocalReader } from "./local-reader";

afterEach(() => vi.unstubAllGlobals());

it("maps the chosen field, including quoted names and nested arrays, without confusing missing and null", () => {
  const input = {
    stats: [{ count: 0, active: false, "extra space": null }],
    url: "https://never.invalid/private",
  };
  const result = parseLocalDocument(JSON.stringify(input));
  if ("error" in result) throw new Error(result.error);
  const { document } = result;
  expect(document.fields.map((f) => f.path)).toEqual([
    "stats[0].count",
    "stats[0].active",
    'stats[0]."extra space"',
    "url",
  ]);
  for (const { path, preview } of document.fields) {
    expect(mapField(input, path)).toMatchObject({ preview, empty: false });
  }
  expect(mapField(input, "stats[0].count")).toMatchObject({ value: 0 });
  expect(mapField(input, "stats[0].active")).toMatchObject({ value: false });
  expect(mapField(input, 'stats[0]."extra space"')).toMatchObject({
    value: null,
    preview: "null",
  });
  expect(mapField(input, "stats[1]")).toMatchObject({
    error: expect.stringContaining("not found"),
  });
  expect(mapField(null, "@")).toMatchObject({ value: null, empty: false });
  expect(mapField([false], "[0]")).toMatchObject({ value: false });
});

it("limits untrusted input, previews and selectors and reports locations without revealing the invalid content", () => {
  const draft = '{"private":\n"PRIVATE_MARKER",}';
  const bad = parseLocalDocument(draft);
  expect(bad).toEqual({
    error: expect.stringMatching(/line 2, column/),
    draft,
  });
  if ("error" in bad) expect(bad.error).not.toContain("PRIVATE_MARKER");
  expect(parseLocalDocument("é".repeat(MAX_IMPORT_BYTES / 2 + 1))).toEqual({
    error: SIZE_ERROR,
  });
  expect(
    parseLocalDocument(`${"[".repeat(50)}0${"]".repeat(50)}`),
  ).toHaveProperty("error");
  expect(parseLocalDocument("1e900")).toHaveProperty("error");
  expect(
    parseLocalDocument(JSON.stringify(Array(50_001).fill(1))),
  ).toHaveProperty("error");
  const many = parseLocalDocument(JSON.stringify(Array(101).fill("test")));
  expect(many).toMatchObject({ document: { truncated: true } });
  if ("document" in many) expect(many.document.fields).toHaveLength(100);
  for (const selector of [
    ".oops",
    "[",
    "a*",
    "a[].b",
    "reverse(@)",
    "a".repeat(257),
  ]) {
    expect(isFieldPath(selector)).toBe(false);
    expect(mapField({}, selector)).toHaveProperty("error");
  }
});

it("discards late reads and cancels the old reader before replacing a file", () => {
  const workers: TestWorker[] = [];
  class TestWorker {
    postMessage = vi.fn();
    terminate = vi.fn();
    onmessage = vi.fn();
    constructor() {
      workers.push(this);
    }
  }
  vi.stubGlobal("Worker", TestWorker);
  const reader = createLocalReader();
  const receive = vi.fn();
  reader.read(new File(["1"], "private.json"), receive);
  const [worker] = workers;
  reader.read("0", receive);
  expect(worker.postMessage).toHaveBeenNthCalledWith(2, { id: 1 });
  worker.onmessage({ data: { id: 1, document: { data: 1 } } });
  expect(receive).not.toHaveBeenCalled();
  worker.onmessage({ data: { id: 2, document: { data: 0 } } });
  expect(receive).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ document: { data: 0 } }),
  );
  reader.read("3", receive);
  reader.cancel();
  worker.onmessage({ data: { id: 3, document: { data: 3 } } });
  expect(receive).toHaveBeenCalledTimes(1);
  reader.dispose();
  expect(worker.terminate).toHaveBeenCalledOnce();
});
