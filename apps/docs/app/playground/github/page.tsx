import type { Metadata } from "next";
import { PLAYGROUND_PLUGIN } from "@/src/codegen/constants";
import { PlaygroundShell } from "@/src/codegen/shell";
import { PREVIEW_GITHUB_WIDGET_IDS } from "@/src/preview/types";

/** Canonical codegen playground for the v0 github pack. */
export const GITHUB_PLAYGROUND_HREF = `/playground/${PLAYGROUND_PLUGIN}`;

/** PlaygroundShell is mounted by `app/playground/layout.tsx` (Suspense). */
export const GITHUB_PLAYGROUND_SHELL = PlaygroundShell;

export const GITHUB_WIDGET_IDS = PREVIEW_GITHUB_WIDGET_IDS;

export const PRIMARY_CTA = "Copy";

export const metadata: Metadata = {
  title: "Playground · GitHub",
  description:
    "Prepare repository files for GitHub profile stats, languages, projects, and activity.",
};

/**
 * Canonical `/playground/github` pack route.
 * Chrome is PlaygroundShell from the playground layout. v0 widgets only.
 */
export default function GitHubPlaygroundPage() {
  return (
    <section
      data-slot="playground-github-page"
      data-plugin={PLAYGROUND_PLUGIN}
      data-href={GITHUB_PLAYGROUND_HREF}
      data-primary-cta={PRIMARY_CTA}
    >
      <p>
        Cards in the <code>{PLAYGROUND_PLUGIN}</code> pack:{" "}
        {GITHUB_WIDGET_IDS.map((id) => (
          <span key={id} className="me-2">
            <code>{id}</code>
          </span>
        ))}
      </p>
    </section>
  );
}
