import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { redditPostsViewModel } from "./view-model.js";
import { RedditPostsWidget } from "./widget.js";

export async function buildRedditPostsCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = redditPostsViewModel(input.payload);
  const node = await fromJsx(
    createElement(RedditPostsWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderRedditPostsSvg(
  input: Parameters<typeof buildRedditPostsCard>[0],
): Promise<string> {
  return renderSvg(await buildRedditPostsCard(input));
}
