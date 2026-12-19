import { Frame, Quote, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardList, CardPanel, moreLabel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import type { StoriesViewModel } from "./view-model.js";

export function StoriesWidget({
  empty,
  title,
  items,
  theme = "dark",
}: StoriesViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        <CardPanel
          heading={`Hacker News stories${moreLabel(items.length)}`}
          extra={
            items.some((item) => item.meta) ? <Text>Points</Text> : undefined
          }
        >
          <StoriesBody empty={empty} title={title} items={items} />
        </CardPanel>
      </Frame>
    </Theme>
  );
}

function StoriesBody({
  empty,
  title,
  items,
}: {
  empty: boolean;
  title: string;
  items: readonly { title: string; meta?: string }[];
}) {
  if (empty || items.length === 0) {
    return <Text size={16}>{title}</Text>;
  }
  const only = items.length === 1 ? items[0] : undefined;
  if (only !== undefined) {
    return (
      <div
        role="note"
        aria-label={[only.title, only.meta].filter(Boolean).join(" · ")}
      >
        <Quote
          text={fitCardText(only.title, 416, 14)}
          {...(only.meta === undefined ? {} : { attribution: only.meta })}
        />
      </div>
    );
  }
  return <CardList items={items} metaWidth={72} />;
}
