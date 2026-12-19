import { Frame, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardList, CardPanel, moreLabel } from "../../../card-panel.js";
import type { ArticlesViewModel } from "./view-model.js";

export function ArticlesWidget({
  empty,
  title,
  items,
  theme = "dark",
}: ArticlesViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        {empty || items.length === 0 ? (
          <Text size={16}>{title}</Text>
        ) : (
          <CardPanel
            heading={`DEV articles${moreLabel(items.length)}`}
            extra={<Text>Reactions</Text>}
          >
            <CardList items={items} metaWidth={70} />
          </CardPanel>
        )}
      </Frame>
    </Theme>
  );
}
