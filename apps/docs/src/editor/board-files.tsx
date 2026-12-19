"use client";

import { type LayoutDocument, parseLayout } from "@profile-bits/core";
import { useId, useRef, useState } from "react";
import {
  ACCOUNT_PREREQUISITE,
  ACTION_PREREQUISITE,
  type DashboardDelivery,
  EXPORT_CONFIG_PATH,
  EXPORT_WORKFLOW_PATH,
} from "../codegen/export-workflow";
import { CopyButton } from "../preview/copy-button";
import { DEFAULT_DELIVERY, prepareBoardSetup } from "./board-setup";
import {
  LAYOUT_MAX_BYTES,
  makeTemplate,
  openLayout,
  reviewableSources,
  saveLayout,
} from "./board-template";

type BoardFilesProps = {
  layout: LayoutDocument;
  onOpen: (value: LayoutDocument) => void;
  repository: boolean;
};
type Save = (name: string, text: string) => void;

function download(name: string, text: string) {
  const type = name.endsWith(".json") ? "application/json" : "text/plain";
  const url = URL.createObjectURL(new Blob([text], { type }));
  try {
    const link = document.createElement("a");
    link.download = name;
    link.href = url;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function TemplateReview({
  layout,
  save,
}: {
  layout: LayoutDocument;
  save: Save;
}) {
  const [review, setReview] = useState<{
    layout: LayoutDocument;
    ids: string[];
  }>({ layout, ids: [] });
  // Approval applies to the exact layout the sender reviewed.
  const included = review.layout === layout ? review.ids : [];
  let sources: ReturnType<typeof reviewableSources>;
  let text: string;
  try {
    const valid = parseLayout(layout);
    sources = reviewableSources(valid);
    text = JSON.stringify(makeTemplate(valid, included), null, 2);
  } catch {
    return (
      <p role="alert">
        Check the source and card settings before sharing a template.
      </p>
    );
  }
  return (
    <section aria-label="Template review" className="grid min-w-0 gap-3">
      <h3>Template review</h3>
      <p>
        Share a new editable copy with sample data. Local values, field paths,
        labels and output names stay out of the file. The recipient decides when
        to connect a source.
      </p>
      {sources.length > 0 && (
        <fieldset className="grid min-w-0 gap-2">
          <legend>Include only sources you know are public</legend>
          {sources.map(({ id, label }) => (
            <label className="plum-check break-all" key={id}>
              <input
                type="checkbox"
                checked={included.includes(id)}
                onChange={(event) =>
                  setReview({
                    layout,
                    ids: event.currentTarget.checked
                      ? [...included, id]
                      : included.filter((key) => key !== id),
                  })
                }
              />
              Include public {label}
            </label>
          ))}
        </fieldset>
      )}
      <p className="plum-meta">
        Review the exact JSON below. Anyone with the file can see the included
        sources.
      </p>
      <textarea
        className="w-full font-mono"
        aria-label="Template JSON"
        rows={10}
        readOnly
        spellCheck={false}
        value={text}
      />
      <div className="plum-row">
        <button
          type="button"
          onClick={() => save("profile-bits.template.json", text)}
        >
          Download template
        </button>
        <CopyButton label="Copy template" value={text} />
      </div>
    </section>
  );
}

function RepositoryFiles({
  layout,
  save,
}: {
  layout: LayoutDocument;
  save: Save;
}) {
  const [delivery, change] = useState<DashboardDelivery>(DEFAULT_DELIVERY);
  const [individual, select] = useState(false);
  const { files, issues } = prepareBoardSetup(layout, delivery);
  const local = delivery.dry_run || delivery.output_action === "none";
  return (
    <section className="plum-surface" aria-labelledby="dashboard-files">
      <h2 id="dashboard-files" tabIndex={-1}>
        Repository files
      </h2>
      {issues.length > 0 ? (
        <div role="status">
          <h3>Setup needs attention</h3>
          <ul className="list-disc ps-5">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {files && (
        <>
          <div className="plum-row">
            <label className="plum-grow">
              Delivery
              <select
                value={delivery.output_action}
                onChange={(event) =>
                  change({
                    ...delivery,
                    output_action: event.currentTarget
                      .value as DashboardDelivery["output_action"],
                  })
                }
              >
                <option value="commit">Commit output files</option>
                <option value="pull-request">Open a pull request</option>
                <option value="none">Render only</option>
              </select>
            </label>
            <label className="plum-grow">
              Trigger
              <select
                value={delivery.workflow_trigger}
                onChange={(event) =>
                  change({
                    ...delivery,
                    workflow_trigger:
                      event.currentTarget.value === "daily"
                        ? "daily"
                        : "manual",
                  })
                }
              >
                <option value="manual">Manual only</option>
                <option value="daily">Daily and manual</option>
              </select>
            </label>
            <label className="plum-grow">
              README images
              <select
                value={individual ? "cards" : "dashboard"}
                onChange={(event) =>
                  select(event.currentTarget.value === "cards")
                }
              >
                <option value="dashboard">Dashboard</option>
                <option value="cards">Individual cards</option>
              </select>
            </label>
          </div>
          <label className="plum-check">
            <input
              type="checkbox"
              checked={!!delivery.dry_run}
              onChange={(event) =>
                change({ ...delivery, dry_run: event.currentTarget.checked })
              }
            />
            Dry run
          </label>
          <details>
            <summary>Planned images ({files.paths.length})</summary>
            <ul className="break-all">
              {files.paths.map((path) => (
                <li key={path}>
                  <code>{path}</code>
                </li>
              ))}
            </ul>
          </details>
          {[
            {
              label: "config",
              path: EXPORT_CONFIG_PATH,
              text: files.configYml,
              name: "profile-bits.yml",
              prerequisite: (
                <p className="plum-meta">
                  Review the sources and JSON mappings. Use a dedicated output
                  directory. A stale file can block an update.
                </p>
              ),
            },
            {
              label: "workflow",
              path: EXPORT_WORKFLOW_PATH,
              text: files.workflowYml,
              name: "profile-bits.workflow.yml",
              prerequisite: (
                <div className="grid gap-2 plum-meta">
                  <p>{ACTION_PREREQUISITE}</p>
                  {!local ? (
                    <p>
                      {delivery.output_action === "pull-request"
                        ? "Allow repository writes and pull requests."
                        : "Allow workflow writes to the destination branch."}
                    </p>
                  ) : null}
                  {files.secrets.length > 0 ? (
                    <p>
                      Set the required secrets before running the workflow. The
                      names are <code>{files.secrets.join(", ")}</code>.
                    </p>
                  ) : null}
                  {files.secrets.includes("PROFILE_BITS_GITHUB_TOKEN") ? (
                    <p>{ACCOUNT_PREREQUISITE}</p>
                  ) : null}
                </div>
              ),
            },
            {
              label: "README",
              path: "README.md",
              text: individual ? files.cardsMd : files.readmeMd,
              name: "profile-bits.embed.md",
              prerequisite: (
                <p className="plum-meta">
                  {local
                    ? "The workflow renders in its workspace. Commit the images separately before adding the README links."
                    : delivery.output_action === "pull-request"
                      ? "Merge the image changes before adding the README links."
                      : "Check that the image files were committed before adding the README links."}
                </p>
              ),
            },
          ].map(({ label, path, text, name, prerequisite }) => (
            <div className="grid min-w-0 gap-2" key={label}>
              <div className="plum-row space">
                <span className="break-all">
                  {label === "README" ? "Add to" : "Save as"}{" "}
                  <code>{path}</code>
                </span>
                <div className="plum-row">
                  <CopyButton label={"Copy " + label} value={text} />
                  <button type="button" onClick={() => save(name, text)}>
                    Download {label}
                  </button>
                </div>
              </div>
              {prerequisite}
              <details>
                <summary>Review {label}</summary>
                <textarea
                  className="w-full font-mono"
                  aria-label={`${label} contents`}
                  rows={8}
                  readOnly
                  spellCheck={false}
                  value={text}
                />
              </details>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

export function BoardFiles({ layout, onOpen, repository }: BoardFilesProps) {
  const picker = useRef<HTMLInputElement>(null);
  const serial = useRef(0);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const reviewId = useId();
  const explainId = useId();
  function save(name: string, text: string) {
    try {
      download(name, text);
      setError("");
    } catch {
      setError(
        "Could not download the file. Check your browser download settings.",
      );
    }
  }
  async function read(file: File) {
    const current = ++serial.current;
    setError("");
    if (file.size > LAYOUT_MAX_BYTES) {
      setError("Open a layout or template up to 1 MiB.");
      return;
    }
    try {
      const text = await file.text();
      if (current !== serial.current) return;
      onOpen(openLayout(text));
      setShow(false);
    } catch {
      if (current === serial.current)
        setError(
          "Could not open this file. Choose a valid Profile Bits layout or template JSON file.",
        );
    }
  }
  const layoutHeading = repository
    ? "dashboard-layout-files"
    : "dashboard-files";
  return (
    <>
      {repository ? <RepositoryFiles layout={layout} save={save} /> : null}
      <section className="plum-surface" aria-labelledby={layoutHeading}>
        <div className="plum-row space">
          <h2 id={layoutHeading} tabIndex={-1}>
            Layout files
          </h2>
          <div className="plum-row">
            <button
              type="button"
              aria-describedby={explainId}
              onClick={() => {
                try {
                  save("profile-bits.layout.json", saveLayout(layout));
                } catch {
                  setError(
                    "Check layout settings and filenames, remove credentials and keep the layout under 1 MiB.",
                  );
                }
              }}
            >
              Save layout
            </button>
            <button
              type="button"
              aria-describedby={explainId}
              onClick={() => picker.current?.click()}
            >
              Open layout
            </button>
            <input
              type="file"
              hidden
              aria-label="Open layout file"
              accept=".json,application/json"
              ref={picker}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void read(file);
              }}
            />
            <button
              type="button"
              aria-expanded={show}
              aria-controls={reviewId}
              onClick={() => setShow(!show)}
            >
              Share template
            </button>
          </div>
        </div>
        <p id={explainId} className="plum-meta">
          Your layout keeps source addresses and field paths. Imported JSON
          stays in this session. Opening a layout or template replaces your
          current work and clears local data.
        </p>
        {error && <p role="alert">{error}</p>}
        <div id={reviewId} hidden={!show}>
          {show && <TemplateReview layout={layout} save={save} />}
        </div>
      </section>
    </>
  );
}
