import type { Metadata } from "next";
import { PlaygroundShell } from "@/src/codegen/shell";
import { PREVIEW_HTTP_WIDGET_IDS } from "@/src/preview/types";

/** Canonical codegen playground for the http pack. */
export const HTTP_PLAYGROUND_PLUGIN = "http" as const;

export const HTTP_PLAYGROUND_HREF = `/playground/${HTTP_PLAYGROUND_PLUGIN}`;

/** PlaygroundShell is mounted by `app/playground/layout.tsx` (Suspense). */
export const HTTP_PLAYGROUND_SHELL = PlaygroundShell;

export const HTTP_PLAYGROUND_WIDGET_IDS = PREVIEW_HTTP_WIDGET_IDS;

export const HTTP_WIDGET_IDS = PREVIEW_HTTP_WIDGET_IDS;

export const PRIMARY_CTA = "Copy";

export const metadata: Metadata = {
  title: "Playground · HTTP",
  description: "Prepare repository files for HTTP JSON and badge cards.",
};

/**
 * Canonical `/playground/http` pack route.
 * Chrome is PlaygroundShell from the playground layout (json + chips tuners).
 */
export default function HttpPlaygroundPage() {
  return (
    <section
      data-slot="playground-http-page"
      data-plugin={HTTP_PLAYGROUND_PLUGIN}
      data-href={HTTP_PLAYGROUND_HREF}
      data-primary-cta={PRIMARY_CTA}
    >
      <p>
        Cards in the <code>{HTTP_PLAYGROUND_PLUGIN}</code> pack:{" "}
        {HTTP_WIDGET_IDS.map((id) => (
          <span key={id} className="me-2">
            <code>{id}</code>
          </span>
        ))}
      </p>
    </section>
  );
}
