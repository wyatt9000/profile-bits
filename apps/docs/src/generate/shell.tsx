"use client";

import { themeMembersFor } from "@profile-bits/core";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import { PlaygroundShell } from "@/src/codegen/shell";
import { editorRoute } from "@/src/editor/route-state";
import { parse } from "@/src/preview/permalink";
import { ThemeMixer } from "@/src/preview/theme-mixer";
import { ThemePicker } from "@/src/preview/theme-picker";
import type { PreviewTheme } from "@/src/preview/types";
import { PaletteLink, PaletteProvider, paletteQuery } from "./palette-link";

export {
  CARD_HEIGHT,
  CARD_WIDTH,
  DEFAULT_GENERATE_REQUEST,
  GENERATE_PLUGIN_ID,
} from "./constants";

type GenerateShellProps = { children?: ReactNode };

/** Library chrome never owns a widget preview. Bit details own their sample. */
function GenerateLibrary({
  pathname,
  children,
}: GenerateShellProps & { pathname: string }) {
  const search = useSearchParams().toString();
  const { theme, output_pair } = parse(search);
  const [draft, setDraft] = useState<{ search: string; theme: PreviewTheme }>();
  const value = draft?.search === search ? draft.theme : theme;

  function changeTheme(next: PreviewTheme) {
    try {
      themeMembersFor({ theme: next, output_pair });
    } catch {
      setDraft({ search, theme: next });
      return;
    }
    setDraft(undefined);
    const params = new URLSearchParams(search);
    for (const key of paletteQuery(theme).keys()) params.delete(key);
    params.delete("cpair");
    for (const [key, val] of paletteQuery(next)) params.set(key, val);
    window.history.replaceState(null, "", `${pathname}?${params}`);
  }

  const showcase = pathname === "/generate/showcase";
  return (
    <main className="mx-auto grid w-full min-w-0 max-w-5xl gap-4 px-4 py-6">
      <PaletteProvider theme={theme}>
        {!showcase ? (
          <>
            <h1 className="text-2xl font-semibold">Playground library</h1>
            <nav
              aria-label="Playground library"
              className="flex flex-wrap gap-3 underline"
            >
              <PaletteLink href="/generate/catalog">Catalog</PaletteLink>
              <PaletteLink href="/generate/showcase">Showcase</PaletteLink>
              <PaletteLink href="/generate/themes">Themes</PaletteLink>
              <PaletteLink href="/generate/bits">Bits</PaletteLink>
            </nav>
            <div className="grid min-w-0 gap-2">
              <ThemePicker value={value} onChange={changeTheme} />
              {typeof value !== "string" ? (
                <ThemeMixer value={value} onChange={changeTheme} />
              ) : null}
              {draft?.search === search ? (
                <p role="status">Finish the custom palette to apply it.</p>
              ) : null}
            </div>
          </>
        ) : null}
        {children}
      </PaletteProvider>
    </main>
  );
}

export function GenerateShell({ children }: GenerateShellProps) {
  const pathname = usePathname() ?? "/generate";
  if (editorRoute(pathname))
    return <PlaygroundShell>{children}</PlaygroundShell>;
  return <GenerateLibrary pathname={pathname}>{children}</GenerateLibrary>;
}
