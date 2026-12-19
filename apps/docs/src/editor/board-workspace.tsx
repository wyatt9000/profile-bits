"use client";

import {
  arrangeCard,
  cardFrame,
  type DashboardCard,
  type DashboardSource,
  type LayoutDocument,
  parseLayout,
  planLayout,
  type SourceBinding,
  sampleSource,
  THEMES,
  type Theme,
  type WidgetId,
} from "@profile-bits/core";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { PREVIEW_WIDGETS_BY_PLUGIN } from "../preview/types";
import { BoardFiles } from "./board-files";
import {
  changeCard,
  type Example,
  initialLayout,
  insertCard,
  prune,
  reorder,
  retainFetches,
} from "./board-model";
import { JsonImport, type LocalDocument } from "./json-import";
import { editorMode } from "./route-state";
import { type BoardFile, useBoardArt } from "./use-board-art";
import "./board.css";

type Session = {
  layout: LayoutDocument;
  selected: string;
  locals: ReadonlyMap<string, LocalDocument>;
};
function session(layout: LayoutDocument): Session {
  return { layout, selected: layout.dashboard.cards[0].id, locals: new Map() };
}

function Download({ file, primary }: { file: BoardFile; primary?: boolean }) {
  return (
    <a
      download={file.filename.split("/").at(-1)}
      href={file.url}
      aria-label={"Download " + file.filename}
      className={primary ? "plum-download primary" : "plum-download"}
    >
      {file.filename}
      <span aria-hidden>↓</span>
    </a>
  );
}

function themeOptions() {
  return THEMES.map((id) => (
    <option key={id} value={id}>
      {id}
    </option>
  ));
}

export default function BoardWorkspace({
  example,
  pathname,
}: {
  example: Example;
  pathname: string;
}) {
  const [state, setState] = useState(() => session(initialLayout(example)));
  const history = useRef<Session[]>([]);
  const [message, announce] = useState("");
  const [error, fail] = useState("");
  const [revision, reopen] = useState(0);
  const [widget, setWidget] = useState<WidgetId>("repo");
  const [polarity, preview] = useState<"light" | "dark">("light");
  const [fetches, request] = useState<ReadonlyMap<string, number>>(new Map());
  const refresh = useRef(0);
  const search = useSearchParams();
  const repository =
    editorMode(pathname, new URLSearchParams(search)) === "repository";
  const drag = useRef<{ id: string; x: number; y: number } | undefined>(
    undefined,
  );
  const canvas = useRef<HTMLFieldSetElement>(null);
  const focusSelection = useRef(false);
  const keyboardInput = useRef(false);
  // Restore focus as soon as the new controls exist. A later animation frame
  // could steal focus between the next control's keydown and keyup.
  useLayoutEffect(() => {
    if (!focusSelection.current) return;
    focusSelection.current = false;
    const target = document.getElementById(`select-${state.selected}`);
    if (!target) return;
    // Programmatic focus can inherit pointer modality even after a key press.
    const reveal = keyboardInput.current;
    const focusOptions = {
      preventScroll: true,
      focusVisible: reveal || undefined,
    };
    target.focus(focusOptions);
    if (reveal || target.matches(":focus-visible"))
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state]);
  const { layout, selected, locals } = state;
  const { dashboard: board, bindings } = layout;
  const { cards, sources } = board;
  const card = cards.find((c) => c.id === selected) ?? cards[0];
  const index = cards.indexOf(card);
  const source = sources.find((s) => s.id === card.source);
  const art = useBoardArt(layout, locals, fetches);
  if (!source) throw new Error("Missing card source");
  const binding = bindings[source.id];
  const formula = String(card.options?.jmespath ?? "value");
  const shared = cards.filter((c) => c.source === source.id);
  const siblings = sources.filter(
    (s) =>
      s.id === source.id ||
      (s.plugin === source.plugin &&
        cards.some((c) => c.widget === card.widget && c.source === s.id)),
  );
  const visible = art.files.filter(
    (f) => !layout.output_pair || f.polarity === polarity,
  );
  const composite = visible.find((f) => !f.cardId);
  const selectedFile = visible.find((f) => f.cardId === card.id);
  const width = board.columns * 244 - 8;
  const height = Math.max(...cards.map((c) => (c.y + c.h) * 168 - 8));
  function update(
    next: LayoutDocument,
    notice: string,
    select = selected,
    data = locals,
    focus = false,
  ) {
    history.current = [...history.current.slice(-39), state];
    request(retainFetches(next, layout, fetches));
    // Source IDs can be reused after a rebind. Never carry a removed
    // source's document into a later, unrelated local connection.
    const retained = new Map(
      [...data].filter(([id]) => next.bindings[id] === "local"),
    );
    focusSelection.current = focus;
    setState({ layout: next, selected: select, locals: retained });
    announce(notice);
    fail("");
  }
  function attempt(operation: () => void) {
    try {
      operation();
    } catch (cause) {
      fail(
        cause instanceof Error
          ? cause.message
          : "Check the card and try again.",
      );
    }
  }
  function undo() {
    const previous = history.current.pop();
    if (!previous) return;
    focusSelection.current = true;
    setState(previous);
    request(retainFetches(previous.layout, layout, fetches));
    fail("");
    announce("Edit undone");
  }
  function open(next: LayoutDocument) {
    const value = parseLayout(next);
    history.current = [];
    request(new Map());
    setState(session(value));
    reopen((n) => n + 1);
    preview("light");
    fail("");
    announce(
      "Opened an independent copy. Reconnect local data or fetch a public source when ready.",
    );
  }
  function edit(patch: Partial<DashboardCard>) {
    update(changeCard(layout, card.id, patch), "Updated " + card.id);
  }
  function setSource(next: DashboardSource, mode: SourceBinding = binding) {
    const nextSources = sources.map((s) => (s.id === next.id ? next : s));
    const disconnecting = binding === "local" && mode !== "local";
    const mapped = disconnecting
      ? cards.map((item) =>
          item.source === next.id
            ? { ...item, options: { ...item.options, jmespath: "value" } }
            : item,
        )
      : cards;
    update(
      {
        ...layout,
        bindings: { ...bindings, [next.id]: mode },
        dashboard: { ...board, sources: nextSources, cards: mapped },
      },
      disconnecting
        ? "Local field paths cleared. Choose a field for each connected card."
        : "Changed source for " +
            shared.length +
            " card" +
            (shared.length > 1 ? "s" : ""),
    );
  }
  function connect(mode: SourceBinding) {
    if (!source) return;
    const next =
      mode === "local"
        ? { id: source.id, plugin: source.plugin }
        : binding === "local"
          ? sampleSource(source.plugin, card.widget, source.id)
          : source;
    setSource(next, mode);
  }
  function add(copy?: DashboardCard) {
    attempt(() => {
      const next = insertCard(layout, copy?.widget ?? widget, copy);
      const last = next.dashboard.cards.at(-1);
      if (!last) return;
      const data = new Map(locals);
      const current = copy && locals.get(copy.source);
      if (current) data.set(last.source, current);
      else data.delete(last.source);
      update(
        next,
        (copy ? "Duplicated " : "Added ") + last.id,
        last.id,
        data,
        true,
      );
    });
  }
  function remove() {
    if (cards.length === 1) return;
    const rest = cards.filter((c) => c.id !== selected);
    const next = prune({ ...layout, dashboard: { ...board, cards: rest } });
    update(
      next,
      "Removed " + card.id,
      rest[Math.min(index, rest.length - 1)].id,
      locals,
      true,
    );
  }
  function arrange(
    target: DashboardCard,
    patch: Parameters<typeof arrangeCard>[2],
  ) {
    attempt(() => {
      const next = {
        ...layout,
        dashboard: arrangeCard(board, target.id, patch),
      };
      planLayout(next);
      const c = next.dashboard.cards.find((c) => c.id === target.id);
      if (c)
        update(
          next,
          c.w !== target.w || c.h !== target.h
            ? `Resized ${c.id}`
            : `Moved ${c.id}`,
          c.id,
          locals,
          true,
        );
    });
  }
  function shift(target: DashboardCard, dx: number, dy: number) {
    const x = Math.min(board.columns - target.w, Math.max(0, target.x + dx));
    const y = Math.min(24 - target.h, Math.max(0, target.y + dy));
    if (x !== target.x || y !== target.y) arrange(target, { x, y });
  }
  function release(
    event: PointerEvent<HTMLButtonElement>,
    item: DashboardCard,
  ) {
    const start = drag.current;
    drag.current = undefined;
    if (!start || start.id !== item.id || !canvas.current) return;
    const rect = canvas.current.getBoundingClientRect();
    const dx = Math.round(
      ((event.clientX - start.x) / rect.width) * board.columns,
    );
    const dy = Math.round(
      (((event.clientY - start.y) / rect.height) * (height + 8)) / 168,
    );
    shift(item, dx, dy);
  }
  function select(id: string) {
    setState((prev) =>
      prev.selected === id ? prev : { ...prev, selected: id },
    );
    fail("");
  }
  function mode(setup: boolean) {
    const url = new URL(window.location.href);
    const selected = setup ? "repository" : "image";
    if (editorMode(pathname, new URLSearchParams()) === selected)
      url.searchParams.delete("mode");
    else url.searchParams.set("mode", selected);
    window.history.pushState(null, "", url);
  }
  return (
    <div
      className="plum-board"
      data-slot="dashboard"
      data-start={example}
      data-editor-mode={repository ? "repository" : "image"}
      onPointerDownCapture={() => {
        keyboardInput.current = false;
      }}
      onKeyDownCapture={() => {
        keyboardInput.current = true;
      }}
      onClickCapture={(event) => {
        keyboardInput.current = event.detail === 0;
      }}
    >
      <header className="plum-board-head">
        <div>
          <Link href="/generate/github">← Single image</Link>
          <h1>
            {example === "metric" && cards.length === 1
              ? "JSON image"
              : "Dashboard"}
          </h1>
        </div>
        <div className="plum-row">
          <nav aria-label="Editor mode" className="plum-segment">
            <button
              type="button"
              aria-pressed={!repository}
              onClick={() => mode(false)}
            >
              Image
            </button>
            <button
              type="button"
              aria-pressed={repository}
              onClick={() => mode(true)}
            >
              Repository setup
            </button>
          </nav>
          <a className="plum-text-link" href="#dashboard-files">
            {repository ? "Go to repository files" : "Go to layout files"}
          </a>
        </div>
      </header>
      <div className="plum-columns">
        <div className="plum-left">
          <section className="plum-surface" aria-label="Dashboard preview">
            <div className="plum-row space">
              <div>
                <strong>{board.filename || "Untitled"}</strong>
                <span className="plum-meta">
                  {" "}
                  {width} × {height} · {cards.length}{" "}
                  {cards.length === 1 ? "card" : "cards"}
                </span>
              </div>
              <button
                type="button"
                onClick={undo}
                disabled={!history.current.length}
              >
                Undo
              </button>
            </div>
            <div className="plum-artboard">
              <fieldset
                className="plum-canvas"
                ref={canvas}
                style={{ aspectRatio: width + "/" + height }}
                aria-label="Arrange dashboard cards"
              >
                {composite ? (
                  <img
                    data-slot="composite"
                    alt={composite.summary}
                    src={composite.url}
                    width={width}
                    height={height}
                  />
                ) : null}
                {cards.map((item, i) => {
                  const r = cardFrame(item);
                  const file = visible.find((f) => f.cardId === item.id);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      data-card={item.id}
                      aria-label={
                        "Place " +
                        item.id +
                        ", row " +
                        (item.y + 1) +
                        ", column " +
                        (item.x + 1)
                      }
                      aria-pressed={item.id === selected}
                      style={{
                        left: (100 * r.x) / width + "%",
                        top: (100 * r.y) / height + "%",
                        width: (100 * r.width) / width + "%",
                        height: (100 * r.height) / height + "%",
                      }}
                      onPointerDown={(event) => {
                        if (event.button !== 0) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        drag.current = {
                          id: item.id,
                          x: event.clientX,
                          y: event.clientY,
                        };
                        select(item.id);
                      }}
                      onPointerUp={(event) => release(event, item)}
                      onPointerCancel={() => {
                        drag.current = undefined;
                      }}
                      onClick={() => select(item.id)}
                      onKeyDown={(e) => {
                        const dir: Record<string, [number, number]> = {
                          ArrowRight: [item.w, 0],
                          ArrowLeft: [-item.w, 0],
                          ArrowDown: [0, item.h],
                          ArrowUp: [0, -item.h],
                        };
                        const delta = dir[e.key];
                        if (delta) {
                          e.preventDefault();
                          shift(item, ...delta);
                        }
                      }}
                    >
                      {!composite && file ? (
                        <img alt="" src={file.url} />
                      ) : !composite ? (
                        <span>
                          {i + 1}. {item.widget}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </fieldset>
            </div>
            {art.error ? (
              <p role="alert">
                {art.error}{" "}
                <button type="button" onClick={art.retry}>
                  Retry render
                </button>
              </p>
            ) : null}
            <div className="plum-row space">
              <span className="plum-meta" role="status">
                {art.loading
                  ? "Rendering…"
                  : composite
                    ? "Data · " + composite.source
                    : "Waiting for data"}
              </span>
              {layout.output_pair ? (
                <fieldset
                  className="plum-segment"
                  aria-label="Preview appearance"
                >
                  {(["light", "dark"] as const).map((p) => (
                    <button
                      type="button"
                      key={p}
                      aria-pressed={polarity === p}
                      onClick={() => preview(p)}
                    >
                      {p === "light" ? "Light" : "Dark"}
                    </button>
                  ))}
                </fieldset>
              ) : null}
            </div>
            <div className="plum-row" data-slot="dashboard-downloads">
              {art.files
                .filter((f) => !f.cardId)
                .map((f) => (
                  <Download
                    key={f.filename}
                    file={f}
                    primary={f === composite}
                  />
                ))}
            </div>
            {composite ? (
              <a
                className="plum-text-link"
                href={composite.url}
                target="_blank"
                rel="noreferrer"
              >
                View full-size image (opens in a new tab)
              </a>
            ) : null}
            {visible.some((file) => file.cardId) ? (
              <details className="plum-card-details">
                <summary>Read card details</summary>
                <ul>
                  {visible.map((file) =>
                    file.cardId ? (
                      <li key={file.cardId}>{file.summary}</li>
                    ) : null,
                  )}
                </ul>
              </details>
            ) : null}
            <p className="plum-meta">
              Select a card to edit. Drag it or use the arrow keys to move it.
            </p>
            <ol
              className="plum-reading"
              aria-label="Reading order"
              id="dashboard-card-list"
              tabIndex={-1}
            >
              {cards.map((c, i) => {
                const file = visible.find((f) => f.cardId === c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-label={"Edit " + c.id}
                      aria-describedby={`position-${c.id}`}
                      aria-pressed={selected === c.id}
                      id={"select-" + c.id}
                      onClick={() => select(c.id)}
                    >
                      <span aria-hidden="true">{i + 1}</span>
                      <span>{c.label || c.filename || c.widget}</span>
                      <small>
                        {file?.source ??
                          (bindings[c.source] === "local"
                            ? "local · reconnect"
                            : "pending")}
                      </small>
                    </button>
                    <span hidden id={`position-${c.id}`}>
                      Column {c.x + 1}, row {c.y + 1}, size {c.w} by {c.h}
                    </span>
                  </li>
                );
              })}
            </ol>
            <a className="plum-text-link" href="#dashboard-card-settings">
              Go to selected card settings
            </a>
            <div className="plum-row">
              <label className="plum-grow">
                New card
                <select
                  value={widget}
                  onChange={(e) => setWidget(e.target.value as WidgetId)}
                >
                  {Object.entries(PREVIEW_WIDGETS_BY_PLUGIN).map(
                    ([pack, widgets]) => (
                      <optgroup key={pack} label={pack}>
                        {widgets.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </optgroup>
                    ),
                  )}
                </select>
              </label>
              <button type="button" className="primary" onClick={() => add()}>
                Add card
              </button>
            </div>
            {error ? <p role="alert">{error}</p> : null}
            <p
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="plum-meta"
            >
              {message}
            </p>
          </section>
          <section className="plum-surface" aria-label="Shared settings">
            <h2>Shared settings</h2>
            <div className="plum-pair">
              <label>
                Shared theme
                <select
                  value={layout.theme}
                  onChange={(e) =>
                    update(
                      { ...layout, theme: e.target.value as Theme },
                      "Updated inherited themes",
                    )
                  }
                >
                  {themeOptions()}
                </select>
              </label>
              <label>
                Format
                <select
                  value={layout.format}
                  onChange={(e) =>
                    update(
                      {
                        ...layout,
                        format: e.target.value as LayoutDocument["format"],
                      },
                      "Changed image format",
                    )
                  }
                >
                  <option value="png">PNG</option>
                  <option value="svg">SVG</option>
                </select>
              </label>
              <label>
                Composite filename
                <input
                  value={board.filename}
                  onChange={(e) =>
                    update(
                      {
                        ...layout,
                        dashboard: { ...board, filename: e.target.value },
                      },
                      "Renamed dashboard",
                    )
                  }
                />
              </label>
              <label>
                Output directory
                <input
                  value={layout.output_dir}
                  onChange={(e) =>
                    update(
                      { ...layout, output_dir: e.target.value },
                      "Changed destination",
                    )
                  }
                />
              </label>
            </div>
            <label className="plum-check">
              <input
                type="checkbox"
                checked={layout.output_pair}
                onChange={(e) =>
                  update(
                    { ...layout, output_pair: e.target.checked },
                    "Changed image pairing",
                  )
                }
              />{" "}
              Light and dark pair
            </label>
          </section>
        </div>
        <section
          className="plum-surface plum-inspector"
          aria-label="Card settings"
        >
          <div className="plum-row space">
            <h2 id="dashboard-card-settings" tabIndex={-1}>
              {card.label || card.filename || card.widget}
            </h2>
            <span className="plum-meta">
              {index + 1} of {cards.length} · {card.widget}
            </span>
          </div>
          <a className="plum-text-link" href="#dashboard-card-list">
            Back to the card list
          </a>
          {selectedFile ? (
            <img
              className="plum-selected"
              alt={selectedFile.summary}
              src={selectedFile.url}
              width={480}
              height={160}
            />
          ) : null}
          <div className="plum-row">
            {art.files
              .filter((f) => f.cardId === card.id)
              .map((f) => (
                <Download key={f.filename} file={f} />
              ))}
          </div>
          <div className="plum-row">
            <button type="button" onClick={() => add(card)}>
              Duplicate
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={cards.length === 1}
            >
              Remove
            </button>
          </div>
          <label>
            Card filename
            <input
              value={card.filename}
              onChange={(e) => edit({ filename: e.target.value })}
            />
          </label>
          <label>
            Card theme
            <select
              value={card.theme ?? ""}
              onChange={(e) =>
                edit({
                  theme: e.target.value ? (e.target.value as Theme) : undefined,
                })
              }
            >
              <option value="">Use shared theme</option>
              {themeOptions()}
            </select>
          </label>
          <h3>Data source</h3>
          <p className="plum-meta">
            {source.plugin} · {source.id} ·{" "}
            {shared.length === 1
              ? "Only this card"
              : "Shared by " + shared.length + " cards"}
          </p>
          {siblings.length > 1 ? (
            <label>
              Source
              <select
                value={card.source}
                onChange={(e) =>
                  update(
                    prune(
                      changeCard(layout, card.id, {
                        source: e.target.value,
                        ...(binding === "local"
                          ? { options: { ...card.options, jmespath: "value" } }
                          : {}),
                      }),
                    ),
                    "Changed source binding",
                  )
                }
              >
                {siblings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {shared.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                const stem = card.id.slice(0, 40);
                let id = `${stem}-copy`;
                let suffix = 1;
                while (sources.some((s) => s.id === id)) {
                  id = `${stem}-copy-${suffix++}`;
                }
                const data = new Map(locals);
                const value = locals.get(source.id);
                if (value) data.set(id, value);
                else data.delete(id);
                update(
                  {
                    ...layout,
                    bindings: { ...bindings, [id]: binding },
                    dashboard: {
                      ...board,
                      cards: cards.map((c) =>
                        c.id === card.id ? { ...c, source: id } : c,
                      ),
                      sources: [...sources, { ...source, id }],
                    },
                  },
                  "This card now has its own source",
                  selected,
                  data,
                );
              }}
            >
              Make source independent
            </button>
          ) : null}
          {card.widget !== "demo" ? (
            <label>
              Connection
              <select
                value={binding}
                onChange={(e) => connect(e.target.value as SourceBinding)}
              >
                <option value="sample">Sample</option>
                {card.widget === "json" ? (
                  <option value="local">Local JSON</option>
                ) : null}
                <option value="remote">Use for setup</option>
              </select>
            </label>
          ) : null}
          {source.user !== undefined ? (
            <label>
              Account
              <input
                autoComplete="off"
                value={source.user}
                onChange={(e) => setSource({ ...source, user: e.target.value })}
              />
            </label>
          ) : null}
          {source.repo !== undefined ? (
            <label>
              Repository
              <input
                autoComplete="off"
                value={source.repo}
                onChange={(e) => setSource({ ...source, repo: e.target.value })}
              />
            </label>
          ) : null}
          {source.package !== undefined ? (
            <label>
              Package
              <input
                value={source.package}
                onChange={(e) =>
                  setSource({ ...source, package: e.target.value })
                }
              />
            </label>
          ) : null}
          {binding === "remote" && source.url !== undefined ? (
            <label>
              Public HTTPS URL
              <input
                type="url"
                autoComplete="off"
                value={source.url}
                onChange={(e) => setSource({ ...source, url: e.target.value })}
              />
            </label>
          ) : null}
          {binding === "remote" &&
          (card.widget === "json" || card.widget === "feed") ? (
            <button
              type="button"
              onClick={() => {
                request(new Map(fetches).set(source.id, ++refresh.current));
              }}
            >
              Fetch public data
            </button>
          ) : null}
          {binding === "remote" ? (
            <p className="plum-meta">
              Setup uses this source. Images marked sample still use example
              values.
              {card.widget === "json" &&
                " Fetch sends this public URL and its linked field paths, labels and themes to the preview server."}
            </p>
          ) : null}
          {card.widget === "json" ? (
            <>
              <label>
                Metric label
                <input
                  value={card.label ?? ""}
                  onChange={(e) => edit({ label: e.target.value || undefined })}
                />
              </label>
              {binding === "local" ? (
                <JsonImport
                  key={revision + "-" + card.source}
                  value={locals.get(card.source)}
                  expression={formula}
                  onMap={(jmespath) =>
                    edit({ options: { ...card.options, jmespath } })
                  }
                  onChange={(value) => {
                    setState((previous) => {
                      if (previous.layout.bindings[card.source] !== "local")
                        return previous;
                      const data = new Map(previous.locals);
                      if (value) data.set(card.source, value);
                      else data.delete(card.source);
                      return { ...previous, locals: data };
                    });
                  }}
                />
              ) : (
                <label>
                  JSON field
                  <input
                    value={formula}
                    onChange={(e) =>
                      edit({
                        options: { ...card.options, jmespath: e.target.value },
                      })
                    }
                  />
                </label>
              )}
            </>
          ) : null}
          {card.widget === "demo" ? (
            <label>
              Title
              <input
                value={String(card.options?.text ?? "")}
                onChange={(e) =>
                  edit({ options: { ...card.options, text: e.target.value } })
                }
              />
            </label>
          ) : null}
          {card.widget === "top-repos" ? (
            <label>
              Ranking
              <select
                value={String(card.options?.source ?? "stars")}
                onChange={(e) => edit({ options: { source: e.target.value } })}
              >
                <option value="stars">Most stars</option>
                <option value="pinned">Pinned on GitHub</option>
              </select>
            </label>
          ) : null}
          <h3>Position and size</h3>
          <p className="plum-meta">
            Column {card.x + 1}, row {card.y + 1} · {card.w} × {card.h} grid
            units
          </p>
          <div className="plum-row">
            {(
              [
                ["Left", -card.w, 0],
                ["Right", card.w, 0],
                ["Up", 0, -card.h],
                ["Down", 0, card.h],
              ] as const
            ).map(([name, dx, dy]) => (
              <button
                key={name}
                type="button"
                aria-label={"Move " + name.toLowerCase()}
                disabled={
                  (dx < 0 && !card.x) ||
                  (dy < 0 && !card.y) ||
                  (dx > 0 && card.x + card.w === board.columns) ||
                  (dy > 0 && card.y + card.h === 24)
                }
                onClick={() => shift(card, dx, dy)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="plum-row">
            <button
              type="button"
              disabled={card.w === 1}
              onClick={() => arrange(card, { w: card.w - 1 })}
            >
              Narrower
            </button>
            <button
              type="button"
              disabled={card.w === board.columns}
              onClick={() =>
                arrange(card, {
                  w: card.w + 1,
                  x: Math.min(card.x, board.columns - card.w - 1),
                })
              }
            >
              Wider
            </button>
            <button
              type="button"
              disabled={card.h === 1}
              onClick={() => arrange(card, { h: card.h - 1 })}
            >
              Shorter
            </button>
            <button
              type="button"
              onClick={() => arrange(card, { h: card.h + 1 })}
            >
              Taller
            </button>
          </div>
          <div className="plum-row">
            <button
              type="button"
              disabled={index === 0}
              onClick={() =>
                update(
                  reorder(layout, selected, -1),
                  "Moved earlier in reading order",
                  selected,
                  locals,
                  true,
                )
              }
            >
              Read earlier
            </button>
            <button
              type="button"
              disabled={index === cards.length - 1}
              onClick={() =>
                update(
                  reorder(layout, selected, 1),
                  "Moved later in reading order",
                  selected,
                  locals,
                  true,
                )
              }
            >
              Read later
            </button>
          </div>
        </section>
      </div>
      <BoardFiles
        key={revision}
        layout={layout}
        repository={repository}
        onOpen={open}
      />
    </div>
  );
}
