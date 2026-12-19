import {
  Bar,
  Chip,
  Frame,
  Muted,
  Row,
  Stack,
  Text,
  Theme,
} from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { fitCardText } from "../../../card-text.js";

export const NO_LANGUAGE_DATA = "No language data";
const MAX_VISIBLE = 8;

export type LanguageRow = {
  name: string;
  pct: number;
};

function Column({
  rows,
  compact,
  gap,
}: {
  rows: readonly LanguageRow[];
  compact: boolean;
  gap: number;
}) {
  const width = compact ? 214 : 448;
  const size = compact ? 16 : rows.length > 2 ? 18 : 22;
  const nameWidth = compact ? 110 : 198;
  return (
    <div style={{ display: "flex", flexDirection: "column", width }}>
      <Stack gap={gap}>
        {rows.map(({ name, pct }) => (
          <Row key={name} gap={6}>
            <div role="note" aria-label={name} style={{ width: nameWidth }}>
              <Text size={size}>{fitCardText(name, nameWidth, size)}</Text>
            </div>
            <div style={{ width: compact ? 38 : 157 }}>
              <Bar pct={pct} />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                width: compact ? 54 : 81,
              }}
            >
              <Text size={size} weight={700}>{`${pct}%`}</Text>
            </div>
          </Row>
        ))}
      </Stack>
    </div>
  );
}

export function LanguagesWidget({
  rows,
  theme = "dark",
}: {
  rows: readonly LanguageRow[];
  theme?: WidgetTheme | undefined;
}) {
  const visible = rows.slice(0, MAX_VISIBLE);
  const more = rows.length - visible.length;
  const compact = visible.length > 4;
  const split = compact ? Math.ceil(visible.length / 2) : visible.length;
  const rowGap = split === 4 ? (compact ? 6 : 3) : 10;
  return (
    <Theme theme={theme}>
      <Frame>
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            padding: "10px 16px",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Row>
              <Text size={20} weight={700}>
                Languages
              </Text>
              <Chip>
                <Muted size={15}>by bytes</Muted>
              </Chip>
            </Row>
            {more ? (
              <Chip>
                <Text size={15}>{`+${more} more`}</Text>
              </Chip>
            ) : null}
          </div>
          {rows.length === 0 ? (
            <Muted size={17}>{NO_LANGUAGE_DATA}</Muted>
          ) : (
            <div style={{ display: "flex", alignItems: "flex-start", gap: 20 }}>
              <Column
                rows={visible.slice(0, split)}
                compact={compact}
                gap={rowGap}
              />
              {compact ? (
                <Column rows={visible.slice(split)} compact gap={rowGap} />
              ) : null}
            </div>
          )}
        </div>
      </Frame>
    </Theme>
  );
}
