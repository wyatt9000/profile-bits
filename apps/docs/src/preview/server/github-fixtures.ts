import contributions from "../../../../../packages/integrations/src/github/fixtures/contributions.json";
import repository from "../../../../../packages/integrations/src/github/fixtures/repo.json";
import {
  parseGithubContributionCalendar,
  parseGithubRepository,
} from "../../../../../packages/integrations/src/github/payload";
import {
  PROFILE_BITS_REPOSITORY,
  PROFILE_BITS_SNAPSHOT_DATE,
} from "../profile-bits-example";

export const galleryAsOf = "2026-01-11";
export const fixtureRepository = parseGithubRepository(repository);
export const fixtureCalendar = parseGithubContributionCalendar(contributions);

// Public metadata was verified at the snapshot date. The description uses
// the shorter project wording in this repository's README to fit the card.
export const profileBitsRepositorySnapshot = {
  fullName: PROFILE_BITS_REPOSITORY,
  name: "profile-bits",
  htmlUrl: `https://github.com/${PROFILE_BITS_REPOSITORY}`,
  asOf: PROFILE_BITS_SNAPSHOT_DATE,
  description: "Data cards for READMEs and slides.",
  stargazersCount: 0,
  forksCount: 0,
  openIssuesCount: 0,
  language: "TypeScript",
  license: "MIT",
};
