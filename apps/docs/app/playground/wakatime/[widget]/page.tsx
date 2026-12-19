import { notFound } from "next/navigation";
import { registeredWidgetsForPack } from "@/src/preview/preview-registry";
import { isPreviewWakatimeWidgetId } from "@/src/preview/types";

export const dynamicParams = false;

type WakatimeWidgetParams = {
  widget: string;
};

type WakatimeWidgetPageProps = {
  params: Promise<WakatimeWidgetParams>;
};

const PRIMARY_CTA = "Copy";
const widgets = registeredWidgetsForPack("wakatime");

export function generateStaticParams() {
  return widgets.map((widget) => ({ widget }));
}

/**
 * Widget-scoped `/playground/wakatime/:widget` route.
 * PlaygroundShell is mounted by `app/playground/layout.tsx` (Suspense).
 */
export default async function WakatimeWidgetPlaygroundPage({
  params,
}: WakatimeWidgetPageProps) {
  const { widget } = await params;
  if (!widgets.some((id) => id === widget)) {
    notFound();
  }
  const canPreview = isPreviewWakatimeWidgetId(widget);

  return (
    <section
      data-slot="playground-wakatime-widget"
      data-plugin="wakatime"
      data-widget={widget}
      data-href={`/playground/wakatime/${widget}`}
      data-primary-cta={canPreview ? PRIMARY_CTA : undefined}
    >
      <h2>{widget}</h2>
      {canPreview && <p>Configure this WakaTime card in the Playground.</p>}
    </section>
  );
}
