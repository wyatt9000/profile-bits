import type { MetadataRoute } from "next";
import { discoverySettings } from "@/lib/discovery";

export default function robots(): MetadataRoute.Robots {
  const { origin } = discoverySettings();
  return {
    rules: { userAgent: "*", allow: "/" },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
