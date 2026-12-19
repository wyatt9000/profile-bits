import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { playerViewModel } from "./view-model.js";
import { PlayerWidget } from "./widget.js";

type PlayerCardInput = {
  payload: unknown;
  theme?: WidgetTheme;
};

export async function buildPlayerCard(input: PlayerCardInput): Promise<Node> {
  const model = playerViewModel(input.payload);
  const node = await fromJsx(
    createElement(PlayerWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderPlayerSvg(input: PlayerCardInput): Promise<string> {
  return renderSvg(await buildPlayerCard(input));
}
