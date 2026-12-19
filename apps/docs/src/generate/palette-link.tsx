"use client";

import Link from "next/link";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
} from "react";
import { serialize } from "../preview/permalink";
import { DEFAULT_PREVIEW_REQUEST, type PreviewTheme } from "../preview/types";

const Palette = createContext<PreviewTheme | undefined>(undefined);
const PALETTE_KEYS = [
  "theme",
  "cbg",
  "ccard",
  "ctext",
  "cmuted",
  "caccent",
  "cborder",
  "cpair",
];

export function paletteQuery(theme: PreviewTheme): URLSearchParams {
  const source = serialize({ ...DEFAULT_PREVIEW_REQUEST, theme });
  return new URLSearchParams(
    [...source].filter(([key]) => PALETTE_KEYS.includes(key)),
  );
}

export function PaletteProvider({
  theme,
  children,
}: {
  theme: PreviewTheme;
  children: ReactNode;
}) {
  return <Palette.Provider value={theme}>{children}</Palette.Provider>;
}

export function PaletteLink({
  href,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const theme = useContext(Palette);
  if (!theme || theme === "dark") return <Link href={href} {...props} />;
  const [target = "", hash] = href.split("#", 2);
  const [path = "", search] = target.split("?", 2);
  const params = new URLSearchParams(search);
  if (!params.has("theme"))
    for (const [key, value] of paletteQuery(theme)) params.set(key, value);
  const query = params.toString();
  return (
    <Link
      href={`${path}${query ? `?${query}` : ""}${hash !== undefined ? `#${hash}` : ""}`}
      {...props}
    />
  );
}
