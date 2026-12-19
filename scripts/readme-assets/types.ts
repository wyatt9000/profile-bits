import type { ReactElement } from "react";

export type ThemeName = "dark" | "light";

export type CompositionExtras = {
  sampleSrcs?: {
    stats?: string;
    languages?: string;
    chips?: string;
  };
  markSrc?: string;
  grainSrc?: string;
};

export type Composition = (
  theme: ThemeName,
  extras?: CompositionExtras,
) => ReactElement;
