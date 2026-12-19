import {
  compile,
  type ExpressionNode,
  search,
} from "@jmespath-community/jmespath";

export class JsonJmesError extends Error {
  override readonly name = "JsonJmesError";

  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
  }
}

/** Widget-side JMESPath. MUST NOT run in the http client. */
export function searchJson(data: unknown, expression: string): unknown {
  try {
    return search(data as never, expression);
  } catch (cause: unknown) {
    const message = cause instanceof Error ? cause.message : "invalid jmespath";
    throw new JsonJmesError(message, { cause });
  }
}

// JMESPath returns null for both an absent field and an explicit JSON null.
// Verify a null selection against its own path without touching the cached dump.
function selection(
  node: ExpressionNode,
  value: unknown,
  root: unknown,
): unknown {
  switch (node.type) {
    case "Root":
      return root;
    case "Identity":
    case "Current":
      return value;
    case "Literal":
      return node.value;
    case "Index":
      return Array.isArray(value) ? value.at(node.value) : undefined;
    case "Field":
      return value !== null &&
        typeof value === "object" &&
        Object.hasOwn(value, node.name)
        ? (value as Record<string, unknown>)[node.name]
        : undefined;
    case "IndexExpression":
    case "Subexpression":
    case "Pipe":
      return selection(node.right, selection(node.left, value, root), root);
    default:
      return undefined;
  }
}

export function isExplicitNull(payload: unknown, expression: string): boolean {
  return selection(compile(expression), payload, payload) === null;
}

export function isEmptyJsonResult(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (value === "") {
    return true;
  }
  if (Array.isArray(value) && value.length === 0) {
    return true;
  }
  if (
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0
  ) {
    return true;
  }
  return false;
}

export const JSON_KEY_MAX_CHARS = 16;
export const JSON_VALUE_MAX_CHARS = 48;
export const JSON_MAX_OBJECT_ROWS = 3;

export function truncateLabel(value: string, max: number): string {
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max - 1)}…`;
}

export function formatJsonRows(value: unknown): readonly string[] {
  if (typeof value === "object" && value != null && !Array.isArray(value)) {
    const entries = Object.entries(value as Record<string, unknown>).slice(
      0,
      JSON_MAX_OBJECT_ROWS,
    );
    return entries.map(
      ([key, entry]) =>
        `${truncateLabel(key, JSON_KEY_MAX_CHARS)}  ${truncateLabel(stringifyJsonValue(entry), JSON_VALUE_MAX_CHARS)}`,
    );
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, JSON_MAX_OBJECT_ROWS)
      .map((entry) =>
        truncateLabel(stringifyJsonValue(entry), JSON_VALUE_MAX_CHARS),
      );
  }
  return [truncateLabel(stringifyJsonValue(value), JSON_VALUE_MAX_CHARS)];
}

function stringifyJsonValue(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (value === null) {
    return "null";
  }
  try {
    return JSON.stringify(value) ?? "";
  } catch {
    return "";
  }
}
