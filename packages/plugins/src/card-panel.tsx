import { List, Text } from "@profile-bits/bits";
import type { ReactNode } from "react";
import { fitCardText } from "./card-text.js";

/** Keep content inside the 480 × 160 frame, with 448 px available for a row. */
export function CardPanel({
  heading,
  children,
  extra,
}: {
  heading?: string;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        justifyContent: "center",
        padding: "0 16px",
        gap: 6,
      }}
    >
      {heading ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text size={18} weight={700}>
            {heading}
          </Text>
          {extra}
        </div>
      ) : null}
      {children}
    </div>
  );
}

type Item = { title: string; meta?: string };

function listColumn(
  items: readonly Item[],
  width: number,
  metaWidth: number,
  gap: number,
) {
  const label = items
    .map(({ title, meta }) => [title, meta].filter(Boolean).join(" · "))
    .join(". ");
  return (
    <div role="note" aria-label={label} style={{ width, display: "flex" }}>
      <List
        gap={gap}
        items={items.map(({ title, meta }) => ({
          title: fitCardText(title, meta ? width - metaWidth - 10 : width, 14),
          ...(meta ? { meta: fitCardText(meta, metaWidth, 12) } : {}),
        }))}
      />
    </div>
  );
}

/** Dense selections keep provider order down the first column, then the second. */
export function CardList({
  items,
  metaWidth = 132,
  twoColumns = false,
}: {
  items: readonly Item[];
  metaWidth?: number;
  twoColumns?: boolean;
}) {
  if (twoColumns && items.length > 5) {
    return (
      <div style={{ display: "flex", gap: 20, width: 448 }}>
        {listColumn(items.slice(0, 4), 214, Math.min(metaWidth, 95), 5)}
        {listColumn(items.slice(4, 8), 214, Math.min(metaWidth, 95), 5)}
      </div>
    );
  }
  return listColumn(
    items.slice(0, 5),
    448,
    metaWidth,
    items.length >= 5 ? 3 : 6,
  );
}

export function moreLabel(count: number, limit = 5) {
  return count > limit ? ` +${count - limit} more` : "";
}
