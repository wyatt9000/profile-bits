import { Frame, Muted, Stack, Text, Theme } from "@profile-bits/bits";
import type { WidgetTheme } from "@profile-bits/renderer";
import { fitCardText } from "../../../card-text.js";

export function DemoWidget({
  text,
  subtitle,
  theme = "dark",
}: {
  text: string;
  subtitle?: string;
  theme?: WidgetTheme;
}) {
  return (
    <Theme theme={theme}>
      <Frame>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 24px",
            height: "100%",
          }}
        >
          <Stack gap={8}>
            <div role="note" aria-label={text}>
              <Text size={31} weight={700}>
                {fitCardText(text, 432, 31)}
              </Text>
            </div>
            {subtitle ? (
              <div role="note" aria-label={subtitle}>
                <Muted size={18}>{fitCardText(subtitle, 432, 18)}</Muted>
              </div>
            ) : null}
          </Stack>
        </div>
      </Frame>
    </Theme>
  );
}
