import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { solvedViewModel } from "./view-model.js";
import { SolvedWidget } from "./widget.js";

type SolvedCardInput = {
  payload: unknown;
  theme?: WidgetTheme;
};

export async function buildSolvedCard(input: SolvedCardInput): Promise<Node> {
  const model = solvedViewModel(input.payload);
  const node = await fromJsx(
    createElement(SolvedWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderSolvedSvg(input: SolvedCardInput): Promise<string> {
  return renderSvg(await buildSolvedCard(input));
}
