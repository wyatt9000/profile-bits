"use client";

import { useId, useState } from "react";
import { PaletteLink } from "@/src/generate/palette-link";
import type { CatalogEntry } from "./page";

export function CatalogFilter({ entries }: { entries: CatalogEntry[] }) {
  const [query, setQuery] = useState("");
  const id = useId();
  const terms = query
    .toLowerCase()
    .split(/[\s/_-]+/)
    .filter(Boolean);
  const matches = entries.filter(({ plugin, label, description }) => {
    const searchable = `${plugin} ${label} ${description ?? ""}`
      .toLowerCase()
      .replaceAll("-", " ");
    return terms.every((term) => searchable.includes(term));
  });

  return (
    <div data-slot="generate-catalog-filter">
      <label htmlFor={id}>Filter packs and widgets</label>
      <input
        id={id}
        type="search"
        placeholder="e.g. github stats"
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
      />
      <p data-slot="generate-catalog-count" role="status">
        {matches.length === 0
          ? "No packs or widgets match. Try a shorter search."
          : `${matches.length} ${matches.length === 1 ? "result" : "results"}`}
      </p>
      <ul data-slot="generate-catalog-list">
        {matches.map((entry) => (
          <li key={entry.href} data-kind={entry.kind} data-id={entry.id}>
            <PaletteLink
              data-slot="generate-catalog-link"
              href={entry.href}
              title={entry.description}
              prefetch={false}
            >
              {entry.thumbnail ? (
                <img
                  src={entry.thumbnail}
                  alt=""
                  width={72}
                  height={24}
                  loading="lazy"
                  className="rounded-sm"
                />
              ) : null}
              <code>{entry.id}</code>
              <span data-slot="generate-catalog-pack">
                {entry.kind === "plugin" ? "pack" : entry.plugin}
              </span>
            </PaletteLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
