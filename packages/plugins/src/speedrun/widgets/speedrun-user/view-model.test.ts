import { describe, expect, it, vi } from "vitest";
import { NO_USER, userViewModel } from "./view-model.js";

describe("speedrun userViewModel", () => {
  it("reads the name without fetching", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(
      userViewModel({ user: { id: "abc", name: "Zelda", role: "user" } }),
    ).toEqual({ empty: false, title: "", name: "Zelda", role: "user" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("does not invent a user when the dump omits one", () => {
    expect(userViewModel({ pbs: [] })).toEqual({ empty: true, title: NO_USER });
    expect(userViewModel({ user: { id: "abc", name: "Zelda" } })).toEqual({
      empty: false,
      title: "",
      name: "Zelda",
    });
  });
});
