export const CARD_WIDTH = 480;
export const CARD_HEIGHT = 160;

export const GEIST_FACES = [
  {
    file: new URL("../fonts/Geist-Light.woff2", import.meta.url),
    stem: "Geist-Light",
    weight: 300,
  },
  {
    file: new URL("../fonts/Geist-Regular.woff2", import.meta.url),
    stem: "Geist-Regular",
    weight: 400,
  },
  {
    file: new URL("../fonts/Geist-Medium.woff2", import.meta.url),
    stem: "Geist-Medium",
    weight: 500,
  },
  {
    file: new URL("../fonts/Geist-SemiBold.woff2", import.meta.url),
    stem: "Geist-SemiBold",
    weight: 600,
  },
  {
    file: new URL("../fonts/Geist-Bold.woff2", import.meta.url),
    stem: "Geist-Bold",
    weight: 700,
  },
  {
    file: new URL("../fonts/Geist-ExtraBold.woff2", import.meta.url),
    stem: "Geist-ExtraBold",
    weight: 800,
  },
] as const;
