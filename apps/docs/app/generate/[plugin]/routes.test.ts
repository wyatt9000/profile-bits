import { describe, expect, it, vi } from "vitest";
import { editorRequest } from "@/src/editor/route-state";
import GenerateWidgetPage, {
  generateStaticParams as widgetParams,
} from "./[widget]/page";
import GeneratePackPage, { generateStaticParams as packParams } from "./page";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("Not found");
  },
}));

describe("generate catalog routes", () => {
  it("uses dynamic routes only for packs without explicit pages", async () => {
    expect(packParams()).toHaveLength(14);
    expect(packParams()).toContainEqual({ plugin: "steam" });
    expect(packParams()).not.toContainEqual({ plugin: "github" });
    expect(widgetParams({ params: { plugin: "steam" } })).toEqual([
      { widget: "player" },
      { widget: "recent" },
    ]);
    expect(
      await GeneratePackPage({ params: Promise.resolve({ plugin: "steam" }) }),
    ).toMatchObject({ props: { "data-plugin": "steam" } });
  });

  it("uses the requested pack and widget regardless of query scope", async () => {
    expect(
      await GenerateWidgetPage({
        params: Promise.resolve({ plugin: "steam", widget: "recent" }),
      }),
    ).toMatchObject({
      props: { "data-plugin": "steam", "data-widget": "recent" },
    });
    expect(
      editorRequest("/generate/steam/recent", "plugin=github&widget=stats"),
    ).toMatchObject({ scope: "widget", plugin: "steam", widget: "recent" });
    await expect(
      GenerateWidgetPage({
        params: Promise.resolve({ plugin: "steam", widget: "stats" }),
      }),
    ).rejects.toThrow("Not found");
  });
});
