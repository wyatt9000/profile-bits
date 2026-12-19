import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_WORKFLOW_SETTINGS,
  WorkflowSettings,
  type WorkflowSettingsValue,
} from "./workflow-settings";

function settingsHtml(
  format: "svg" | "gif",
  value: WorkflowSettingsValue = DEFAULT_WORKFLOW_SETTINGS,
) {
  return renderToStaticMarkup(
    createElement(WorkflowSettings, { format, value, onChange: () => {} }),
  );
}

describe("WorkflowSettings", () => {
  it("exposes labeled controls and enables all delivery modes for SVG", () => {
    const html = settingsHtml("svg");

    expect(html).toContain("Workflow settings");
    expect(html).toContain(">Delivery</label>");
    expect(html).toContain(">Trigger</label>");
    expect(html).toContain("Dry run");
    expect(html).toContain('value="commit" selected');
    expect(html).toContain('value="daily" selected');
    expect(html).toContain('value="gist">Update a Gist (SVG only)');
    expect(html).not.toContain('type="password"');
    expect(html).not.toContain("PROFILE_BITS_GIST_TOKEN");
  });

  it("disables Gist for non-SVG and announces render-only output if selected", () => {
    const html = settingsHtml("gif", {
      ...DEFAULT_WORKFLOW_SETTINGS,
      output_action: "gist",
    });

    expect(html).toMatch(
      /<option[^>]*value="gist"[^>]*disabled|<option[^>]*disabled[^>]*value="gist"/,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("renders without publishing");
    expect(html).not.toContain("PROFILE_BITS_GIST_TOKEN");
  });

  it("shows the Gist credential names only when publishing to Gist", () => {
    const enabled = {
      ...DEFAULT_WORKFLOW_SETTINGS,
      output_action: "gist",
    } as const;

    expect(settingsHtml("svg", enabled)).toContain("PROFILE_BITS_GIST_TOKEN");
    expect(settingsHtml("svg", enabled)).toContain("PROFILE_BITS_GIST_ID");
    expect(settingsHtml("svg", enabled)).toContain(
      "A missing ID stops the workflow",
    );
    expect(settingsHtml("svg", { ...enabled, dry_run: true })).not.toContain(
      "PROFILE_BITS_GIST_TOKEN",
    );
  });

  it.each([
    ["none", "writes local files only"],
    ["commit", "Commits the generated files"],
    ["pull-request", "Sends generated files to a branch"],
    ["gist", "updates an existing Gist"],
  ] as const)(
    "explains the destination for %s and dry runs",
    (output_action, message) => {
      const value = { ...DEFAULT_WORKFLOW_SETTINGS, output_action };
      expect(settingsHtml("svg", value)).toContain(message);
      expect(settingsHtml("svg", { ...value, dry_run: true })).toContain(
        "writes local files only",
      );
    },
  );
});
