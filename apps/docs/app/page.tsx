import { HomeLayout } from "fumadocs-ui/layouts/home";
import Image from "next/image";
import Link from "next/link";
import { discoveryMetadata, discoverySettings } from "@/lib/discovery";
import { baseOptions } from "@/lib/layout.shared";
import {
  PROFILE_BITS_REPO_PATH,
  PROFILE_BITS_REPOSITORY,
  PROFILE_BITS_SNAPSHOT_DATE,
} from "@/src/preview/profile-bits-example";

const snapshotDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
}).format(new Date(PROFILE_BITS_SNAPSHOT_DATE));

export const metadata = discoveryMetadata(
  "/",
  "Make a data card",
  "Make images from GitHub activity, RSS feeds, or your own data for READMEs and slides. Explore examples and customize a card in your browser.",
);

const examples = [
  {
    title: "GitHub contributions",
    description: "A calendar of contributions and streaks.",
    href: "/generate/github/contributions",
    image: "/showcase/readme-showcase-contributions.png",
  },
  {
    title: "Latest article",
    description: "The newest post from an RSS feed.",
    href: "/generate/rss/latest",
    image: "/showcase/readme-showcase-latest.png",
  },
  {
    title: "Coding activity",
    description: "Time spent coding by language or project.",
    href: "/generate/wakatime/coding",
    image: "/showcase/readme-showcase-coding.png",
  },
] as const;

const tools = [
  { title: "Try GitHub stats", href: "/generate/github/stats" },
  {
    title: "Use your own JSON",
    href: "/generate/http/json?dashboard=metric",
  },
  { title: "Repository setup", href: "/playground/github" },
] as const;

export default function HomePage() {
  const { origin } = discoverySettings();
  const website = origin && {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Profile Bits",
    url: `${origin}/`,
  };

  return (
    <HomeLayout {...baseOptions()}>
      {website && (
        <script type="application/ld+json">
          {JSON.stringify(website).replace(/</g, "\\u003c")}
        </script>
      )}
      <div className="docs-home">
        <section className="docs-hero" aria-labelledby="home-title">
          <div className="docs-hero-copy">
            <h1 id="home-title">Make a data card.</h1>
            <p>
              Make images from GitHub activity, RSS feeds, or your own data.
              Download them for a README or slide.
            </p>
            <div className="docs-hero-actions">
              <Link className="docs-home-primary" href={PROFILE_BITS_REPO_PATH}>
                Edit this repo card
              </Link>
              <Link className="docs-home-link" href="/docs/quickstart">
                Quick start
              </Link>
            </div>
          </div>
          <figure className="docs-hero-sample">
            <div className="docs-hero-canvas">
              <Image
                src="/showcase/profile-bits-repo.svg"
                alt={`Project snapshot ${PROFILE_BITS_REPOSITORY}. Language: TypeScript. License: MIT`}
                width={480}
                height={160}
                loading="eager"
                unoptimized
              />
            </div>
            <figcaption>
              <a href={`https://github.com/${PROFILE_BITS_REPOSITORY}`}>
                {PROFILE_BITS_REPOSITORY}
              </a>
              <span>
                Public GitHub snapshot ·{" "}
                <time dateTime={PROFILE_BITS_SNAPSHOT_DATE}>
                  {snapshotDate}
                </time>
              </span>
            </figcaption>
          </figure>
        </section>
        <section className="docs-gallery" aria-labelledby="gallery-title">
          <div className="docs-gallery-header">
            <div>
              <h2 id="gallery-title">Explore example cards</h2>
              <p>
                Pick a card to edit its data and style. Use Repository setup to
                refresh it with GitHub Actions.
              </p>
            </div>
            <Link className="docs-home-link" href="/generate/catalog">
              Browse all widgets
            </Link>
          </div>
          <ul className="docs-gallery-grid">
            {examples.map(({ title, description, href, image }) => (
              <li key={href}>
                <Link href={href}>
                  <div className="docs-gallery-art">
                    <Image
                      src={image}
                      alt=""
                      width={480}
                      height={160}
                      unoptimized
                    />
                  </div>
                  <div className="docs-gallery-caption">
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Link className="docs-home-link" href="/generate/showcase">
            See light and dark examples
          </Link>
        </section>
        <section className="docs-portfolio" aria-labelledby="portfolio-title">
          <div className="docs-portfolio-copy">
            <h2 id="portfolio-title">
              One file for your README and your slides
            </h2>
            <p>
              We rendered our repository and catalog into this dashboard. The
              project README and example slide use the same PNG.
            </p>
            <Link
              className="docs-home-link"
              href="/generate/github?dashboard=portfolio"
            >
              Try a sample dashboard
            </Link>
          </div>
          <figure>
            <p>
              Profile Bits <span>Catalog snapshot</span>
            </p>
            <a
              href="/showcase/profile-bits-dashboard.png"
              aria-label="Open the Profile Bits dashboard at full size"
            >
              <Image
                src="/showcase/profile-bits-dashboard.png"
                unoptimized
                width={968}
                height={328}
                alt="Profile Bits project snapshot. TypeScript, MIT, 43 registered widgets, 18 first-party packs, and 47 named themes."
              />
            </a>
          </figure>
        </section>
        <nav className="docs-home-tools" aria-label="Explore Profile Bits">
          {tools.map(({ href, title }) => (
            <Link className="docs-home-link" key={href} href={href}>
              {title}
            </Link>
          ))}
        </nav>
      </div>
    </HomeLayout>
  );
}
