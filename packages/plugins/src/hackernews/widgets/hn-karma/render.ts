import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { karmaViewModel } from "./view-model.js";
import { KarmaWidget } from "./widget.js";

export async function buildKarmaCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = karmaViewModel(input.payload);
  const node = await fromJsx(
    createElement(KarmaWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderKarmaSvg(
  input: Parameters<typeof buildKarmaCard>[0],
): Promise<string> {
  return renderSvg(await buildKarmaCard(input));
}
