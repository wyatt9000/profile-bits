import { notFound } from "next/navigation";
import { registeredWidgetsForPack } from "@/src/preview/preview-registry";
import { isPreviewRssWidgetId } from "@/src/preview/types";

export const dynamicParams = false;

type RssWidgetParams = {
  widget: string;
};

type RssWidgetPageProps = {
  params: Promise<RssWidgetParams>;
};

const PRIMARY_CTA = "Copy";
const widgets = registeredWidgetsForPack("rss");

export function generateStaticParams() {
  return widgets.map((widget) => ({ widget }));
}

/**
 * Widget-scoped `/playground/rss/:widget` route.
 * PlaygroundShell is mounted by `app/playground/layout.tsx` (Suspense).
 */
export default async function RssWidgetPlaygroundPage({
  params,
}: RssWidgetPageProps) {
  const { widget } = await params;
  if (!widgets.some((id) => id === widget)) {
    notFound();
  }
  const canPreview = isPreviewRssWidgetId(widget);

  return (
    <section
      data-slot="playground-rss-widget"
      data-plugin="rss"
      data-widget={widget}
      data-href={`/playground/rss/${widget}`}
      data-primary-cta={canPreview ? PRIMARY_CTA : undefined}
    >
      <h2>{widget}</h2>
      {canPreview && <p>Configure this RSS card in the Playground.</p>}
    </section>
  );
}
