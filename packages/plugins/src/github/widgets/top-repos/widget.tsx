import { Empty, Frame, Stack, Theme } from "@profile-bits/bits";
import type { TopReposOptions } from "@profile-bits/core";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardList, CardPanel, moreLabel } from "../../../card-panel.js";

export const NO_REPOSITORIES = "No repositories";
const NO_PINNED_REPOSITORIES = "No pinned repositories";

export type TopReposItem = {
  title: string;
  meta: string;
};

export function TopReposWidget({
  items,
  empty = false,
  source = "stars",
  theme = "dark",
}: {
  items: readonly TopReposItem[];
  empty?: boolean;
  source?: TopReposOptions["source"];
  theme?: WidgetTheme;
}) {
  const pinned = source === "pinned";
  return (
    <Theme theme={theme}>
      <Frame>
        <CardPanel
          heading={
            (pinned ? "Pinned repositories" : "Top repos") +
            moreLabel(items.length, pinned ? 5 : 8)
          }
        >
          {empty || items.length === 0 ? (
            <Empty>{pinned ? NO_PINNED_REPOSITORIES : NO_REPOSITORIES}</Empty>
          ) : (
            <Stack>
              <CardList
                items={items}
                metaWidth={pinned ? 232 : 75}
                twoColumns={!pinned}
              />
            </Stack>
          )}
        </CardPanel>
      </Frame>
    </Theme>
  );
}
