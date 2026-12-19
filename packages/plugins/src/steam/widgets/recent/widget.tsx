import {
  Duration,
  Empty,
  Frame,
  Image,
  Row,
  Stack,
  Text,
  Theme,
} from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardPanel, moreLabel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import type { RecentViewModel } from "./view-model.js";

export function RecentWidget({
  empty,
  title,
  games,
  theme = "dark",
}: RecentViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        {empty ? (
          <Empty>{title}</Empty>
        ) : (
          <CardPanel heading={`Recent Steam games${moreLabel(games.length)}`}>
            <Stack gap={2}>
              {games.slice(0, 5).map((game) => (
                <Row gap={8} key={game.name}>
                  {game.iconUrl !== "" ? (
                    <Image
                      src={game.iconUrl}
                      alt={game.name}
                      width={20}
                      height={20}
                    />
                  ) : null}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexGrow: 1,
                    }}
                  >
                    <div role="note" aria-label={game.name}>
                      <Text size={16}>{fitCardText(game.name, 316, 16)}</Text>
                    </div>
                    {game.hours !== undefined ? (
                      <Duration seconds={Math.round(game.hours * 3600)} />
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
