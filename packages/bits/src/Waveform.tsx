import { useBitTheme } from "./Theme.js";

export type WaveformProps = {
  readonly values: readonly number[];
  readonly height?: number;
  readonly gap?: number;
};

const WAVE_MARK = "\u2588";

function waveSample(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.abs(value);
}

function waveTrack(height: number): number {
  if (!Number.isFinite(height) || height < 1) {
    return 1;
  }
  return Math.floor(height);
}

function waveBarHeight(value: number, peak: number, track: number): number {
  if (peak <= 0) {
    return 1;
  }
  return Math.max(1, Math.round((value / peak) * track));
}

export function Waveform({ values, height = 32, gap = 2 }: WaveformProps) {
  const theme = useBitTheme();
  const track = waveTrack(height);
  const samples = values.map(waveSample);
  let peak = 0;
  for (const sample of samples) {
    if (sample > peak) {
      peak = sample;
    }
  }

  return (
    <div
      aria-hidden="true"
      tw="flex flex-row items-end w-full"
      style={{
        display: "flex",
        flexDirection: "row",
        alignItems: "flex-end",
        width: "100%",
        height: track,
        gap,
      }}
    >
      {samples.length === 0 ? (
        <span
          tw="flex"
          style={{
            color: theme.accent,
            fontFamily: theme.font,
            fontSize: 0,
            lineHeight: 0,
          }}
        >
          {WAVE_MARK}
        </span>
      ) : (
        samples.map((sample, index) => (
          <div
            key={`${String(sample)}:${String(index)}`}
            tw="flex"
            style={{
              display: "flex",
              flexGrow: 1,
              flexBasis: 0,
              height: waveBarHeight(sample, peak, track),
              overflow: "hidden",
              backgroundColor: theme.accent,
              color: theme.accent,
              fontFamily: theme.font,
              fontSize: 0,
              fontWeight: 700,
              lineHeight: 0,
            }}
          >
            {WAVE_MARK}
          </div>
        ))
      )}
    </div>
  );
}
