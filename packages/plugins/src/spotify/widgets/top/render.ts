import type { TopOptions } from "@profile-bits/core";
import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { topViewModel } from "./view-model.js";
import { TopWidget } from "./widget.js";

type TopCardInput = {
  payload: unknown;
  options?: Partial<TopOptions>;
  theme?: WidgetTheme;
};

export async function buildTopCard(input: TopCardInput): Promise<Node> {
  const model = topViewModel(input.payload, input.options);
  const node = await fromJsx(
    createElement(TopWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderTopSvg(input: TopCardInput): Promise<string> {
  return renderSvg(await buildTopCard(input));
}
