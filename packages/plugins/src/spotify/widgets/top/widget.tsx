import {
  Frame,
  Image,
  Muted,
  Ordinal,
  Row,
  Stack,
  Text,
  Theme,
} from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardPanel, moreLabel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import type { TopViewModel } from "./view-model.js";

export function TopWidget({
  empty,
  title,
  tracks,
  theme = "dark",
}: TopViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        {empty ? (
          <Text size={16}>{title}</Text>
        ) : (
          <CardPanel heading={`Spotify top tracks${moreLabel(tracks.length)}`}>
            <Stack gap={2}>
              {tracks.slice(0, 5).map((track, index) => (
                <Row
                  gap={8}
                  key={`${track.title}:${track.artists}:${String(index)}`}
                >
                  <Ordinal rank={index + 1} />
                  {track.coverUrl !== "" ? (
                    <Image
                      src={track.coverUrl}
                      alt={track.album}
                      width={20}
                      height={20}
                    />
                  ) : null}
                  <div
                    role="note"
                    aria-label={[track.title, track.artists]
                      .filter(Boolean)
                      .join(" · ")}
                    style={{
                      display: "flex",
                      flexGrow: 1,
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <Text size={16}>
                      {fitCardText(track.title, track.artists ? 214 : 374, 16)}
                    </Text>
                    {track.artists !== "" ? (
                      <Muted size={14}>
                        {fitCardText(track.artists, 150, 14)}
                      </Muted>
                    ) : null}
                  </div>
                </Row>
              ))}
            </Stack>
          </CardPanel>
        )}
      </Frame>
    </Theme>
  );
}
