import { notFound } from "next/navigation";
import { PLAYGROUND_PLUGIN } from "@/src/codegen/constants";
import { registeredWidgetsForPack } from "@/src/preview/preview-registry";
import { isPreviewGithubWidgetId } from "@/src/preview/types";

export const dynamicParams = false;

type GithubWidgetParams = {
  widget: string;
};

type GithubWidgetPageProps = {
  params: Promise<GithubWidgetParams>;
};

const PRIMARY_CTA = "Copy";
const widgets = registeredWidgetsForPack(PLAYGROUND_PLUGIN);

export function generateStaticParams() {
  return widgets.map((widget) => ({ widget }));
}

/**
 * Widget-scoped `/playground/github/:widget` route.
 * PlaygroundShell is mounted by `app/playground/layout.tsx` (Suspense).
 */
export default async function GithubWidgetPlaygroundPage({
  params,
}: GithubWidgetPageProps) {
  const { widget } = await params;
  if (!widgets.some((id) => id === widget)) {
    notFound();
  }
  const canPreview = isPreviewGithubWidgetId(widget);

  return (
    <section
      data-slot="playground-github-widget"
      data-plugin={PLAYGROUND_PLUGIN}
      data-widget={widget}
      data-href={`/playground/${PLAYGROUND_PLUGIN}/${widget}`}
      data-primary-cta={canPreview ? PRIMARY_CTA : undefined}
    >
      <h2>{widget}</h2>
      {canPreview && <p>Configure this GitHub card in the Playground.</p>}
    </section>
  );
}
