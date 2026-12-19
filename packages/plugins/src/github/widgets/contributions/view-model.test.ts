import { describe, expect, it, vi } from "vitest";
import { githubDumpFromFixtures } from "../github-dump.fixture.js";
import { dumpCalendar } from "../select-dump.js";
import {
  CONTRIBUTIONS_MAX_WEEKS,
  contributionStreaks,
  contributionsViewModel,
} from "./view-model.js";
import { NO_CONTRIBUTION_DATA } from "./widget.js";

describe("contributionsViewModel dump select", () => {
  it("selects calendar weeks, total, and streaks without HTTP", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const dump = githubDumpFromFixtures();
    const model = contributionsViewModel(dump, "2026-01-12", true);
    const calendar = dumpCalendar(dump);

    expect(calendar?.totalContributions).toBe(1600);
    expect(calendar?.weeks).toHaveLength(2);
    expect(model.empty).toBe(false);
    expect(model.login).toBe("octocat");
    expect(model.weeks).toEqual([
      {
        days: [
          { date: "2026-01-04", count: 3, weekday: 0 },
          { date: "2026-01-05", count: 1, weekday: 1 },
        ],
      },
      {
        days: [{ date: "2026-01-11", count: 0, weekday: 0 }],
      },
    ]);
    expect(model.chips).toEqual([
      { label: "Total", value: "1.6k" },
      { label: "Streak as of 2026-01-12 UTC", value: "0 days" },
      { label: "Longest", value: "2 days" },
    ]);
    expect(CONTRIBUTIONS_MAX_WEEKS).toBe(53);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it.each([
    { count: 0, value: "0 days" },
    { count: 1, value: "1 day" },
  ])("shows a real $count total and $value streaks", ({ count, value }) => {
    const calendar = {
      totalContributions: count,
      weeks: [
        {
          contributionDays: [
            { date: "2026-01-04", weekday: 0, contributionCount: count },
          ],
        },
      ],
    };
    expect(
      contributionsViewModel({ calendar }, "2026-01-05", true).chips,
    ).toEqual([
      { label: "Total", value: String(count) },
      { label: "Streak as of 2026-01-05 UTC", value },
      { label: "Longest", value },
    ]);
  });

  it("does not invent 0 when the calendar dump is omitted", () => {
    expect(contributionsViewModel({}).empty).toBe(true);
    expect(contributionsViewModel({}).chips).toEqual([]);
    expect(contributionsViewModel({}).weeks).toEqual([]);
    expect(contributionsViewModel({ contributions: 1600 }).empty).toBe(true);
    expect(NO_CONTRIBUTION_DATA).toBe("No contribution data");
  });

  it("still parses when extra dump keys are present", () => {
    const dump = githubDumpFromFixtures({ heatmap: { weeks: 52 } });
    expect(() => contributionsViewModel(dump, undefined, true)).not.toThrow();
    expect(contributionsViewModel(dump, undefined, true).login).toBe("octocat");
    expect(contributionsViewModel(dump, undefined, true).empty).toBe(false);
  });

  it("slices to the last 53 weeks", () => {
    const weeks = Array.from({ length: 60 }, (_, week) => ({
      contributionDays: [
        {
          date: `2025-01-${String((week % 28) + 1).padStart(2, "0")}`,
          contributionCount: 1,
          weekday: 0,
        },
      ],
    }));
    const model = contributionsViewModel(
      {
        user: { login: "octocat" },
        calendar: { totalContributions: 60, weeks },
      },
      undefined,
      true,
    );
    expect(model.weeks).toHaveLength(53);
    expect(model.empty).toBe(false);
  });

  it("never substitutes a sample account or a total from a partial calendar", () => {
    const calendar = { weeks: [{ days: [{ date: "2026-01-01", count: 0 }] }] };
    const model = contributionsViewModel({ calendar }, "2026-01-01", true);
    expect(model.login).toBe("GitHub");
    expect(model.chips.some(({ label }) => label === "Total")).toBe(false);
    expect(model.weeks[0]?.days[0]?.count).toBe(0);
    expect(
      contributionsViewModel({ calendar }, "2026-01-01", false),
    ).toMatchObject({
      empty: true,
      chips: [],
      weeks: [],
    });
  });
});

describe("contributionStreaks", () => {
  it("keeps yesterday's streak until a full day passes and never presents stale data as current", () => {
    const days = [
      { date: "2026-11-01", count: 1 },
      { date: "2026-11-02", count: 2 },
      { date: "2026-11-03", count: 0 },
    ];
    expect(contributionStreaks(days, "2026-11-03")).toEqual({
      current: 2,
      longest: 2,
    });
    expect(contributionStreaks(days, "2026-12-09")).toEqual({
      current: 0,
      longest: 2,
    });
  });
  it("counts current and longest streaks with date adjacency", () => {
    expect(
      contributionStreaks(
        [
          { date: "2026-01-04", count: 3 },
          { date: "2026-01-05", count: 1 },
          { date: "2026-01-11", count: 0 },
        ],
        "2026-01-11",
      ),
    ).toEqual({ current: 0, longest: 2 });
    expect(
      contributionStreaks(
        [
          { date: "2026-01-04", count: 1 },
          { date: "2026-01-05", count: 2 },
          { date: "2026-01-06", count: 3 },
        ],
        "2026-01-06",
      ),
    ).toEqual({ current: 3, longest: 3 });
    expect(
      contributionStreaks(
        [
          { date: "2026-01-04", count: 1 },
          { date: "2026-01-11", count: 1 },
        ],
        "2026-01-11",
      ),
    ).toEqual({ current: 1, longest: 1 });
    expect(
      contributionStreaks(
        [
          { date: "2026-01-04", count: 1 },
          { date: "2026-01-05", count: 1 },
          { date: "2026-01-06", count: 0 },
        ],
        "2026-01-05",
      ),
    ).toEqual({ current: 2, longest: 2 });
  });
});
