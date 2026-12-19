import {
  assertTakumiTree,
  fromJsx,
  renderSvg,
  type WidgetTheme,
} from "@profile-bits/renderer";
import { createElement } from "react";
import { profileViewModel } from "./view-model.js";
import { ProfileWidget } from "./widget.js";

export async function buildProfileCard(input: {
  payload: unknown;
  theme?: WidgetTheme;
}) {
  const model = profileViewModel(input.payload);
  const node = await fromJsx(
    createElement(ProfileWidget, {
      ...model,
      ...(input.theme === undefined ? {} : { theme: input.theme }),
    }),
  );
  assertTakumiTree(node);
  return node;
}

export async function renderProfileSvg(
  input: Parameters<typeof buildProfileCard>[0],
): Promise<string> {
  return renderSvg(await buildProfileCard(input));
}
