import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { redditKarmaViewModel } from "./view-model.js";
import { RedditKarmaWidget } from "./widget.js";

export async function buildRedditKarmaCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = redditKarmaViewModel(input.payload);
  const node = await fromJsx(
    createElement(RedditKarmaWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderRedditKarmaSvg(
  input: Parameters<typeof buildRedditKarmaCard>[0],
): Promise<string> {
  return renderSvg(await buildRedditKarmaCard(input));
}
