import { describe, expect, it, vi } from "vitest";
import { NO_PROFILE, profileViewModel } from "./view-model.js";

describe("exercism profileViewModel", () => {
  it("reads a zero completion without fetching", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(
      profileViewModel({ profile: { handle: "iHiD", completed: 0, total: 4 } }),
    ).toEqual({ empty: false, title: "", handle: "iHiD", value: 0 });
    expect(
      profileViewModel({ profile: { handle: "iHiD", completed: 1, total: 4 } }),
    ).toMatchObject({ empty: false, value: 25 });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("does not invent a percent when total is omitted or zero", () => {
    expect(
      profileViewModel({ profile: { handle: "iHiD", completed: 1 } }),
    ).toEqual({ empty: true, title: NO_PROFILE });
    expect(
      profileViewModel({ profile: { handle: "iHiD", completed: 0, total: 0 } }),
    ).toEqual({ empty: true, title: NO_PROFILE });
    expect(profileViewModel({})).toEqual({ empty: true, title: NO_PROFILE });
  });
});
