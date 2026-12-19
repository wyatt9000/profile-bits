import type { ReactElement } from "react";
import { Sample as AreaSample } from "./samples/Area.tsx";
import { Sample as AspectSample } from "./samples/Aspect.tsx";
import { Sample as AvatarStackSample } from "./samples/AvatarStack.tsx";
import { Sample as AxisSample } from "./samples/Axis.tsx";
import { Sample as BarChartSample } from "./samples/BarChart.tsx";
import { Sample as BleedSample } from "./samples/Bleed.tsx";
import { Sample as BracketSample } from "./samples/Bracket.tsx";
import { Sample as BulletSample } from "./samples/Bullet.tsx";
import { Sample as CalendarSample } from "./samples/Calendar.tsx";
import { Sample as CaptionSample } from "./samples/Caption.tsx";
import { Sample as CenterBoxSample } from "./samples/CenterBox.tsx";
import { Sample as ChecklistSample } from "./samples/Checklist.tsx";
import { Sample as CheckMarkSample } from "./samples/CheckMark.tsx";
import { Sample as ClusterSample } from "./samples/Cluster.tsx";
import { Sample as CodeSample } from "./samples/Code.tsx";
import { Sample as DeltaSample } from "./samples/Delta.tsx";
import { Sample as DiffLinesSample } from "./samples/DiffLines.tsx";
import { Sample as DotPlotSample } from "./samples/DotPlot.tsx";
import { Sample as EyebrowSample } from "./samples/Eyebrow.tsx";
import { Sample as FileTreeSample } from "./samples/FileTree.tsx";
import { Sample as FlagSample } from "./samples/Flag.tsx";
import { Sample as FractionSample } from "./samples/Fraction.tsx";
import { Sample as FunnelSample } from "./samples/Funnel.tsx";
import { Sample as GaugeSample } from "./samples/Gauge.tsx";
import { Sample as HashTextSample } from "./samples/HashText.tsx";
import { Sample as HeatStripSample } from "./samples/HeatStrip.tsx";
import { Sample as HistogramSample } from "./samples/Histogram.tsx";
import { Sample as InsetSample } from "./samples/Inset.tsx";
import { Sample as KbdSample } from "./samples/Kbd.tsx";
import { Sample as LegendSample } from "./samples/Legend.tsx";
import { Sample as MarkerSample } from "./samples/Marker.tsx";
import { Sample as MonoSample } from "./samples/Mono.tsx";
import { Sample as OrbitSample } from "./samples/Orbit.tsx";
import { Sample as PercentLabelSample } from "./samples/PercentLabel.tsx";
import { Sample as PieSample } from "./samples/Pie.tsx";
import { Sample as PresenceSample } from "./samples/Presence.tsx";
import { Sample as QuartileSample } from "./samples/Quartile.tsx";
import { Sample as QuoteSample } from "./samples/Quote.tsx";
import { Sample as RadarSample } from "./samples/Radar.tsx";
import { Sample as RankSample } from "./samples/Rank.tsx";
import { Sample as RatingSample } from "./samples/Rating.tsx";
import { Sample as RingSample } from "./samples/Ring.tsx";
import { Sample as SkeletonSample } from "./samples/Skeleton.tsx";
import { Sample as SlopeSample } from "./samples/Slope.tsx";
import { Sample as SpacerSample } from "./samples/Spacer.tsx";
import { Sample as SparkbarSample } from "./samples/Sparkbar.tsx";
import { Sample as SparklineSample } from "./samples/Sparkline.tsx";
import { Sample as SplitPaneSample } from "./samples/SplitPane.tsx";
import { Sample as StackedBarSample } from "./samples/StackedBar.tsx";
import { Sample as StampSample } from "./samples/Stamp.tsx";
import { Sample as StepsSample } from "./samples/Steps.tsx";
import { Sample as SwatchSample } from "./samples/Swatch.tsx";
import { Sample as TableSample } from "./samples/Table.tsx";
import { Sample as ThresholdSample } from "./samples/Threshold.tsx";
import { Sample as TimelineSample } from "./samples/Timeline.tsx";
import { Sample as TrendArrowSample } from "./samples/TrendArrow.tsx";
import { Sample as WaffleSample } from "./samples/Waffle.tsx";
import { Sample as WaveformSample } from "./samples/Waveform.tsx";
import { Sample as WellSample } from "./samples/Well.tsx";
import { Sample as WrapSample } from "./samples/Wrap.tsx";

export const standaloneBitSamples: Readonly<
  Record<string, (() => ReactElement) | undefined>
> = Object.assign(Object.create(null), {
  Area: AreaSample,
  Aspect: AspectSample,
  AvatarStack: AvatarStackSample,
  Axis: AxisSample,
  BarChart: BarChartSample,
  Bleed: BleedSample,
  Bracket: BracketSample,
  Bullet: BulletSample,
  Calendar: CalendarSample,
  Caption: CaptionSample,
  CenterBox: CenterBoxSample,
  CheckMark: CheckMarkSample,
  Checklist: ChecklistSample,
  Cluster: ClusterSample,
  Code: CodeSample,
  Delta: DeltaSample,
  DiffLines: DiffLinesSample,
  DotPlot: DotPlotSample,
  Eyebrow: EyebrowSample,
  FileTree: FileTreeSample,
  Flag: FlagSample,
  Fraction: FractionSample,
  Funnel: FunnelSample,
  Gauge: GaugeSample,
  HashText: HashTextSample,
  HeatStrip: HeatStripSample,
  Histogram: HistogramSample,
  Inset: InsetSample,
  Kbd: KbdSample,
  Legend: LegendSample,
  Marker: MarkerSample,
  Mono: MonoSample,
  Orbit: OrbitSample,
  PercentLabel: PercentLabelSample,
  Pie: PieSample,
  Presence: PresenceSample,
  Quartile: QuartileSample,
  Quote: QuoteSample,
  Radar: RadarSample,
  Rank: RankSample,
  Rating: RatingSample,
  Ring: RingSample,
  Skeleton: SkeletonSample,
  Slope: SlopeSample,
  Spacer: SpacerSample,
  Sparkbar: SparkbarSample,
  Sparkline: SparklineSample,
  SplitPane: SplitPaneSample,
  StackedBar: StackedBarSample,
  Stamp: StampSample,
  Steps: StepsSample,
  Swatch: SwatchSample,
  Table: TableSample,
  Threshold: ThresholdSample,
  Timeline: TimelineSample,
  TrendArrow: TrendArrowSample,
  Waffle: WaffleSample,
  Waveform: WaveformSample,
  Well: WellSample,
  Wrap: WrapSample,
});
