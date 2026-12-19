import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { storiesViewModel } from "./view-model.js";
import { StoriesWidget } from "./widget.js";

export async function buildStoriesCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = storiesViewModel(input.payload);
  const node = await fromJsx(
    createElement(StoriesWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderStoriesSvg(
  input: Parameters<typeof buildStoriesCard>[0],
): Promise<string> {
  return renderSvg(await buildStoriesCard(input));
}
