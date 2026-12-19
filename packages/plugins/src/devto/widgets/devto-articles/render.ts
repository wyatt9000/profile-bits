import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { articlesViewModel } from "./view-model.js";
import { ArticlesWidget } from "./widget.js";

export async function buildArticlesCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = articlesViewModel(input.payload);
  const node = await fromJsx(
    createElement(ArticlesWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderArticlesSvg(
  input: Parameters<typeof buildArticlesCard>[0],
): Promise<string> {
  return renderSvg(await buildArticlesCard(input));
}
