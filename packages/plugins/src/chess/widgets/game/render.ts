import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { gameViewModel } from "./view-model.js";
import { GameWidget } from "./widget.js";

type GameCardInput = {
  payload: unknown;
  theme?: WidgetTheme;
};

export async function buildGameCard(input: GameCardInput): Promise<Node> {
  const model = gameViewModel(input.payload);
  const node = await fromJsx(
    createElement(GameWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderGameSvg(input: GameCardInput): Promise<string> {
  return renderSvg(await buildGameCard(input));
}
