import {
  Chip,
  Empty,
  Frame,
  Heatmap,
  Row,
  Stack,
  Stat,
  Text,
  Theme,
} from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { fitCardText } from "../../../card-text.js";

export const NO_CONTRIBUTION_DATA = "No contribution data";
export const CONTRIBUTIONS_CELL_SIZE = 6;
export const CONTRIBUTIONS_CELL_GAP = 2;

export type ContributionsChip = {
  label: string;
  value: string;
};

export type ContributionsHeatmapDay = {
  date?: string;
  count: number;
  weekday?: number;
};

export type ContributionsHeatmapWeek = {
  days: readonly ContributionsHeatmapDay[];
};

export function ContributionsWidget({
  login,
  chips,
  weeks,
  empty = false,
  theme = "dark",
}: {
  login: string;
  chips: readonly ContributionsChip[];
  weeks: readonly ContributionsHeatmapWeek[];
  empty?: boolean;
  theme?: WidgetTheme | undefined;
}) {
  const sparse = weeks.length <= 3;
  return (
    <Theme theme={theme}>
      <Frame>
        {empty ? (
          <Empty>{NO_CONTRIBUTION_DATA}</Empty>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "4px 16px",
              height: "100%",
              justifyContent: "center",
              gap: sparse ? 9 : 3,
            }}
          >
            <Row gap={10}>
              <Text size={18} weight={700}>
                Contributions
              </Text>
              <div role="note" aria-label={login}>
                <Text size={18}>{fitCardText(login, 308, 18)}</Text>
              </div>
            </Row>
            <Row gap={16}>
              {chips.map((chip) => (
                <Chip key={chip.label}>
                  <Stat
                    label={chip.label}
                    value={chip.value}
                    labelSize={sparse ? 14 : 13}
                    valueSize={sparse ? 19 : 17}
                  />
                </Chip>
              ))}
            </Row>
            {sparse ? (
              <ReportedDays weeks={weeks} />
            ) : (
              <Heatmap
                weeks={weeks}
                cellSize={CONTRIBUTIONS_CELL_SIZE}
                gap={CONTRIBUTIONS_CELL_GAP}
                activeLegend="Dot = contribution"
              />
            )}
          </div>
        )}
      </Frame>
    </Theme>
  );
}

/** Show actual reported dates, avoiding a grid of invented inactive days. */
function ReportedDays({
  weeks,
}: {
  weeks: readonly ContributionsHeatmapWeek[];
}) {
  const days = weeks.flatMap((week) => week.days);
  const recent = days.slice(-3);
  const earlier = days.length - recent.length;
  return (
    <Stack gap={6}>
      <Row gap={12}>
        {recent.map(({ date, count }) => (
          <Chip key={date}>
            <Text size={15}>{`${count > 0 ? "● " : ""}${date}`}</Text>
          </Chip>
        ))}
      </Row>
      <Row gap={16}>
        <Text size={14}>Dot = contribution</Text>
        {earlier > 0 ? (
          <Text
            size={14}
          >{`+${earlier} earlier ${earlier === 1 ? "day" : "days"}`}</Text>
        ) : null}
      </Row>
    </Stack>
  );
}
