import {
  Board,
  Frame,
  Muted,
  Row,
  Stack,
  Text,
  Theme,
} from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardPanel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import type { GameViewModel } from "./view-model.js";

export function GameWidget({
  empty,
  title,
  fen,
  theme = "dark",
}: GameViewModel & { theme?: WidgetTheme }) {
  return (
    <Theme theme={theme}>
      <Frame>
        {empty || fen === undefined ? (
          <Text size={16}>{title}</Text>
        ) : (
          <CardPanel>
            <Row gap={16}>
              <Board fen={fen} size={136} showLabels={false} />
              <Stack gap={6}>
                <div role="note" aria-label={title || "Chess position"}>
                  <Text size={18}>
                    {fitCardText(title || "Chess position", 290, 18)}
                  </Text>
                </div>
                <Muted size={14}>Uppercase = White</Muted>
                <Muted size={14}>Lowercase = Black</Muted>
              </Stack>
            </Row>
          </CardPanel>
        )}
      </Frame>
    </Theme>
  );
}
