import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { heatmapViewModel } from "./view-model.js";
import { HeatmapWidget } from "./widget.js";

type HeatmapCardInput = {
  payload: unknown;
  theme?: WidgetTheme;
};

export async function buildHeatmapCard(input: HeatmapCardInput): Promise<Node> {
  const model = heatmapViewModel(input.payload);
  const node = await fromJsx(
    createElement(HeatmapWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderHeatmapSvg(
  input: HeatmapCardInput,
): Promise<string> {
  return renderSvg(await buildHeatmapCard(input));
}
