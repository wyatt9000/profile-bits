import type { DemoOptions } from "@profile-bits/core";
import {
  fromJsxResult,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { DemoWidget } from "./widget.js";

const DEMO_MOTION_CSS = `@keyframes profile-bits-demo-pulse {
  from { opacity: 0.75; }
  to { opacity: 1; }
}`;

export async function buildDemoCard(input: {
  text: string;
  subtitle?: string;
  theme?: WidgetTheme;
  animate?: boolean;
}) {
  const result = await fromJsxResult(
    createElement(DemoWidget, {
      text: input.text,
      ...(input.subtitle === undefined ? {} : { subtitle: input.subtitle }),
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  if (!input.animate) {
    return result;
  }
  return {
    ...result,
    node: {
      ...result.node,
      style: {
        ...result.node.style,
        animation:
          "profile-bits-demo-pulse 400ms ease-in-out infinite alternate",
      },
    },
    stylesheets: [...result.stylesheets, DEMO_MOTION_CSS],
  };
}

export async function renderDemoSvg(input: {
  text: string;
  subtitle?: string;
  theme?: WidgetTheme;
}): Promise<string> {
  return renderSvg((await buildDemoCard(input)).node);
}

export function demoTextFromPayload(
  payload: unknown,
  options: Partial<DemoOptions> = {},
): { text: string; subtitle?: string } {
  if (options.text !== undefined && options.text !== "") {
    const next: { text: string; subtitle?: string } = { text: options.text };
    if (options.subtitle !== undefined) {
      next.subtitle = options.subtitle;
    }
    return next;
  }
  const record =
    payload != null && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : {};
  const demo =
    record.demo != null && typeof record.demo === "object"
      ? (record.demo as Record<string, unknown>)
      : record;
  const text =
    typeof demo.text === "string" && demo.text !== ""
      ? demo.text
      : "profile-bits";
  const subtitle =
    typeof demo.subtitle === "string" ? demo.subtitle : options.subtitle;
  const next: { text: string; subtitle?: string } = { text };
  if (subtitle !== undefined) {
    next.subtitle = subtitle;
  }
  return next;
}
