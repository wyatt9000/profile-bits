import { discoverySettings, discoveryUrls } from "@/lib/discovery";
import { docsSource } from "@/lib/docs-source";

// Vercel serves a prerendered empty sitemap as 200. Preserve the preview's 404.
export const dynamic = "force-dynamic";

export function GET(): Response {
  const { origin } = discoverySettings();
  if (!origin) return new Response(null, { status: 404 });

  const urls = discoveryUrls(
    docsSource.getPages().map((page) => page.url),
    origin,
  );
  const entries = urls.map((url) => `  <url><loc>${url}</loc></url>`);
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
