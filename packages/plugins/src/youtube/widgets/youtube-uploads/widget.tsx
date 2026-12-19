import { Frame, Sparkline, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import type { UploadsViewModel } from "./view-model.js";

export function UploadsWidget(
  props: UploadsViewModel & { theme?: WidgetTheme },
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
