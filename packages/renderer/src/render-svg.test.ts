import { container, text } from "@takumi-rs/helpers";
import { expect, it } from "vitest";
import { renderSvg } from "./render-svg.js";
import { cardDescription } from "./svg-description.js";

it("shares the card alternative with raster previews and excludes decorative geometry", async () => {
  const node = container({
    children: [
      text("Zero · 0"),
      container({
        attributes: { "aria-hidden": "true" },
        children: [text("█")],
      }),
      container({
        attributes: { "aria-label": "Label & value" },
        children: [text("Label…")],
      }),
      container({ style: { opacity: 0 }, children: [text("Invisible")] }),
    ],
  });
  expect(cardDescription(node)).toBe("Zero · 0 · Label & value");
  expect(await renderSvg(node)).toContain(
    "<title>Zero · 0</title><desc>Zero · 0 · Label &amp; value</desc>",
  );
});

it("describes outlined text in reading order without interpreting markup or replacement patterns", async () => {
  const svg = await renderSvg(
    container({
      children: [
        text("A & B"),
        container({
          attributes: { "aria-label": "Full title 春" },
          children: [text("Short…")],
        }),
        container({ children: [text("</desc><script>$&</script> ☀")] }),
        container({
          style: { display: "none" },
          children: [text("hidden label")],
        }),
      ],
    }),
  );
  expect(svg).toContain("<title>A &amp; B</title>");
  expect(svg).toContain(
    "<desc>A &amp; B · Full title 春 · &lt;/desc&gt;&lt;script&gt;$&amp;&lt;/script&gt; ☀</desc>",
  );
  expect(svg).not.toMatch(/<script|hidden label|<text\b/);
  expect(svg.match(/<desc>/g)).toHaveLength(1);
});
