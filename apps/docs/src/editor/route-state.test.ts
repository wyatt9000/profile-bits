import { describe, expect, it } from "vitest";
import { PREVIEW_PACK_DESCRIPTORS } from "../preview/preview-registry";
import {
  editorHref,
  editorMode,
  editorRequest,
  editorRoute,
  editorSettingsQuery,
} from "./route-state";

const origin = "https://profile-bits.invalid";

describe("editor route state", () => {
  it.each(PREVIEW_PACK_DESCRIPTORS)(
    "validates registered routes for $id",
    ({ id, widgets }) => {
      for (const entry of ["generate", "playground"]) {
        expect(editorRoute(`/${entry}/${id}`)).toMatchObject({ plugin: id });
        for (const widget of widgets)
          expect(
            editorRequest(
              `/${entry}/${id}/${widget}`,
              "plugin=wrong&widget=wrong",
            ),
          ).toMatchObject({ plugin: id, widget });
      }
    },
  );

  it("keeps legacy pack defaults distinct but preserves explicit selection across modes and entries", () => {
    const path = "/generate/github";
    const legacy = "/playground/github";
    expect(editorRequest(path, "")).toMatchObject({
      enabled: ["demo", "stats", "languages"],
    });
    expect(editorRequest(legacy, "")).toMatchObject({ enabled: ["demo"] });
    const request = editorRequest(path, 'enabled=["languages","stats"]&user=');
    if (!request) throw new Error("Expected a registered route");
    for (const destination of [path, legacy]) {
      const url = new URL(
        editorHref(destination, request, "repository"),
        origin,
      );
      expect(
        editorRequest(url.pathname, editorSettingsQuery(url.search)),
      ).toEqual(request);
      expect(editorMode(url.pathname, url.searchParams)).toBe("repository");
    }
  });

  it("preserves explicit empty selection and filters options outside the route", () => {
    expect(
      editorRequest(
        "/playground/http",
        'enabled=[]&options={"stats":{"animate":true},"animated":false}',
      ),
    ).toMatchObject({ enabled: [], options: { animated: false } });
    expect(editorRequest("/generate/github/feed", "")).toBeUndefined();
    expect(editorRequest("/generate/bits/Bar", "")).toBeUndefined();
  });
});
