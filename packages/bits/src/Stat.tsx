import { useBitTheme } from "./Theme.js";

export function Stat({
  label,
  value,
  labelSize = 10,
  valueSize = 16,
}: {
  label: string;
  value: string | number;
  labelSize?: number;
  valueSize?: number;
}) {
  const theme = useBitTheme();
  return (
    <div
      tw="flex flex-col"
      style={{ display: "flex", flexDirection: "column" }}
    >
      <span
        style={{
          color: theme.muted,
          fontFamily: theme.font,
          fontSize: labelSize,
        }}
      >
        {label}
      </span>
      <span
        style={{
          color: theme.text,
          fontFamily: theme.font,
          fontSize: valueSize,
          fontWeight: 700,
        }}
      >
        {String(value)}
      </span>
    </div>
  );
}
