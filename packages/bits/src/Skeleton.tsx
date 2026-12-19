import { useBitTheme } from "./Theme.js";

export type SkeletonProps = {
  readonly count?: number;
  readonly height?: number;
  readonly gap?: number;
};

const SKELETON_MARK = "\u2588";

function skeletonCount(count: number): number {
  if (!Number.isFinite(count) || count < 1) {
    return 1;
  }
  return Math.floor(count);
}

function skeletonHeight(height: number): number {
  if (!Number.isFinite(height) || height < 1) {
    return 1;
  }
  return Math.floor(height);
}

export function Skeleton({ count = 3, height = 12, gap = 6 }: SkeletonProps) {
  const theme = useBitTheme();
  const blocks = skeletonCount(count);
  const blockHeight = skeletonHeight(height);
  return (
    <div
      aria-hidden="true"
      tw="flex flex-col w-full"
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        gap,
      }}
    >
      {Array.from({ length: blocks }, (_, index) => (
        <div
          key={`block:${String(index)}`}
          tw="flex"
          style={{
            display: "flex",
            width: "100%",
            height: blockHeight,
            overflow: "hidden",
            backgroundColor: theme.border,
            color: theme.border,
            borderRadius: 3,
            fontFamily: theme.font,
            fontSize: 0,
            lineHeight: 0,
          }}
        >
          {SKELETON_MARK}
        </div>
      ))}
    </div>
  );
}
