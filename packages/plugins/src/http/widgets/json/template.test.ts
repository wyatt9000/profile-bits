import { expect, it } from "vitest";
import { jsonTemplate } from "./template.js";

it.each([0, false])(
  "gives the selected metric its label and actual value %s",
  (value) => {
    expect(
      jsonTemplate({ value: { Checks: value }, empty: false }),
    ).toMatchObject({
      children: [{ text: "Checks" }, { text: String(value) }],
    });
  },
);

it("summarizes rows that did not fit", () => {
  expect(
    jsonTemplate({ value: { a: 0, b: 1, c: 2, d: 3, e: 4 }, empty: false }),
  ).toMatchObject({
    children: expect.arrayContaining([
      expect.objectContaining({ text: "+ 2 more" }),
    ]),
  });
});
