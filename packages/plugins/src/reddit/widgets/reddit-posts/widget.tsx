import { Frame, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardList, CardPanel } from "../../../card-panel.js";
import type { PostsViewModel } from "./view-model.js";

export function RedditPostsWidget({
  empty,
  title,
  items,
  theme = "dark",
}: PostsViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        {empty ? (
          <Text size={16}>{title}</Text>
        ) : (
          <CardPanel
            heading="Reddit posts"
            extra={<Text>Community · score</Text>}
          >
            <CardList items={items} metaWidth={184} />
          </CardPanel>
        )}
      </Frame>
    </Theme>
  );
}
