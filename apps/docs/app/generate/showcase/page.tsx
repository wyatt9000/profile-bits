import { formatDuration } from "@profile-bits/bits";
import {
  CODING_INCLUDE_DEFAULT,
  CODING_LIMIT_DEFAULT,
} from "@profile-bits/core";
import {
  selectCodingPayload,
  WakatimeStatsEnvelopeSchema,
} from "@profile-bits/integrations";
import { toCodingViewModel } from "@profile-bits/plugins";
import { discoveryMetadata } from "@/lib/discovery";
import { PaletteLink } from "@/src/generate/palette-link";
import {
  fixtureCalendar,
  fixtureRepository,
  galleryAsOf,
} from "@/src/preview/server/github-fixtures";
import { loadRssPreviewItems } from "@/src/preview/server/rss-fixtures";
import type { WidgetPreviewRequest } from "@/src/preview/types";
import wakatimeWeek from "../../../../../packages/integrations/src/wakatime/fixtures/last_7_days.json";
import { contributionStreaks } from "../../../../../packages/plugins/src/github/widgets/contributions/view-model";
import { latestViewModel } from "../../../../../packages/plugins/src/rss/widgets/latest/view-model";

export const metadata = discoveryMetadata(
  "/generate/showcase",
  "GitHub Profile README Card Examples",
  "See GitHub project, latest article, contribution, and WakaTime cards in light and dark themes, then configure the examples for your own README.",
);

const fixtureDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function summarizeContributions(): string {
  if (!fixtureCalendar) return "Sample contribution data is unavailable.";

  const { weeks, totalContributions } = fixtureCalendar;
  const total = `Total reported by the fixture: ${totalContributions.toLocaleString("en-US")} contributions.`;
  const days = weeks.flatMap(({ contributionDays }) =>
    contributionDays.map(({ date, contributionCount }) => ({
      date,
      count: contributionCount,
    })),
  );
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return `${total} No dated entries in the sample.`;

  const range = fixtureDate.formatRange(
    new Date(first.date),
    new Date(last.date),
  );
  const { current, longest } = contributionStreaks(days, galleryAsOf);
  const activeDates = days
    .filter(({ count }) => count > 0)
    .map(
      ({ date, count }) =>
        `${fixtureDate.format(new Date(date))} (${count} ${count === 1 ? "contribution" : "contributions"})`,
    );
  return [
    `Sample entries span ${range} across ${weeks.length} calendar ${weeks.length === 1 ? "week" : "weeks"}.`,
    total,
    `Sample streaks as of ${fixtureDate.format(new Date(galleryAsOf))}: ${current} ${current === 1 ? "day" : "days"} current, ${longest} ${longest === 1 ? "day" : "days"} longest.`,
    activeDates.length > 0
      ? `Active dates: ${activeDates.join("; ")}.`
      : "No active dates in the sample.",
  ].join(" ");
}

const article = latestViewModel(loadRssPreviewItems(), 1).items[0];
const coding = toCodingViewModel(
  selectCodingPayload(
    WakatimeStatsEnvelopeSchema.parse(wakatimeWeek).data,
    CODING_INCLUDE_DEFAULT,
    CODING_LIMIT_DEFAULT,
  ),
  CODING_INCLUDE_DEFAULT,
  CODING_LIMIT_DEFAULT,
);
const codingRows = coding.slices.map(
  ({ key, rows }) =>
    `${key}: ${rows.map(({ name, totalSeconds }) => `${name} ${formatDuration(totalSeconds)}`).join(", ")}`,
);

const EXAMPLES = [
  {
    plugin: "github",
    widget: "repo",
    title: "Featured project",
    summary: fixtureRepository
      ? `${fixtureRepository.fullName}. ${fixtureRepository.description ?? ""} Stars: ${fixtureRepository.stargazersCount?.toLocaleString("en-US") ?? "unavailable"}. Forks: ${fixtureRepository.forksCount?.toLocaleString("en-US") ?? "unavailable"}. Open issues: ${fixtureRepository.openIssuesCount ?? "unavailable"}.`
      : "Featured sample GitHub repository.",
  },
  {
    plugin: "rss",
    widget: "latest",
    title: "Latest article",
    summary: article
      ? [
          article.title,
          article.source,
          article.at?.slice(0, 10),
          article.summary,
        ]
          .filter(Boolean)
          .join(" · ")
      : "Sample Atom article.",
  },
  {
    plugin: "github",
    widget: "contributions",
    title: "Contribution activity",
    summary: summarizeContributions(),
  },
  {
    plugin: "wakatime",
    widget: "coding",
    title: "Coding activity",
    summary: `${coding.windowLabel ?? "Sample WakaTime week"}. Total ${coding.totalText}. ${codingRows.join(". ")}.`,
  },
] as const satisfies readonly ({ title: string; summary: string } & Pick<
  WidgetPreviewRequest,
  "plugin" | "widget"
>)[];

export default function ProfileShowcasePage() {
  return (
    <section
      data-slot="profile-card-showcase"
      aria-labelledby="profile-card-showcase-title"
    >
      <style href="profile-bits-card-showcase" precedence="default">{`
        [data-slot="profile-card-showcase"] { display: grid; gap: 1rem; min-width: 0; }
        [data-slot="profile-card-grid"] { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 21rem), 1fr)); gap: 1rem; }
        [data-slot="profile-card-grid"] article { min-width: 0; border: 1px solid var(--color-fd-border); border-radius: 0.75rem; padding: 1rem; display: grid; align-content: start; gap: 0.6rem; }
        [data-slot="profile-card-grid"] h2, [data-slot="profile-card-grid"] p { margin: 0; }
        [data-slot="profile-card-grid"] p { font-size: 1rem; line-height: 1.5; overflow-wrap: anywhere; }
        [data-slot="profile-card-grid"] picture { min-width: 0; }
        [data-slot="profile-card-grid"] img { display: block; max-width: 100%; height: auto; border-radius: 0.375rem; }
        [data-slot="profile-card-grid"] a { width: fit-content; text-decoration: underline; }
      `}</style>
      <h1 id="profile-card-showcase-title">Profile card showcase</h1>
      <p>
        See how a featured project, latest article, contribution calendar, and
        coding activity can look in a GitHub profile README. These cards use
        sample data, not a live account. Customize an example in Image mode or
        open the same card in Repository setup to prepare your files.
      </p>
      <div data-slot="profile-card-grid">
        {EXAMPLES.map(({ plugin, widget, title, summary }) => {
          const sample = `/showcase/readme-showcase-${widget}`;
          return (
            <article key={widget}>
              <h2>{title}</h2>
              <p>{summary}</p>
              <picture>
                <source
                  media="(prefers-color-scheme: dark)"
                  srcSet={`${sample}.png`}
                />
                <img
                  alt=""
                  height={160}
                  width={480}
                  src={`${sample}-light.png`}
                />
              </picture>
              <PaletteLink href={`/generate/${plugin}/${widget}`}>
                Customize {title.toLowerCase()}
              </PaletteLink>
              <PaletteLink
                href={`/generate/${plugin}/${widget}?mode=repository`}
              >
                Set up {title.toLowerCase()} in a repository
              </PaletteLink>
            </article>
          );
        })}
      </div>
      <a href="/generate/catalog">All widgets</a>
    </section>
  );
}
