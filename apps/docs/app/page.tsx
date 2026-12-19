import { HomeLayout } from "fumadocs-ui/layouts/home";
import Image from "next/image";
import Link from "next/link";
import { discoveryMetadata, discoverySettings } from "@/lib/discovery";
import { baseOptions } from "@/lib/layout.shared";

export const metadata = discoveryMetadata(
  "/",
  "Turn data into images you can reuse",
  "Create a GitHub card, map local JSON or arrange a dashboard. Download an image for a README, website or slide and save the layout for your next update.",
);

const exampleCards = [
  {
    id: "repo",
    alt: "Hello-World repository with 2,000 stars, 1,400 forks, and 3 open issues",
  },
  {
    id: "contributions",
    alt: "Sample for octocat with 1,600 contributions, a two-day longest streak and no current streak on January 11, 2026.",
  },
] as const;

const tools = [
  {
    title: "Download an image",
    description:
      "Pick a GitHub example, try a theme and download the file. No sign-in needed.",
    href: "/generate",
  },
  {
    title: "Use your own JSON",
    description:
      "Paste a small document or open a file. Choose a field to draw a metric in this tab.",
    href: "/generate/http/json?dashboard=metric",
  },
  {
    title: "Repository setup",
    description:
      "Connect repeatable sources, copy the YAML and refresh the files with the CLI.",
    href: "/playground/github",
  },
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
            <h1 id="home-title">
              Turn data into <span>images you can reuse.</span>
            </h1>
            <p>
              Start with a GitHub project. Add your own numbers and arrange the
              cards into a dashboard. Use the same image in a README or on a
              slide.
            </p>
            <div className="docs-hero-actions">
              <Link className="docs-home-primary" href="/generate">
                Open Playground
              </Link>
              <Link className="docs-home-secondary" href="/docs/quickstart">
                Read the quickstart
              </Link>
            </div>
          </div>
          <figure className="docs-hero-gallery">
            <figcaption>
              <span>GitHub examples</span>
              <Link href="/generate/showcase">View showcase</Link>
            </figcaption>
            {exampleCards.map(({ id, alt }) => (
              <div key={id} className="docs-hero-card">
                <Image
                  className="docs-card-light"
                  src={`/showcase/readme-showcase-${id}-light.png`}
                  alt={alt}
                  width={480}
                  height={160}
                  unoptimized
                />
                <Image
                  className="docs-card-dark"
                  src={`/showcase/readme-showcase-${id}.png`}
                  alt={alt}
                  width={480}
                  height={160}
                  unoptimized
                />
              </div>
            ))}
          </figure>
        </section>
        <nav className="docs-home-tools" aria-label="Explore Profile Bits">
          {tools.map((tool) => (
            <Link key={tool.href} href={tool.href}>
              <span className="docs-home-tool-title">
                {tool.title}
                <span aria-hidden="true">↗</span>
              </span>
              <span>{tool.description}</span>
            </Link>
          ))}
        </nav>
        <section className="docs-portfolio" aria-labelledby="portfolio-title">
          <div>
            <div>
              <h2 id="portfolio-title">
                One file for your README and your slides
              </h2>
              <p>Two GitHub projects and two fields from one JSON sample.</p>
            </div>
            <Link
              className="docs-home-primary"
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
      </div>
    </HomeLayout>
  );
}
