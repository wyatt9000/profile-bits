/** The editable starter and the rendered showcase use the same public snapshot. */
export const PROFILE_BITS_REPOSITORY = "wyatt9000/profile-bits";
export const PROFILE_BITS_SNAPSHOT_DATE = "2026-12-19";

export const PROFILE_BITS_REPO_OPTIONS = {
  repo: PROFILE_BITS_REPOSITORY,
  avatar: false,
  include: ["language", "license"],
} as const;

export const PROFILE_BITS_REPO_PATH = `/generate/github/repo?${new URLSearchParams(
  {
    options: JSON.stringify({ repo: PROFILE_BITS_REPO_OPTIONS }),
  },
)}`;
