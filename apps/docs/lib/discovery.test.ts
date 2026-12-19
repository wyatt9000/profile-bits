import { afterEach, describe, expect, it, vi } from "vitest";
import {
  discoveryMetadata,
  discoverySettings,
  discoveryUrls,
  rootDiscoveryMetadata,
} from "./discovery";

const origin = "https://profile-bits.example";
const shareImage = {
  url: `${origin}/brand/social-preview.png`,
  width: 1200,
  height: 630,
  alt: "Profile Bits — Turn data into images",
};

afterEach(() => vi.unstubAllEnvs());

describe("site discovery", () => {
  it("does not infer an origin and does not opt an existing site out of indexing", () => {
    expect(discoverySettings({ HOST: "untrusted.example" })).toEqual({
      noindex: false,
    });
  });

  it("gives preview exclusion precedence over a public origin", () => {
    expect(
      discoverySettings({
        PROFILE_BITS_DOCS_ORIGIN: origin,
        PROFILE_BITS_DOCS_NOINDEX: "1",
      }),
    ).toEqual({ noindex: true });
  });

  it.each([
    "http://profile-bits.example",
    "https://profile-bits.example/docs",
    "https://profile-bits.example?foo=bar",
    "https://profile-bits.example#top",
    "https://profile-bits.example:1234",
    "https://user:pass@profile-bits.example",
    "https://127.0.0.1",
    "https://localhost.",
    "https://preview.localhost",
  ])("rejects a value that is not a public serving origin: %s", (value) => {
    expect(() =>
      discoverySettings({ PROFILE_BITS_DOCS_ORIGIN: value }),
    ).toThrow("public HTTPS origin");
  });

  it.each([origin, "https://profile-bits.test"])(
    "accepts a reserved build origin: %s",
    (value) => {
      expect(discoverySettings({ PROFILE_BITS_DOCS_ORIGIN: value })).toEqual({
        noindex: false,
        origin: value,
      });
    },
  );

  it("only promotes reviewed paths that still exist in the docs source", () => {
    const urls = discoveryUrls(
      ["/docs/github", "/docs/extra", "/docs/github"],
      origin,
    );
    expect(urls).toContain(`${origin}/docs/github`);
    expect(urls).not.toContain(`${origin}/docs/quickstart`);
    expect(urls).not.toContain(`${origin}/docs/extra`);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("keeps cohort canonicals and sets page-specific social identity with the brand art", () => {
    vi.stubEnv("PROFILE_BITS_DOCS_ORIGIN", `${origin}/`);
    vi.stubEnv("PROFILE_BITS_DOCS_NOINDEX", undefined);
    const page = discoveryMetadata(
      "/generate/github/stats",
      "Stats",
      "Description",
    );
    expect(page.alternates?.canonical).toBe(`${origin}/generate/github/stats`);
    expect(page.openGraph).toEqual({
      type: "website",
      url: page.alternates?.canonical,
      siteName: "Profile Bits",
      title: "Stats",
      description: "Description",
      images: [shareImage],
    });
    expect(page.twitter).toEqual({
      card: "summary_large_image",
      title: "Stats",
      description: "Description",
      images: [shareImage],
    });
  });

  it("provides inheritable social art and site identity without a sitewide canonical or og:url", () => {
    vi.stubEnv("PROFILE_BITS_DOCS_ORIGIN", origin);
    vi.stubEnv("PROFILE_BITS_DOCS_NOINDEX", undefined);
    expect(rootDiscoveryMetadata("profile-bits", "Site description")).toEqual({
      metadataBase: new URL(origin),
      openGraph: {
        type: "website",
        siteName: "Profile Bits",
        title: "profile-bits",
        description: "Site description",
        images: [shareImage],
      },
      twitter: {
        card: "summary_large_image",
        title: "profile-bits",
        description: "Site description",
        images: [shareImage],
      },
    });
    expect(
      discoveryMetadata("/generate/github/demo", "Demo", "Description"),
    ).toEqual({ title: "Demo", description: "Description" });
  });

  it("does not publish social metadata or canonicals without an explicit origin", () => {
    vi.stubEnv("PROFILE_BITS_DOCS_ORIGIN", undefined);
    vi.stubEnv("PROFILE_BITS_DOCS_NOINDEX", undefined);
    expect(rootDiscoveryMetadata("profile-bits", "Site description")).toEqual(
      {},
    );
    expect(discoveryMetadata("/", "Home", "Description")).toEqual({
      title: "Home",
      description: "Description",
    });
  });

  it("publishes only the noindex directive when a preview also has an origin", () => {
    vi.stubEnv("PROFILE_BITS_DOCS_ORIGIN", origin);
    vi.stubEnv("PROFILE_BITS_DOCS_NOINDEX", "1");
    expect(rootDiscoveryMetadata("profile-bits", "Site description")).toEqual({
      robots: { index: false },
    });
    expect(discoveryMetadata("/", "Home", "Description")).toEqual({
      title: "Home",
      description: "Description",
    });
  });
});
