"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { type LocalDocument, MAX_PATH_LENGTH, mapField } from "./local-data";
import { createLocalReader } from "./local-reader";

export type { LocalDocument } from "./local-data";

export function JsonImport({
  value,
  onChange,
  expression,
  onMap,
}: {
  value: LocalDocument | undefined;
  onChange: (data: LocalDocument | undefined) => void;
  expression: string;
  onMap: (expression: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [reader] = useState(() => createLocalReader(setReady));
  useEffect(() => {
    reader.warm();
    return reader.dispose;
  }, [reader]);
  const mapped = useMemo(
    () => (value ? mapField(value.data, expression) : undefined),
    [expression, value],
  );

  function cancel() {
    reader.cancel();
    setReading(false);
  }
  function load(input: File | string) {
    setError("");
    setReading(true);
    if (value) onChange(undefined);
    if (typeof input !== "string") setDraft("");
    reader.read(input, (result) => {
      setReading(false);
      if ("error" in result) {
        setError(result.error);
        if (result.draft !== undefined) setDraft(result.draft);
      } else {
        setDraft("");
        onChange(result.document);
      }
    });
  }

  return (
    <div className="plum-json" data-slot="json-import">
      <p>JSON stays in this tab. Reconnect it when reopening a layout.</p>
      <label>
        Paste JSON
        <textarea
          rows={3}
          autoComplete="off"
          spellCheck={false}
          value={draft}
          placeholder='{"downloads": 42, "builds": 0}'
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => {
            cancel();
            setError("");
            setDraft(event.currentTarget.value);
          }}
        />
      </label>
      <button
        type="button"
        disabled={!draft.trim()}
        onClick={() => load(draft)}
      >
        Use JSON
      </button>
      <label>
        Choose JSON file
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) load(file);
          }}
        />
      </label>
      {reading ? (
        <button type="button" onClick={cancel}>
          Cancel import
        </button>
      ) : (
        <small>Up to 1 MiB{ready && " · Ready for offline import"}</small>
      )}
      {error ? (
        <p role="alert" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
      {value ? (
        <>
          <label>
            Choose field
            <select
              value={
                value.fields.some((field) => field.path === expression)
                  ? expression
                  : ""
              }
              onChange={(event) => onMap(event.currentTarget.value)}
            >
              <option value="" disabled>
                Select a field
              </option>
              {value.fields.map((field) => (
                <option key={field.path} value={field.path}>
                  {field.path} · {field.preview}
                </option>
              ))}
            </select>
          </label>
          {value.truncated ? (
            <small>Some fields are hidden. Enter a path to select them.</small>
          ) : null}
          <label>
            Field path
            <input
              value={expression}
              autoComplete="off"
              spellCheck={false}
              maxLength={MAX_PATH_LENGTH}
              aria-invalid={Boolean(mapped && "error" in mapped)}
              aria-describedby={`${id}-mapped`}
              onChange={(event) => onMap(event.currentTarget.value)}
            />
          </label>
          {mapped && "error" in mapped ? (
            <p role="alert" id={`${id}-mapped`}>
              {mapped.error}
            </p>
          ) : (
            <output id={`${id}-mapped`} style={{ overflowWrap: "anywhere" }}>
              Mapped value · {mapped?.preview}
            </output>
          )}
          <button
            type="button"
            onClick={() => {
              cancel();
              setDraft("");
              onChange(undefined);
            }}
          >
            Disconnect JSON
          </button>
        </>
      ) : null}
    </div>
  );
}
