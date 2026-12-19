import { HomeLayout } from "fumadocs-ui/layouts/home";
import Image from "next/image";
import Link from "next/link";
import { discoveryMetadata, discoverySettings } from "@/lib/discovery";
import { baseOptions } from "@/lib/layout.shared";

export const metadata = discoveryMetadata(
  "/",
  "Make a data card",
  "Turn GitHub stats or your own data into images for READMEs and slides. Edit a sample card or build a dashboard.",
);

const tools = [
  { title: "Browse widgets", href: "/generate/catalog" },
  { title: "View showcase", href: "/generate/showcase" },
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
              Turn GitHub stats or your own data into images for READMEs and
              slides.
            </p>
            <div className="docs-hero-actions">
              <Link className="docs-home-primary" href="/generate/github/stats">
                Edit the sample card
              </Link>
              <Link className="docs-home-link" href="/docs/quickstart">
                Quick start
              </Link>
            </div>
          </div>
          <figure className="docs-hero-sample">
            <Image
              src="/showcase/github-stats-sample.svg"
              alt="GitHub statistics for octocat. Followers: 4.0k. Repos: 8. Stars: 2.3k"
              width={480}
              height={160}
              loading="eager"
              unoptimized
            />
            <figcaption>
              <span>Sample GitHub stats</span>
              <code>stats.svg</code>
            </figcaption>
          </figure>
        </section>
        <section className="docs-portfolio" aria-labelledby="portfolio-title">
          <div>
            <div>
              <h2 id="portfolio-title">
                One file for your README and your slides
              </h2>
              <p>Two GitHub projects and two metrics from one JSON file.</p>
            </div>
            <Link
              className="docs-home-link"
              href="/generate/github?dashboard=portfolio"
            >
              Edit this dashboard
            </Link>
          </div>
          <figure>
            <p>
              Project update <span>Sample slide</span>
            </p>
            <a
              href="/showcase/portfolio.png"
              aria-label="Open portfolio.png at full size"
            >
              <Image
                src="/showcase/portfolio.png"
                unoptimized
                width={968}
                height={328}
                alt="Hello-World has 2,000 stars and Spoon-Knife has 10,000. The sample tracks 1,462 downloads and 38 builds."
              />
            </a>
          </figure>
          <code>![Project update](./portfolio.png)</code>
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
