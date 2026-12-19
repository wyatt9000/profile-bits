import {
  Avatar,
  Chip,
  Divider,
  Frame,
  Row,
  Stack,
  Stat,
  Text,
  Theme,
} from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { fitCardText } from "../../../card-text.js";

export type StatsChip = {
  label: string;
  value: string;
};

export function StatsWidget({
  login,
  avatarUrl,
  chips,
  theme = "dark",
}: {
  login: string;
  avatarUrl?: string;
  chips: readonly StatsChip[];
  theme?: WidgetTheme;
}) {
  const dense = chips.length > 4;
  const columns = dense ? 4 : Math.max(1, chips.length);
  const rows = dense ? [chips.slice(0, 4), chips.slice(4)] : [chips];
  const titleSize = dense ? 18 : 23;
  return (
    <Theme theme={theme}>
      <Frame>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            padding: dense ? "8px 16px" : "14px 20px",
            height: "100%",
            justifyContent: "center",
          }}
        >
          <Stack gap={dense ? 4 : 11}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Row gap={10}>
                {avatarUrl ? (
                  <Avatar src={avatarUrl} size={dense ? 24 : 32} />
                ) : null}
                <div role="note" aria-label={login}>
                  <Text weight={700} size={titleSize}>
                    {fitCardText(login, 286, titleSize)}
                  </Text>
                </div>
              </Row>
              <Chip>
                <Text size={15}>GitHub</Text>
              </Chip>
            </div>
            <Divider />
            {rows.map((row) =>
              row[0] ? (
                <Row key={row[0].label} gap={4}>
                  {row.map((chip) => (
                    <div
                      key={chip.label}
                      style={{
                        display: "flex",
                        width: Math.floor(440 / columns) - 4,
                      }}
                    >
                      <Stat
                        label={chip.label}
                        value={chip.value}
                        labelSize={columns === 4 ? 14 : 17}
                        valueSize={dense ? 19 : columns === 4 ? 25 : 30}
                      />
                    </div>
                  ))}
                </Row>
              ) : (
                <Text key="empty" size={17}>
                  No metrics available
                </Text>
              ),
            )}
          </Stack>
        </div>
      </Frame>
    </Theme>
  );
}
