import { container, type Node, percentage, text } from "@profile-bits/renderer";
import {
  resolveTheme,
  THEME_REGISTRY,
  type ThemePalette,
} from "@profile-bits/themes";

export const NO_FEED_ITEMS = "No feed items";

/** Leftover `{ title, url, published_at }` is the feed widget reader. */
export type FeedItem = {
  readonly title: string;
  readonly url: string;
  readonly published_at: string | null;
};

export function readFeedItem(item: FeedItem): FeedItem {
  return Object.freeze({
    title: item.title,
    url: item.url,
    published_at: item.published_at,
  });
}

export function feedLines(items: readonly FeedItem[]): readonly string[] {
  if (items.length === 0) {
    return [NO_FEED_ITEMS];
  }
  return items.map((item) => item.title);
}

export function feedTemplate(
  items: readonly FeedItem[],
  theme: ThemePalette = resolveTheme("dark", THEME_REGISTRY),
): Node {
  const count = items.length;
  const compact = count > 6;
  const heading = container({
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      height: 23,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      paddingBottom: 4,
    },
    children: [
      text("RSS feed", {
        color: theme.text,
        fontFamily: theme.font,
        fontSize: 15,
        fontWeight: 700,
      }),
      text(`${count} ${count === 1 ? "article" : "articles"}`, {
        color: theme.muted,
        fontFamily: theme.font,
        fontSize: 11,
      }),
    ],
  });
  const rows = feedLines(items).map((line, index) =>
    container({
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        height: count === 0 ? 76 : compact ? 14 : 18,
      },
      children: [
        ...(count > 0
          ? [
              text(`${index + 1}.`, {
                color: theme.accent,
                fontFamily: theme.font,
                fontWeight: 600,
                fontSize: compact ? 10 : 11,
                width: 16,
                flexShrink: 0,
              }),
            ]
          : []),
        text(line, {
          color: count === 0 ? theme.muted : theme.text,
          fontFamily: theme.font,
          fontSize: count === 0 ? 14 : compact ? 11 : 13,
          flexGrow: 1,
          minWidth: 0,
          overflow: "hidden",
          whiteSpace: "nowrap",
          textOverflow: "ellipsis",
        }),
      ],
    }),
  );
  return container({
    style: {
      width: percentage(100),
      height: percentage(100),
      display: "flex",
      flexDirection: "column",
      padding: "10px 16px",
      backgroundColor: theme.card,
      color: theme.text,
      fontFamily: theme.font,
    },
    children: [
      heading,
      container({
        style: { display: "flex", flexDirection: "column", paddingTop: 5 },
        children: rows,
      }),
    ],
  });
}
