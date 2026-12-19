import {
  Avatar,
  Chip,
  Divider,
  Frame,
  Muted,
  Row,
  Stack,
  Stat,
  Text,
  Theme,
} from "@profile-bits/bits";
import { resolveWidgetTheme, type WidgetTheme } from "@profile-bits/renderer";
import { fitCardText } from "../../../card-text.js";

export const NO_REPO_DATA = "No repo data";

export type RepoChip = {
  label: string;
  value: string;
};

const CONTENT_WIDTH = 448;

function MetricRow({
  chips,
  columns,
  dense,
}: {
  chips: readonly RepoChip[];
  columns: number;
  dense: boolean;
}) {
  const width = Math.floor((CONTENT_WIDTH - (columns - 1) * 8) / columns);
  const valueSize = dense ? 18 : columns === 4 ? 19 : 22;
  return (
    <Row>
      {chips.map(({ label, value }) => (
        <div
          key={label}
          role="note"
          aria-label={`${label} ${value}`}
          style={{ width }}
        >
          <Stat
            label={label}
            value={fitCardText(value, width, valueSize)}
            labelSize={dense ? 14 : 15}
            valueSize={valueSize}
          />
        </div>
      ))}
    </Row>
  );
}

function titleFor(fullName: string, width: number, size: number) {
  const slash = fullName.indexOf("/");
  if (slash === -1) return fitCardText(fullName, width, size);
  // Keep the repository visible even when the owner alone would fill the line.
  const owner = fitCardText(fullName.slice(0, slash), width / 2, size);
  return fitCardText(owner + fullName.slice(slash), width, size);
}

export function RepoWidget({
  fullName,
  avatarUrl,
  description,
  topics,
  chips,
  empty = false,
  theme = "dark",
}: {
  fullName: string;
  avatarUrl?: string;
  description?: string;
  topics?: readonly string[];
  chips: readonly RepoChip[];
  empty?: boolean;
  theme?: WidgetTheme | undefined;
}) {
  const dense = chips.length > 4;
  const columns = dense ? 3 : chips.length;
  const titleSize = dense ? 20 : 23;
  const contextSize = dense ? 14 : 16;
  const avatarSize = dense ? 26 : 32;
  const showTopics = topics?.length && (!dense || !description);
  const sparse = !description && !showTopics && !dense;
  const palette = resolveWidgetTheme(theme);
  return (
    <Theme theme={theme}>
      <Frame>
        <div
          style={{
            width: "100%",
            height: "100%",
            padding: dense ? "6px 16px" : "10px 16px",
            display: "flex",
            flexDirection: "column",
            justifyContent:
              !empty && chips.length && !sparse ? "space-between" : "center",
            gap: sparse ? 14 : 0,
          }}
        >
          {empty ? (
            <Muted size={17}>{NO_REPO_DATA}</Muted>
          ) : (
            <Stack gap={dense ? 1 : 3}>
              <Row gap={10}>
                {avatarUrl ? (
                  <div
                    aria-hidden="true"
                    style={{
                      width: avatarSize,
                      height: avatarSize,
                      display: "flex",
                      position: "relative",
                      justifyContent: "center",
                      alignItems: "center",
                      backgroundColor: palette.card,
                      borderRadius: avatarSize / 2,
                    }}
                  >
                    <Text size={16}>
                      {fullName.match(/^[a-z0-9]/i)?.[0].toUpperCase() ?? "…"}
                    </Text>
                    <div style={{ position: "absolute", left: 0, top: 0 }}>
                      <Avatar src={avatarUrl} size={avatarSize} />
                    </div>
                  </div>
                ) : null}
                <div role="note" aria-label={fullName}>
                  <Text size={titleSize} weight={700}>
                    {titleFor(
                      fullName,
                      CONTENT_WIDTH - (avatarUrl ? avatarSize + 10 : 0),
                      titleSize,
                    )}
                  </Text>
                </div>
              </Row>
              {description ? (
                <div role="note" aria-label={description}>
                  <Muted size={contextSize}>
                    {fitCardText(description, CONTENT_WIDTH, contextSize)}
                  </Muted>
                </div>
              ) : null}
              {showTopics ? (
                <Row gap={6}>
                  {topics.map((topic) => (
                    <div key={topic} role="note" aria-label={topic}>
                      <Chip>
                        <Text size={13}>
                          {fitCardText(
                            topic,
                            Math.floor(CONTENT_WIDTH / topics.length) - 24,
                            13,
                          )}
                        </Text>
                      </Chip>
                    </div>
                  ))}
                </Row>
              ) : null}
            </Stack>
          )}
          {!empty && chips.length > 0 ? (
            <Stack gap={dense ? 2 : 6}>
              <Divider />
              <MetricRow
                chips={chips.slice(0, columns)}
                columns={columns}
                dense={dense}
              />
              {dense ? (
                <MetricRow
                  chips={chips.slice(columns)}
                  columns={columns}
                  dense
                />
              ) : null}
            </Stack>
          ) : null}
        </div>
      </Frame>
    </Theme>
  );
}
