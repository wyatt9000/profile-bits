import {
  isEmptyJsonResult,
  isExplicitNull,
  searchJson,
} from "../../../../packages/plugins/src/http/widgets/json/jmes";

export const MAX_IMPORT_BYTES = 1024 * 1024;
const MAX_FIELDS = 100;
export const MAX_PATH_LENGTH = 256;
const samples: Record<string, number | boolean> = {
  downloads: 1462,
  builds: 38,
  value: 42,
  active: false,
  visits: 0,
};
// One source can serve every card in a 32-card dashboard. Keep the familiar
// sample fields first and give each additional field its own name and value.
for (let n = Object.keys(samples).length + 1; n <= 32; n++) {
  samples[`metric${n}`] = n;
}
export const SAMPLE_METRICS = Object.freeze(samples);

export type LocalDocument = {
  data: unknown;
  fields: { path: string; preview: string }[];
  truncated: boolean;
};
export type ImportResult =
  | { document: LocalDocument }
  | { error: string; draft?: string };
export const SIZE_ERROR = "Choose a JSON file or paste up to 1 MiB of text.";
export const READ_ERROR =
  "Could not read this JSON. Check UTF-8 encoding and try again.";

// Only field and index selections run on the UI thread. Do not evaluate
// projections or functions supplied by an untrusted layout against local data.
export function isFieldPath(path: string): boolean {
  if (!path || path.length > MAX_PATH_LENGTH || path.startsWith("."))
    return false;
  const part =
    /(?:^|\.)(?:[A-Za-z_][A-Za-z0-9_]*|"(?:[^"\\]|\\.)*"|@)|\[-?\d+\]/gy;
  while (part.lastIndex < path.length) {
    if (!part.test(path)) return false;
  }
  try {
    // A quoted key can be balanced but still contain an invalid escape.
    searchJson(null, path);
    return true;
  } catch {
    return false;
  }
}

function previewValue(value: unknown): string {
  const raw = JSON.stringify(value);
  return raw.length <= 100 ? raw : `${raw.slice(0, 99)}…`;
}

export function mapField(data: unknown, expression: string) {
  const path = expression.trim();
  const invalid = {
    error: "Use a field path like stats.views or rows[0].count.",
  };
  if (!isFieldPath(path)) return invalid;
  try {
    const value = searchJson(data, path);
    if (value === undefined || (value === null && !isExplicitNull(data, path)))
      return {
        error: "Field not found. Choose another field or correct its path.",
      };
    return {
      value,
      empty: value !== null && isEmptyJsonResult(value),
      preview: previewValue(value),
    };
  } catch {
    return invalid;
  }
}

function fieldName(key: string) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : JSON.stringify(key);
}

/** Executed in the reader worker. Never include engine diagnostics, which may
 * quote a private value, in a visible error or a log. */
export function parseLocalDocument(text: string): ImportResult {
  if (
    text.length > MAX_IMPORT_BYTES ||
    new TextEncoder().encode(text).length > MAX_IMPORT_BYTES
  )
    return { error: SIZE_ERROR };
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    const position =
      cause instanceof Error ? /position (\d+)/.exec(cause.message) : undefined;
    const lines = text
      .slice(0, position ? Number(position[1]) : text.length)
      .split("\n");
    return {
      error: `Invalid JSON near line ${lines.length}, column ${(lines.at(-1)?.length ?? 0) + 1}. Check quotes and commas.`,
      draft: text,
    };
  }
  const fields: LocalDocument["fields"] = [];
  let truncated = false;
  let count = 0;
  function visit(value: unknown, path: string, depth: number): boolean {
    if (
      ++count > 50_000 ||
      depth > 48 ||
      (typeof value === "number" && !Number.isFinite(value))
    )
      return false;
    const keys =
      value !== null && typeof value === "object" ? Object.keys(value) : [];
    if (!keys.length) {
      if (fields.length === MAX_FIELDS || path.length > MAX_PATH_LENGTH)
        truncated = true;
      else fields.push({ path: path || "@", preview: previewValue(value) });
    }
    for (const key of keys) {
      const child = Array.isArray(value)
        ? `[${key}]`
        : `${path ? "." : ""}${fieldName(key)}`;
      if (
        !visit((value as Record<string, unknown>)[key], path + child, depth + 1)
      )
        return false;
    }
    return true;
  }
  if (!visit(data, "", 0))
    return {
      error:
        "Use finite numbers, up to 50,000 values and 48 levels of nesting.",
      draft: text,
    };
  return { document: { data, fields, truncated } };
}
