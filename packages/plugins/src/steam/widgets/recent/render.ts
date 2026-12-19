import type { RecentOptions } from "@profile-bits/core";
import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { recentViewModel } from "./view-model.js";
import { RecentWidget } from "./widget.js";

type RecentCardInput = {
  payload: unknown;
  options?: Partial<RecentOptions>;
  theme?: WidgetTheme;
};

export async function buildRecentCard(input: RecentCardInput): Promise<Node> {
  const model = recentViewModel(input.payload, input.options);
  const node = await fromJsx(
    createElement(RecentWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderRecentSvg(input: RecentCardInput): Promise<string> {
  return renderSvg(await buildRecentCard(input));
}
