# Source discovery (authoring)

Use `discoverSource(input, declared?)` from `packages/core/src/discover-source.ts`.
It classifies inputs; it does not read files, walk directories, or register
renderers. `declared` is the optional `WidgetIdentity.source` value passed as
**the second argument**, not part of `{ path, filename, mime, body }` or
`.github/profile-bits.yml`.

1. Inventory the widget directory yourself. Choose exactly one canonical
   source (`widget.tsx`, `widget.md`, `widget.mdx`, or `widget.html`). If two
   canonical kinds coexist, fail closed rather than guessing or overwriting.
   The helper rejects conflicting canonical names in the supplied `path` /
   `filename` strings **before** checking `declared`; a declaration cannot
   select a file from an ambiguous input. Directory inventory is required
   because the helper cannot see files the caller did not supply.
2. For a single candidate, pass its `filename` or `path` and body. The
   extension (case-insensitive, `filename` preferred over `path`) wins over
   MIME, then the helper sniffs when neither identifies a kind. A Markdown
   extension or MIME may promote to `mdx` when sniffing identifies MDX
   (`promotedFrom: "md"`). Call the helper rather than implementing a second
   sniff heuristic.
3. Prefer omission of `source` when the canonical name classifies correctly.
   If a declaration is supplied, it must equal the discovered kind, including
   after promotion. This is a kind check, not source validation: a known
   non-Markdown extension need not inspect the body at all.

```ts
discoverSource({ filename: "widget.mdx", body }); // { kind: "mdx" }
discoverSource({ filename: "widget.md", body: "# Notes\n\n<Frame />" }, "md");
// throws: source mismatch: declared md, discovered mdx
```

`widget.mdx` is a canonical authoring filename, not a drop-in Action or docs
preview renderer. The checkout has no MDX compiler on those paths. Likewise,
a `widget.md` or `widget.html` needs a caller to supply its bytes to the
appropriate renderer; there is no canonical-file runtime loader or fallback
filename search. Existing non-canonical fixtures do not count as a second entry.
