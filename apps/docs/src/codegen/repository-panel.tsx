"use client";

import { useId, useMemo } from "react";
import type { EditorRequest } from "../editor/route-state";
import type { PreviewWidgetId } from "../preview/types";
import { CodeRail } from "./code-rail";
import {
  ACCOUNT_PREREQUISITE,
  ACTION_PREREQUISITE,
  needsRssCompanionFeed,
} from "./export-workflow";
import { packEmitterState } from "./pack-emitter";
import { prepareRepositoryExport } from "./readiness";
import { exportWidgetReadme } from "./readme-mode";
import {
  DEFAULT_WORKFLOW_SETTINGS,
  WorkflowSettings,
  type WorkflowSettingsValue,
} from "./workflow-settings";

export type RepositorySources = { package?: string; latest_url?: string };

export default function RepositoryPanel({
  request,
  enabled,
  settings,
  onSettingsChange,
  sources,
  onSourcesChange,
}: {
  request: EditorRequest;
  enabled: readonly PreviewWidgetId[];
  settings: WorkflowSettingsValue | undefined;
  onSettingsChange: (value: WorkflowSettingsValue) => void;
  sources: RepositorySources | undefined;
  onSourcesChange: (value: RepositorySources) => void;
}) {
  const value = settings ?? DEFAULT_WORKFLOW_SETTINGS;
  const latestUrlId = useId();
  const latestUrlHelpId = `${latestUrlId}-help`;
  const companionFeed = needsRssCompanionFeed(request.plugin, enabled);
  const { files, issues } = useMemo(
    () =>
      prepareRepositoryExport({
        ...packEmitterState(request),
        ...value,
        ...sources,
        enabled,
      }),
    [request, enabled, value, sources],
  );
  const example = issues.length > 0;
  return (
    <aside data-slot="playground-emit" aria-label="Repository files">
      <h2
        id="repository-files"
        tabIndex={-1}
        data-slot="playground-column-title"
      >
        Repository files
      </h2>
      <WorkflowSettings
        format={request.format}
        value={value}
        onChange={onSettingsChange}
      />
      {files?.workflowYml.includes("secrets.PROFILE_BITS_GITHUB_TOKEN") && (
        <p>{ACCOUNT_PREREQUISITE}</p>
      )}
      {enabled.includes("latest") ? (
        <div className="grid gap-1">
          <label htmlFor={latestUrlId}>Latest article feed URL</label>
          <input
            id={latestUrlId}
            name="latest_url"
            type="url"
            aria-describedby={latestUrlHelpId}
            value={sources?.latest_url ?? ""}
            className="min-w-0 rounded border p-2"
            onChange={(event) =>
              onSourcesChange({
                ...sources,
                latest_url: event.currentTarget.value,
              })
            }
          />
          <div id={latestUrlHelpId} className="text-sm">
            <p>Repository only. The card preview uses sample data.</p>
            <p>
              {companionFeed
                ? "The repository export includes both Latest article (latest) and the required RSS feed (feed) using this URL."
                : "This URL is for Latest article (latest) only. The selected RSS feed (feed) keeps its own URL."}
            </p>
            {companionFeed && files ? (
              <p>{`Output files: ${files.outputFiles.join(", ")}.`}</p>
            ) : null}
          </div>
        </div>
      ) : null}
      {request.plugin === "npm" ||
      request.plugin === "pypi" ||
      request.plugin === "crates" ? (
        <label className="grid gap-1">
          Package name
          <input
            type="text"
            value={sources?.package ?? ""}
            className="min-w-0 rounded border p-2"
            onChange={(event) =>
              onSourcesChange({
                ...sources,
                package: event.currentTarget.value,
              })
            }
          />
          <span className="text-sm">
            Repository only. The card preview uses sample data.
          </span>
        </label>
      ) : null}
      {example ? (
        <div role="status">
          <p>Setup needs attention:</p>
          <ul className="list-disc ps-5">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
          <p>Complete setup before using these example files.</p>
        </div>
      ) : null}
      {files ? (
        <>
          <p>{ACTION_PREREQUISITE}</p>
          <CodeRail
            workflowYml={files.workflowYml}
            configYml={files.configYml}
            readmeMd={exportWidgetReadme(files.outputPlan, files.outputDir)}
            copyLabel={example ? "Copy example" : "Copy"}
          />
          <details data-slot="playground-page">
            <summary>Before you use these files</summary>
            <div className="grid gap-2">
              <p>
                Copy each file to its listed destination. Add the Markdown after
                the images are in the repository.
              </p>
              {value.dry_run || value.output_action === "none" ? (
                <p>
                  This run renders files in the runner workspace. Commit the
                  images separately before using the README paths.
                </p>
              ) : value.output_action === "gist" ? (
                <p>
                  Configure the existing Gist ID and update token. Relative
                  README paths require copies of the images in the repository.
                </p>
              ) : (
                <p>
                  Allow workflow writes to the destination branch.{" "}
                  {value.output_action === "pull-request"
                    ? "Allow pull requests and merge the image changes before adding the embed."
                    : ""}
                </p>
              )}
            </div>
          </details>
        </>
      ) : null}
    </aside>
  );
}
