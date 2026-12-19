# Profile card gallery

Use a single image to compare projects or link each card to its source. The Playground showcase at `/generate/showcase` uses sample values and offers links to configure four cards.

## Project dashboard

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../apps/docs/public/showcase/portfolio-dark.png">
  <img src="../apps/docs/public/showcase/portfolio.png" alt="Sample dashboard for Hello-World and Spoon-Knife with 1,462 downloads and 38 builds" width="968">
</picture>

Open `/generate/github?dashboard=portfolio` to edit this layout. The two GitHub cards have separate project sources. Downloads and builds share a single JSON document. For a one-off image, select **Local JSON** and paste your own data. For repeatable renders, replace the placeholder address in [portfolio.yml](portfolio.yml) with an approved HTTPS endpoint that returns both fields.

Use the [paired image markup](readme-embed.md#a-paired-dashboard) in your README or put the PNG in a [slide](slide.html). The original numbers are samples.

## Featured project

<a href="https://github.com/octocat/Hello-World"><picture><source media="(prefers-color-scheme: light)" srcset="../.github/assets/github-repo-light.png"><img src="../.github/assets/github-repo.png" alt="Repository metrics for octocat/Hello-World" width="480"></picture></a>

- [octocat/Hello-World](https://github.com/octocat/Hello-World) is the project shown in this example. Its repository page provides the full description and current metrics.
- Configure `github.widgets.repo` with an explicit `owner/name`. Select the metrics that help readers evaluate the project.

## Writing

Use `rss.widgets.latest` to feature one article with its title, date, source, and available feed summary. Keep a native link beside the image, such as [read the latest Node.js post](https://nodejs.org/en/blog), so readers can open the complete article from the README.

## Activity

<picture><source media="(prefers-color-scheme: light)" srcset="../.github/assets/wakatime-coding-light.png"><img src="../.github/assets/wakatime-coding.png" alt="Sample coding activity grouped by language over the last seven days" width="480"></picture>

Use `github.widgets.contributions` for a contribution calendar or `wakatime.widgets.coding` for a dated coding breakdown. Add a short summary in plain text alongside a dense chart. Match the text to the same scope and period as the image.

[Back to Profile Bits](../README.md)
