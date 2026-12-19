import type { StatsOptions } from "@profile-bits/core";
import {
  fromJsxResult,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { statsViewModel } from "./view-model.js";
import { StatsWidget } from "./widget.js";

export function buildStatsCard(input: {
  payload: unknown;
  options?: Partial<StatsOptions>;
  theme?: WidgetTheme;
  canContributions?: boolean;
}) {
  const model = statsViewModel(
    input.payload,
    input.options ?? {},
    input.canContributions === true,
  );
  return fromJsxResult(
    createElement(StatsWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
}

export async function renderStatsSvg(
  input: Parameters<typeof buildStatsCard>[0],
): Promise<string> {
  return renderSvg((await buildStatsCard(input)).node);
}
