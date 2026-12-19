import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { ratingsViewModel } from "./view-model.js";
import { RatingsWidget } from "./widget.js";

type RatingsCardInput = {
  payload: unknown;
  theme?: WidgetTheme;
};

export async function buildRatingsCard(input: RatingsCardInput): Promise<Node> {
  const model = ratingsViewModel(input.payload);
  const node = await fromJsx(
    createElement(RatingsWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderRatingsSvg(
  input: RatingsCardInput,
): Promise<string> {
  return renderSvg(await buildRatingsCard(input));
}
