import { Frame, Rating, Row, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { CardList, CardPanel, moreLabel } from "../../../card-panel.js";
import { KATA_RATING_MAX } from "../select-dump.js";
import type { KataViewModel } from "./view-model.js";

export function KataWidget(props: KataViewModel & { theme?: WidgetTheme }) {
  const theme = props.theme ?? "dark";
  return (
    <Theme theme={theme}>
      <Frame>
        {props.empty ? (
          <Text size={16}>{props.title}</Text>
        ) : (
          <CardPanel
            heading={`Codewars ranks${moreLabel(props.items.length)}`}
            extra={
              props.rating !== undefined ? (
                <Row>
                  <Rating value={props.rating} max={KATA_RATING_MAX} />
                  <Text>{`${props.rating}/${KATA_RATING_MAX}`}</Text>
                </Row>
              ) : null
            }
          >
            <CardList items={props.items} metaWidth={82} />
          </CardPanel>
        )}
      </Frame>
    </Theme>
  );
}
