import type { Metadata } from "next";
import { PlaygroundShell } from "@/src/codegen/shell";
import { PREVIEW_WAKATIME_WIDGET_IDS } from "@/src/preview/types";

/** Canonical codegen playground for the wakatime pack. */
export const WAKATIME_PLAYGROUND_PLUGIN = "wakatime" as const;

export const WAKATIME_PLAYGROUND_HREF = `/playground/${WAKATIME_PLAYGROUND_PLUGIN}`;

/** PlaygroundShell is mounted by `app/playground/layout.tsx` (Suspense). */
export const WAKATIME_PLAYGROUND_SHELL = PlaygroundShell;

export const WAKATIME_WIDGET_IDS = PREVIEW_WAKATIME_WIDGET_IDS;

export const PRIMARY_CTA = "Copy";

export const metadata: Metadata = {
  title: "Playground · WakaTime",
  description: "Prepare repository files for WakaTime activity cards.",
};

/**
 * Canonical `/playground/wakatime` pack route.
 * Chrome is PlaygroundShell from the playground layout. coding only.
 */
export default function WakatimePlaygroundPage() {
  return (
    <section
      data-slot="playground-wakatime-page"
      data-plugin={WAKATIME_PLAYGROUND_PLUGIN}
      data-href={WAKATIME_PLAYGROUND_HREF}
      data-primary-cta={PRIMARY_CTA}
    >
      <p>
        Cards in the <code>{WAKATIME_PLAYGROUND_PLUGIN}</code> pack:{" "}
        {WAKATIME_WIDGET_IDS.map((id) => (
          <span key={id} className="me-2">
            <code>{id}</code>
          </span>
        ))}
      </p>
    </section>
  );
}
