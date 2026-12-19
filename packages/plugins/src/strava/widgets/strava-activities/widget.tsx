import { Frame, Sparkline, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import type { ActivitiesViewModel } from "./view-model.js";

export function ActivitiesWidget(
  props: ActivitiesViewModel & { theme?: WidgetTheme },
) {
  const theme = props.theme ?? "dark";
  return (
    <Theme theme={theme}>
      <Frame>
        {props.empty ? (
          <Text size={16}>{props.title}</Text>
        ) : (
          <Sparkline
            values={props.values}
            {...(props.title === "" ? {} : { label: props.title })}
          />
        )}
      </Frame>
    </Theme>
  );
}
