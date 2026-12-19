import {
  assertTakumiTree,
  fromJsx,
  type Node,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { nowPlayingViewModel } from "./view-model.js";
import { NowPlayingWidget } from "./widget.js";

type NowPlayingCardInput = {
  payload: unknown;
  theme?: WidgetTheme;
};

export async function buildNowPlayingCard(
  input: NowPlayingCardInput,
): Promise<Node> {
  const model = nowPlayingViewModel(input.payload);
  const node = await fromJsx(
    createElement(NowPlayingWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderNowPlayingSvg(
  input: NowPlayingCardInput,
): Promise<string> {
  return renderSvg(await buildNowPlayingCard(input));
}
