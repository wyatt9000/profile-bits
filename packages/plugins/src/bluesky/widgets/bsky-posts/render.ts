import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { postsViewModel } from "./view-model.js";
import { PostsWidget } from "./widget.js";

export async function buildPostsCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = postsViewModel(input.payload);
  const node = await fromJsx(
    createElement(PostsWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderPostsSvg(
  input: Parameters<typeof buildPostsCard>[0],
): Promise<string> {
  return renderSvg(await buildPostsCard(input));
}
