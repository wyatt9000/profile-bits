"use client";

import { useId } from "react";
import { Field, FieldLabel } from "@/components/ui/field";
import type { PreviewOutputFormat } from "../preview/types";
import {
  EXPORT_OUTPUT_ACTIONS,
  type ExportOutputAction,
  type ExportWorkflowTrigger,
} from "./export-workflow";

export type WorkflowSettingsValue = {
  output_action: ExportOutputAction;
  workflow_trigger: ExportWorkflowTrigger;
  dry_run?: true;
};

export const DEFAULT_WORKFLOW_SETTINGS: WorkflowSettingsValue = {
  output_action: "commit",
  workflow_trigger: "daily",
};

const DELIVERY_LABELS: Record<ExportOutputAction, string> = {
  none: "Render only",
  commit: "Commit output files",
  "pull-request": "Open a pull request",
  gist: "Update a Gist (SVG only)",
};

const WORKFLOW_SETTINGS_CSS = `
[data-slot="workflow-settings"] > summary {
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 600;
}
[data-slot="workflow-settings-fields"] {
  display: grid;
  gap: 0.625rem;
  margin-block-start: 0.625rem;
}
[data-slot="workflow-settings-fields"] select {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--color-fd-border);
  border-radius: 0.375rem;
  padding: 0.375rem 0.5rem;
  background: var(--color-fd-background);
  color: var(--color-fd-foreground);
}
[data-slot="workflow-settings-hint"] {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-fd-muted-foreground);
}
[data-slot="workflow-settings-dry-run"] {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}
[data-slot="workflow-settings"] :focus-visible {
  outline: 2px solid var(--color-fd-ring, currentColor);
  outline-offset: 2px;
}
`;

export function WorkflowSettings({
  format,
  value,
  onChange,
}: {
  format: PreviewOutputFormat;
  value: WorkflowSettingsValue;
  onChange: (value: WorkflowSettingsValue) => void;
}) {
  const id = useId();
  const canSelectGist = format === "svg";
  const gistUnavailable = !canSelectGist && value.output_action === "gist";

  return (
    <>
      <style href="profile-bits-workflow-settings" precedence="default">
        {WORKFLOW_SETTINGS_CSS}
      </style>
      <details data-slot="workflow-settings">
        <summary>Workflow settings</summary>
        <div data-slot="workflow-settings-fields">
          <Field>
            <FieldLabel htmlFor={`${id}-delivery`}>Delivery</FieldLabel>
            <select
              id={`${id}-delivery`}
              value={value.output_action}
              onChange={(event) => {
                const next = event.currentTarget.value;
                const output_action = EXPORT_OUTPUT_ACTIONS.find(
                  (action) => action === next,
                );
                if (output_action !== undefined) {
                  onChange({ ...value, output_action });
                }
              }}
            >
              {EXPORT_OUTPUT_ACTIONS.map((action) => (
                <option
                  key={action}
                  value={action}
                  disabled={action === "gist" && !canSelectGist}
                >
                  {DELIVERY_LABELS[action]}
                </option>
              ))}
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-trigger`}>Trigger</FieldLabel>
            <select
              id={`${id}-trigger`}
              value={value.workflow_trigger}
              onChange={(event) => {
                onChange({
                  ...value,
                  workflow_trigger:
                    event.currentTarget.value === "manual" ? "manual" : "daily",
                });
              }}
            >
              <option value="daily">Daily and manual</option>
              <option value="manual">Manual only</option>
            </select>
          </Field>
          <label data-slot="workflow-settings-dry-run">
            <input
              type="checkbox"
              checked={value.dry_run === true}
              onChange={(event) => {
                onChange({
                  ...value,
                  dry_run: event.currentTarget.checked ? true : undefined,
                });
              }}
            />
            Dry run
          </label>
          <p data-slot="workflow-settings-hint">
            Changes here apply to the workflow. The preview and its permalink
            use the widget settings.
          </p>
          {value.dry_run ||
          value.output_action === "none" ||
          gistUnavailable ? (
            <p data-slot="workflow-settings-hint">
              The runner writes local files only. Existing output files can be
              replaced. Save the files before the runner is discarded.
            </p>
          ) : null}
          {value.output_action === "commit" && !value.dry_run ? (
            <p data-slot="workflow-settings-hint">
              Commits the generated files to your branch. Add the README links
              yourself.
            </p>
          ) : null}
          {canSelectGist && value.output_action === "gist" && !value.dry_run ? (
            <p data-slot="workflow-settings-hint">
              The runner writes local SVG files and updates an existing Gist.
              Set the <code>PROFILE_BITS_GIST_TOKEN</code> repository secret
              with Gist write access and the <code>PROFILE_BITS_GIST_ID</code>{" "}
              repository variable with its ID. A missing ID stops the workflow.
              Choose the image URLs for your README separately.
            </p>
          ) : null}
          {value.output_action === "pull-request" && !value.dry_run ? (
            <p data-slot="workflow-settings-hint">
              Sends generated files to a branch for review. Allow GitHub Actions
              to create pull requests in the target repository&apos;s workflow
              permissions.
            </p>
          ) : null}
        </div>
      </details>
      {gistUnavailable ? (
        <p data-slot="workflow-settings-hint" role="status">
          Gist delivery requires SVG. The workflow renders without publishing
          with this format.
        </p>
      ) : null}
    </>
  );
}
