import { parseHex } from "@profile-bits/themes";
import { useBitTheme } from "./Theme.js";

export type HeatStripProps = {
  readonly counts: readonly number[];
  readonly cellSize?: number;
  readonly gap?: number;
  readonly maxCount?: number;
};

const HEAT_STRIP_CELL = 10;
const HEAT_STRIP_GAP = 2;
const CELL_RADIUS = 2;
const CELL_MARK = "\u2588";

function toHexByte(value: number): string {
  return value.toString(16).padStart(2, "0");
}

function mixHex(from: string, to: string, t: number): string {
  const a = parseHex(from);
  const b = parseHex(to);
  const u = Math.max(0, Math.min(1, t));
  const mix = (x: number, y: number) => Math.round(x + (y - x) * u);
  return `#${toHexByte(mix(a.r, b.r))}${toHexByte(mix(a.g, b.g))}${toHexByte(mix(a.b, b.b))}`;
}

function finiteCount(count: number): number {
  return Number.isFinite(count) ? Math.max(0, count) : 0;
}

function resolveSize(cellSize: number): number {
  if (!Number.isFinite(cellSize) || cellSize < 1) {
    return HEAT_STRIP_CELL;
  }
  return Math.floor(cellSize);
}

function resolvePeak(counts: readonly number[], maxCount: number): number {
  if (Number.isFinite(maxCount) && maxCount > 0) {
    return maxCount;
  }
  let peak = 0;
  for (const count of counts) {
    const value = finiteCount(count);
    if (value > peak) {
      peak = value;
    }
  }
  return peak;
}

function cellFill(
  count: number,
  peak: number,
  empty: string,
  fill: string,
): string {
  const value = finiteCount(count);
  if (value <= 0 || peak <= 0) {
    return mixHex(empty, fill, 0);
  }
  return mixHex(empty, fill, Math.min(1, value / peak));
}

export function HeatStrip({
  counts,
  cellSize = HEAT_STRIP_CELL,
  gap = HEAT_STRIP_GAP,
  maxCount = 0,
}: HeatStripProps) {
  const theme = useBitTheme();
  const size = resolveSize(cellSize);
  const peak = resolvePeak(counts, maxCount);
  return (
    <div
      aria-hidden="true"
      tw="flex flex-row"
      style={{
        display: "flex",
        flexDirection: "row",
        gap,
        width: "100%",
      }}
    >
      {counts.map((count, index) => {
        const fill = cellFill(count, peak, theme.border, theme.accent);
        return (
          <div
            key={`${String(finiteCount(count))}:${String(index)}`}
            tw="flex"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: size,
              height: size,
              borderRadius: CELL_RADIUS,
              backgroundColor: fill,
              color: fill,
              fontFamily: theme.font,
              fontSize: size,
              fontWeight: 700,
            }}
          >
            {CELL_MARK}
          </div>
        );
      })}
    </div>
  );
}
