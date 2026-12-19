import {
  Duration,
  Frame,
  Muted,
  Row,
  Sparkline,
  Stack,
  Text,
  Theme,
} from "@profile-bits/bits";
import { resolveWidgetTheme, type WidgetTheme } from "@profile-bits/renderer";
import { CardPanel, moreLabel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import { sparklineValues } from "../../read-dump.js";
import { SecondsStats } from "../../seconds-stats.js";
import {
  type CodingViewModel,
  type CodingViewSlice,
  NO_CODING_DATA,
} from "./view-model.js";

export function CodingWidget({
  model,
  theme,
}: {
  model: CodingViewModel;
  theme?: WidgetTheme;
}) {
  const palette = resolveWidgetTheme(theme);
  return (
    <Theme theme={{ ...palette, bg: palette.card }}>
      <Frame>
        <CodingBody model={model} />
      </Frame>
    </Theme>
  );
}

function CodingBody({ model }: { model: CodingViewModel }) {
  if (model.empty) {
    return (
      <CardPanel>
        <Text size={16}>{NO_CODING_DATA}</Text>
      </CardPanel>
    );
  }

  const slices = model.slices.filter((slice) => slice.rows.length > 0);
  const dense = slices.length > 2;
  const limit = dense ? 1 : model.totals?.length ? 2 : 3;
  const groups = [slices.slice(0, 2), slices.slice(2, 4)].filter(
    (group) => group.length,
  );
  return (
    <CardPanel>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: 448,
          gap: dense ? 1 : 3,
        }}
      >
        <Row gap={12}>
          <Text size={19} weight={700}>
            WakaTime
          </Text>
          <div role="note" aria-label={model.totalText}>
            <Text size={19}>{fitCardText(model.totalText, 254, 19)}</Text>
          </div>
          {model.series !== undefined ? (
            <div style={{ width: 60, display: "flex" }}>
              <Sparkline
                values={sparklineValues(model.series)}
                height={10}
                barWidth={4}
                gap={2}
              />
            </div>
          ) : null}
        </Row>
        {model.windowLabel !== undefined ? (
          <div role="note" aria-label={model.windowLabel}>
            <Muted size={14}>{fitCardText(model.windowLabel, 448, 14)}</Muted>
          </div>
        ) : null}
        {model.totals ? <SecondsStats stats={model.totals} /> : null}
        {groups.map((group) => (
          <div
            style={{
              display: "flex",
              gap: 16,
              width: 448,
              height: 20 * (limit + 1),
              alignItems: "flex-start",
            }}
            key={group[0]?.key}
          >
            {group.map((slice) => (
              <Slice key={slice.key} slice={slice} limit={limit} />
            ))}
          </div>
        ))}
      </div>
    </CardPanel>
  );
}

const headings = {
  languages: "Languages",
  editors: "Editors",
  projects: "Projects",
  os: "OS",
};

function Slice({ slice, limit }: { slice: CodingViewSlice; limit: number }) {
  return (
    <div style={{ display: "flex", width: 216, flexDirection: "column" }}>
      <Stack gap={1}>
        <Text size={15} weight={700}>
          {headings[slice.key] + moreLabel(slice.rows.length, limit)}
        </Text>
        {slice.rows.slice(0, limit).map((row) => (
          <div
            key={row.name}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div role="note" aria-label={row.name}>
              <Text size={14}>{fitCardText(row.name, 136, 14)}</Text>
            </div>
            <Duration seconds={row.totalSeconds} />
          </div>
        ))}
      </Stack>
    </div>
  );
}
