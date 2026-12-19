import { Frame, Quote, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import type { ReactNode } from "react";
import { CardList, CardPanel, moreLabel } from "../../../card-panel.js";
import { fitCardText } from "../../../card-text.js";
import type { StoriesViewModel } from "./view-model.js";

function storiesBody(props: StoriesViewModel): ReactNode {
  if (props.empty) {
    return <Text size={16}>{props.title}</Text>;
  }
  switch (props.kind) {
    case "quote":
      return (
        <CardPanel heading="Lobsters story">
          <div role="note" aria-label={`${props.text} · ${props.attribution}`}>
            <Quote
              text={fitCardText(props.text, 416, 14)}
              attribution={fitCardText(props.attribution, 416, 12)}
            />
          </div>
        </CardPanel>
      );
    case "list":
      return (
        <CardPanel
          heading={`Lobsters stories${moreLabel(props.items.length)}`}
          extra={<Text>Score</Text>}
        >
          <CardList items={props.items} metaWidth={72} />
        </CardPanel>
      );
    default: {
      const unreachable: never = props;
      return unreachable;
    }
  }
}

export function StoriesWidget(
  props: StoriesViewModel & { theme?: WidgetTheme },
) {
  const theme = props.theme ?? "dark";
  return (
    <Theme theme={theme}>
      <Frame>{storiesBody(props)}</Frame>
    </Theme>
  );
}
