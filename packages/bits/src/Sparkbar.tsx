import { useBitTheme } from "./Theme.js";

export type SparkbarProps = {
  readonly values: readonly number[];
  readonly height?: number;
  readonly gap?: number;
};

const SPARK_HEIGHT = 24;
const SPARK_WIDTH = 3;
const SPARK_GAP = 2;
const SPARK_MARK = "\u2588";

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function resolveTrack(height: number): number {
  if (!Number.isFinite(height) || height < 1) {
    return SPARK_HEIGHT;
  }
  return Math.floor(height);
}

function peakOf(values: readonly number[]): number {
  let peak = 0;
  for (const value of values) {
    const amount = finite(value);
    if (amount > peak) {
      peak = amount;
    }
  }
  return peak;
}

function barHeight(value: number, peak: number, track: number): number {
  const amount = finite(value);
  if (amount <= 0 || peak <= 0) {
    return 1;
  }
  return Math.max(1, Math.round((amount / peak) * track));
}

export function Sparkbar({
  values,
  height = SPARK_HEIGHT,
  gap = SPARK_GAP,
}: SparkbarProps) {
  const theme = useBitTheme();
  const track = resolveTrack(height);
  const peak = peakOf(values);
  return (
    <div
      aria-hidden="true"
      tw="flex flex-row items-end"
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "flex-end",
        gap,
        height: track,
        width: "100%",
      }}
    >
      {values.map((value, index) => {
        const shown = finite(value);
        const bar = barHeight(shown, peak, track);
        return (
          <div
            key={`${String(shown)}:${String(index)}`}
            tw="flex"
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "center",
              width: SPARK_WIDTH,
              height: bar,
              overflow: "hidden",
              borderRadius: 1,
              backgroundColor: theme.accent,
              color: theme.accent,
              fontFamily: theme.font,
              fontSize: SPARK_WIDTH,
              fontWeight: 700,
            }}
          >
            {SPARK_MARK}
          </div>
        );
      })}
    </div>
  );
}
