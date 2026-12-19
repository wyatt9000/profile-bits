import type { Metadata } from "next";

const siteName = "Profile Bits";

// Editorial cohort, not the generated route inventory. Keep new widgets out of
// discovery until their page has reviewed, standalone content.
const discoveryPaths = new Set([
  "/",
  "/docs",
  "/docs/configuration",
  "/docs/generator",
  "/docs/github",
  "/docs/playground",
  "/docs/quickstart",
  "/generate/catalog",
  "/generate/github/stats",
  "/generate/showcase",
]);

export function discoverySettings(
  env: Readonly<Record<string, string | undefined>> = process.env,
) {
  if (env.PROFILE_BITS_DOCS_NOINDEX === "1") return { noindex: true };

  const value = env.PROFILE_BITS_DOCS_ORIGIN?.trim();
  if (!value) return { noindex: false };

  const url = URL.parse(value);
  if (
    url?.protocol !== "https:" ||
    (value !== url.origin && value !== `${url.origin}/`) ||
    url.port ||
    !url.hostname.includes(".") ||
    /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) ||
    url.hostname === "localhost." ||
    /\.(?:localhost|local)\.?$/.test(url.hostname)
  ) {
    throw new Error("PROFILE_BITS_DOCS_ORIGIN must be a public HTTPS origin");
  }
  return { noindex: false, origin: url.origin };
}

export function discoveryUrls(docPaths: readonly string[], origin: string) {
  return [...discoveryPaths]
    .filter((path) => !path.startsWith("/docs") || docPaths.includes(path))
    .sort()
    .map((path) => new URL(path, origin).href);
}

function socialMetadata(
  origin: string,
  title: string,
  description: string,
  url?: string,
): Pick<Metadata, "openGraph" | "twitter"> {
  const image = {
    url: new URL("/brand/social-preview.png", origin).href,
    width: 1200,
    height: 630,
    alt: "Profile Bits — Turn data into images",
  };
  return {
    openGraph: {
      type: "website",
      ...(url ? { url } : {}),
      siteName,
      title,
      description,
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export function rootDiscoveryMetadata(
  title: string,
  description: string,
): Metadata {
  const { origin, noindex } = discoverySettings();
  if (noindex) return { robots: { index: false } };
  if (!origin) return {};

  return {
    metadataBase: new URL(origin),
    // The default card is inherited; only canonical pages set og:url.
    ...socialMetadata(origin, title, description),
  };
}

export function discoveryMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  const { origin } = discoverySettings();
  if (!origin || !discoveryPaths.has(path)) return { title, description };

  const url = new URL(path, origin).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    ...socialMetadata(origin, title, description, url),
  };
}
