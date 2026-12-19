import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { discoveryMetadata } from "@/lib/discovery";
import {
  DEFAULT_GENERATE_REQUEST,
  GENERATE_PLUGIN_ID,
} from "@/src/generate/constants";
import {
  isPreviewGithubWidgetId,
  PREVIEW_GITHUB_WIDGET_IDS,
  type PreviewGithubWidgetId,
  type PreviewRequest,
} from "@/src/preview/types";

export const dynamicParams = false;

type GenerateGithubWidgetPageProps = {
  params: Promise<{ widget: string }>;
};

export function generateStaticParams(): { widget: PreviewGithubWidgetId }[] {
  return PREVIEW_GITHUB_WIDGET_IDS.map((widget) => ({ widget }));
}

export function githubWidgetRequest(
  widget: PreviewGithubWidgetId,
): PreviewRequest {
  return {
    ...DEFAULT_GENERATE_REQUEST,
    scope: "widget",
    plugin: GENERATE_PLUGIN_ID,
    widget,
  };
}

export async function generateMetadata({
  params,
}: GenerateGithubWidgetPageProps): Promise<Metadata> {
  const { widget } = await params;
  if (!isPreviewGithubWidgetId(widget)) {
    return { title: "Generate" };
  }
  if (widget === "stats") {
    return discoveryMetadata(
      "/generate/github/stats",
      "GitHub Profile Stats Card",
      "Preview a GitHub stats card for your profile README. See how followers, repository count, and stars are shown, then configure and render your own card.",
    );
  }
  return {
    title: `Generate · ${GENERATE_PLUGIN_ID} · ${widget}`,
    description: `Visual generator for the ${GENERATE_PLUGIN_ID} ${widget} widget. Download or share a 480×160 card.`,
  };
}

/** `/generate/github/[widget]` — v0 github widgets only. Visual generator, not codegen. */
export default async function GenerateGithubWidgetPage({
  params,
}: GenerateGithubWidgetPageProps) {
  const { widget } = await params;
  if (!isPreviewGithubWidgetId(widget)) {
    notFound();
  }

  return (
    <section
      data-slot="generate-widget"
      data-plugin={GENERATE_PLUGIN_ID}
      data-widget={widget}
    >
      {widget === "stats" ? (
        <>
          <h2>GitHub profile stats card</h2>
          <p>
            Add your follower count, repository count, and received stars to
            your GitHub profile README. The stats widget shows those three
            metrics by default. Stars are summed from the repositories read by
            the integration, not the repositories you have starred.
          </p>
          <figure>
            <Image
              src="/showcase/github-stats.png"
              alt="Sample GitHub profile stats card with followers, repositories, and stars"
              width={480}
              height={160}
              className="h-auto max-w-full"
              unoptimized
            />
            <figcaption>Example output using sample data.</figcaption>
          </figure>
          <p>
            Select <code>plugins.github.widgets.stats</code> in your config to
            configure the stats card by itself. Select{" "}
            <strong>Repository setup</strong> in the editor to copy the files.
            See the <a href="/docs/playground">Repository setup guide</a> for
            the export options, or follow the{" "}
            <a href="/docs/quickstart">README setup guide</a> to render and
            commit the image. For language or contribution cards, see the{" "}
            <a href="/docs/github#widgets">GitHub widget reference</a>.
          </p>
        </>
      ) : (
        <>
          <h2>{widget}</h2>
          <p>
            Visual generator for the <code>{GENERATE_PLUGIN_ID}</code>{" "}
            <code>{widget}</code> widget. Card size is 480×160.
          </p>
        </>
      )}
    </section>
  );
}
