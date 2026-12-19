import type { Node } from "@profile-bits/renderer";
import {
  resolveTheme,
  THEME_REGISTRY,
  type ThemePalette,
} from "@profile-bits/themes";
import { boundedCardText } from "../../../card-text.js";
import { formatJsonRows } from "./jmes.js";

export const NO_JSON_DATA = "No data";

export function jsonHostnameLabel(url: string | undefined): string {
  if (url == null || url.trim() === "") {
    return "JSON";
  }
  try {
    const hostname = new URL(url).hostname;
    return hostname === "" ? "JSON" : hostname;
  } catch {
    return "JSON";
  }
}

/** Pure nodes let the browser worker use the same card without Node font I/O. */
export function jsonTemplate(input: {
  value: unknown;
  empty: boolean;
  url?: string;
  label?: string;
  theme?: ThemePalette;
}): Node {
  const theme = input.theme ?? resolveTheme("dark", THEME_REGISTRY);
  const { value, empty } = input;
  const fields =
    value !== null && typeof value === "object" ? Object.keys(value) : [];
  const single =
    !empty && !Array.isArray(value) && fields.length === 1
      ? fields[0]
      : undefined;
  const scalar = single ? (value as Record<string, unknown>)[single] : value;
  const prominent =
    !empty &&
    (typeof scalar === "number" ||
      typeof scalar === "boolean" ||
      (typeof scalar === "string" && scalar.length <= 22));
  const rows = empty
    ? [NO_JSON_DATA]
    : prominent
      ? [String(scalar)]
      : formatJsonRows(value);
  const remainder = Math.max(0, fields.length - rows.length);
  const heading =
    input.label ||
    (prominent ? single : undefined) ||
    jsonHostnameLabel(input.url);
  const children: Node[] = [
    {
      type: "text",
      text: boundedCardText(heading, 30),
      style: { color: theme.muted, fontSize: 16, fontWeight: 600 },
    },
    ...rows.map(
      (line): Node => ({
        type: "text",
        text: boundedCardText(line, prominent ? 22 : 42),
        style: {
          color: empty ? theme.muted : theme.text,
          fontSize: prominent ? (line.length <= 10 ? 42 : 22) : 16,
          fontWeight: prominent ? 700 : 500,
        },
      }),
    ),
  ];
  if (remainder)
    children.push({
      type: "text",
      text: `+ ${remainder} more`,
      style: { fontSize: 14, color: theme.muted },
    });
  return {
    type: "container",
    style: {
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      gap: 4,
      paddingLeft: 22,
      paddingRight: 16,
      backgroundColor: theme.card,
      borderLeftWidth: 6,
      borderLeftColor: theme.accent,
      color: theme.text,
      fontFamily: theme.font,
    },
    children,
  };
}
