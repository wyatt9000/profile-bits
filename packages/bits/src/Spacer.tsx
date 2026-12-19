export type SpacerProps = {
  readonly height: number;
};

const SPACER_MARK = "\u2588";

function spacerHeight(height: number): number {
  if (!Number.isFinite(height) || height < 0) {
    return 0;
  }
  return height;
}

export function Spacer({ height }: SpacerProps) {
  return (
    <div
      aria-hidden="true"
      tw="w-full"
      style={{
        display: "flex",
        width: "100%",
        height: spacerHeight(height),
        overflow: "hidden",
        fontSize: 0,
        lineHeight: 0,
      }}
    >
      {SPACER_MARK}
    </div>
  );
}
