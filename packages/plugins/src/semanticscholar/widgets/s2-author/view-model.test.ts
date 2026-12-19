import { describe, expect, it } from "vitest";
import { NO_AUTHOR, s2AuthorViewModel } from "./view-model.js";

describe("s2AuthorViewModel", () => {
  it("renders a zero citation count when the dump has it", () => {
    expect(
      s2AuthorViewModel({
        author: { authorId: "1741101", name: "Ada", citationCount: 0 },
      }),
    ).toEqual({
      empty: false,
      title: "",
      headers: ["Field", "Value"],
      rows: [
        ["Name", "Ada"],
        ["Citations", "0"],
      ],
    });
  });

  it("does not invent counts when the dump omits them", () => {
    expect(s2AuthorViewModel({ author: { authorId: "1741101" } })).toEqual({
      empty: true,
      title: NO_AUTHOR,
    });
    expect(
      s2AuthorViewModel({ author: { authorId: "1741101", name: "Ada" } }),
    ).toMatchObject({ empty: false, rows: [["Name", "Ada"]] });
  });
});
