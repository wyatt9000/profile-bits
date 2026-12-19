import { RootProvider } from "fumadocs-ui/provider/next";
import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { rootDiscoveryMetadata } from "@/lib/discovery";
import "@/app/globals.css";

const geist = localFont({
  src: [
    {
      path: "../../../packages/renderer/fonts/Geist-Regular.woff2",
      weight: "400",
    },
    {
      path: "../../../packages/renderer/fonts/Geist-Medium.woff2",
      weight: "500",
    },
    {
      path: "../../../packages/renderer/fonts/Geist-SemiBold.woff2",
      weight: "600",
    },
    {
      path: "../../../packages/renderer/fonts/Geist-Bold.woff2",
      weight: "700",
    },
  ],
  display: "swap",
});

const title = "Profile Bits";
const description =
  "Turn data into images you can reuse. Make cards and dashboards from GitHub, JSON and other sources for a README, website or slide.";

export const metadata: Metadata = {
  title: {
    default: title,
    template: `%s | ${title}`,
  },
  description,
  applicationName: "Profile Bits",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32", type: "image/x-icon" },
      { url: "/brand/profile-bits.svg", sizes: "any", type: "image/svg+xml" },
    ],
    apple: {
      url: "/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  },
  ...rootDiscoveryMetadata(title, description),
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={geist.className} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
