import { Frame, Heatmap, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardPanel } from "../../../card-panel.js";
import type { HeatmapViewModel } from "./view-model.js";

export function HeatmapWidget({
  empty,
  title,
  weeks,
  theme = "dark",
}: HeatmapViewModel & { theme?: WidgetTheme }) {
  const days = weeks.flatMap((week) => week.days);
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const start = days[0]?.date;
  const end = days.at(-1)?.date;
  const range = start === end ? start : `${start} – ${end}`;
  return (
    <Theme theme={theme}>
      <Frame>
        {empty ? (
          <Text size={16}>{title}</Text>
        ) : (
          <CardPanel
            heading={`LeetCode · ${total} submission${total === 1 ? "" : "s"}`}
            extra={<Text size={14}>{range}</Text>}
          >
            <Heatmap
              weeks={weeks}
              cellSize={10}
              gap={2}
              activeLegend="Dot = day with submissions"
            />
          </CardPanel>
        )}
      </Frame>
    </Theme>
  );
}
