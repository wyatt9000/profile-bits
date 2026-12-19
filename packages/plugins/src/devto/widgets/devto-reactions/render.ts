import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { reactionsViewModel } from "./view-model.js";
import { ReactionsWidget } from "./widget.js";

export async function buildReactionsCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = reactionsViewModel(input.payload);
  const node = await fromJsx(
    createElement(ReactionsWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderReactionsSvg(
  input: Parameters<typeof buildReactionsCard>[0],
): Promise<string> {
  return renderSvg(await buildReactionsCard(input));
}
