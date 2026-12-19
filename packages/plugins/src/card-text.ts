const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

// Widest advance at 400, 600 or 700 for printable ASCII starting at U+0020.
// Measured with getRenderer().measure at 1000 px on the vendored Geist faces.
const GEIST_ADVANCE = [
  250, 257, 390, 589, 670, 825, 706, 203, 323, 323, 430, 570, 236, 419, 236,
  522, 693, 449, 653, 650, 656, 671, 627, 544, 664, 631, 311, 311, 550, 552,
  550, 591, 962, 730, 703, 734, 716, 622, 604, 738, 721, 300, 627, 689, 589,
  915, 750, 776, 672, 769, 697, 681, 599, 703, 730, 1015, 688, 631, 594, 390,
  501, 390, 461, 561, 278, 594, 634, 598, 634, 605, 447, 634, 611, 281, 331,
  647, 313, 900, 611, 618, 634, 634, 425, 570, 445, 607, 609, 849, 650, 586,
  583, 408, 294, 408, 523,
];
const ELLIPSIS_ADVANCE = 695;
// Union of character ranges in the vendored Geist 400, 600 and 700 cmap
// tables (identical for these faces). Never split an unsupported grapheme.
const MISSING_GLYPH =
  // biome-ignore lint/suspicious/noMisleadingCharacterClass: These are independent cmap ranges including combining marks.
  /[^\u0020-\u007e\u00a0-\u00ac\u00ae-\u0113\u0116-\u012b\u012e-\u0137\u0139-\u013e\u0141-\u0148\u014a-\u014d\u0150-\u017e\u018f\u0192\u01a0-\u01a1\u01af-\u01b0\u01cd-\u01ce\u01e4-\u01e9\u0218-\u021b\u0237\u0259\u02b9\u02bc\u02c6-\u02c8\u02d8-\u02dd\u0300-\u0304\u0306-\u030c\u0312\u031b\u0323\u0326-\u0328\u0335-\u0338\u039b\u03a9\u03bb-\u03bc\u03c0\u03c9\u0400-\u045f\u0462-\u0463\u046a-\u046b\u0472-\u0475\u0490-\u0493\u0496-\u0497\u049a-\u049b\u04a2-\u04a3\u04ae-\u04b3\u04b6-\u04b7\u04ba-\u04bb\u04c0\u04cf\u04d8-\u04d9\u04e2-\u04e3\u04e8-\u04e9\u04ee-\u04ef\u0e3f\u1e20-\u1e21\u1e80-\u1e85\u1e9e\u1ea0-\u1ef9\u2013-\u2014\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u2028-\u2029\u2030\u2032-\u2033\u2039-\u203a\u2044\u2070\u2074-\u2079\u2080-\u2089\u20aa\u20ac\u20b1\u20b4\u20b9\u20bd\u2116-\u2117\u2122\u2153-\u2155\u215b-\u215e\u2190-\u2199\u219d\u21a9-\u21aa\u21b0-\u21b1\u21b3-\u21b5\u21e4-\u21e5\u21e7\u2202\u2206\u220f\u2211-\u2212\u221a\u221e\u222b\u2236\u2248\u2260\u2264-\u2265\u2460-\u2468\u24ea\u24ff\u25b2-\u25b3\u25b6-\u25b7\u25bc-\u25bd\u25c0-\u25c1\u25ca-\u25cc\u25cf\u2639-\u263a\u2776-\u277e\u3003\u301c\ua78b-\ua78c\uf8ff\ufb01-\ufb02]/u;

/** Budget in pixels before shaping. Leave whole graphemes and an explicit ellipsis. */
export function fitCardText(
  value: string,
  width: number,
  fontSize: number,
): string {
  const label = value.replace(/\s+/gu, " ").trim().normalize("NFC");
  const budget = ((width - 2) * 1000) / fontSize;
  let used = 0;
  let cutoff = 0;
  let visible = "";
  let missing = false;
  for (const { segment } of characters.segment(label)) {
    const unsupported = MISSING_GLYPH.test(segment);
    if (unsupported && missing) continue;
    missing = unsupported;
    const token = missing ? "[?]" : segment;
    for (const char of token) {
      used += GEIST_ADVANCE[char.charCodeAt(0) - 32] ?? 1250;
    }
    if (used > budget) return `${visible.slice(0, cutoff).trimEnd()}…`;
    visible += token;
    if (used + ELLIPSIS_ADVANCE <= budget) cutoff = visible.length;
  }
  return visible;
}

/** Normalize one card label without splitting a visible character. */
export function boundedCardText(value: string, limit: number): string {
  const normalized = value.replace(/\s+/gu, " ").trim();
  let count = 0;
  let cutoff = 0;
  for (const { index } of characters.segment(normalized)) {
    if (count === limit) {
      return `${normalized.slice(0, cutoff).trimEnd()}…`;
    }
    cutoff = index;
    count++;
  }
  return normalized;
}
