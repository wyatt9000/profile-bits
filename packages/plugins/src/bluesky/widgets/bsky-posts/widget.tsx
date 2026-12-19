import { Frame, Text, Theme, Timeline } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardList, CardPanel, moreLabel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import type { PostItem, PostsViewModel } from "./view-model.js";

export function PostsWidget({
  empty,
  title,
  items,
  theme = "dark",
}: PostsViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        <CardPanel
          heading={`Bluesky posts${moreLabel(items.length)}`}
          extra={
            items.length > 1 && items.every((item) => item.meta) ? (
              <Text>Likes</Text>
            ) : undefined
          }
        >
          <PostsBody empty={empty} title={title} items={items} />
        </CardPanel>
      </Frame>
    </Theme>
  );
}

function PostsBody({
  empty,
  title,
  items,
}: {
  empty: boolean;
  title: string;
  items: readonly PostItem[];
}) {
  if (empty || items.length === 0) {
    return <Text size={16}>{title}</Text>;
  }
  const only = items.length === 1 ? items[0] : undefined;
  if (only !== undefined) {
    return (
      <div
        role="note"
        aria-label={[only.title, only.time].filter(Boolean).join(" · ")}
      >
        <Timeline
          events={[
            timelineEvent({ ...only, title: fitCardText(only.title, 240, 14) }),
          ]}
        />
      </div>
    );
  }
  return <CardList items={items.map(listItem)} metaWidth={164} />;
}

function timelineEvent(item: PostItem): { label: string; time?: string } {
  if (item.time === undefined) {
    return { label: item.title };
  }
  return { label: item.title, time: item.time };
}

function listItem(item: PostItem): { title: string; meta?: string } {
  const meta = item.meta ?? item.time;
  if (meta === undefined) {
    return { title: item.title };
  }
  return { title: item.title, meta };
}
