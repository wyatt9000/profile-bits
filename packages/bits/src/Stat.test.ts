import { fromJsx } from "@profile-bits/renderer";
import { createElement } from "react";
import { expect, it } from "vitest";
import { Stat } from "./Stat.js";

it.each([
  { sizes: {}, label: 10, value: 16 },
  { sizes: { labelSize: 15, valueSize: 22 }, label: 15, value: 22 },
])(
  "keeps zero and renders Stat at $label and $value px",
  async ({ sizes, label, value }) => {
    const node = await fromJsx(
      createElement(Stat, { label: "Issues", value: 0, ...sizes }),
    );
    expect(node).toMatchObject({
      children: [
        { text: "Issues", style: { fontSize: label } },
        { text: "0", style: { fontSize: value, fontWeight: 700 } },
      ],
    });
  },
);
