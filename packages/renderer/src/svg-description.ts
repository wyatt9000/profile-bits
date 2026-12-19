import type { Node } from "@takumi-rs/helpers";

/** Read visible text and card alternatives in order, excluding image URLs. */
function collectLabels(node: Node, labels: string[]): void {
  if (
    node.style?.display === "none" ||
    node.style?.visibility === "hidden" ||
    node.style?.opacity === 0 ||
    node.attributes?.["aria-hidden"] === "true"
  )
    return;
  const alternative = node.attributes?.["aria-label"]?.trim();
  if (alternative) {
    labels.push(alternative);
  } else if (node.type === "text" && node.text.trim()) {
    labels.push(node.text.trim());
  } else if (node.type === "container") {
    for (const child of node.children ?? []) collectLabels(child, labels);
  }
}

function escapeXmlText(value: string): string {
  return value
    .replace(
      /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
      "\uFFFD",
    )
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function cardLabels(node: Node) {
  const labels: string[] = [];
  collectLabels(node, labels);
  return labels;
}

/** Shared text alternative for SVG and raster previews. */
export function cardDescription(node: Node): string {
  return cardLabels(node).join(" · ");
}

export function describeSvg(svg: string, node: Node): string {
  const labels = cardLabels(node);
  const title = escapeXmlText(
    node.attributes?.title?.trim() || labels[0] || "Image card",
  );
  const description = labels.length
    ? `<desc>${escapeXmlText(labels.join(" · "))}</desc>`
    : "";
  return svg.replace(
    /<svg\b[^>]*>/,
    (root) => `${root}<title>${title}</title>${description}`,
  );
}
