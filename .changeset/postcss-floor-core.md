---
'@navecss/core': minor
---

The optional `postcss` peer is now `^8.4.0`. It was `^8`. If your project has an older PostCSS,
update `postcss` to 8.4.0 or later.

- On PostCSS 8.0.x, an unknown atom in `@nave` was dropped from the CSS with no error.
- PostCSS 8.1 to 8.3 worked with 0.8.0, except on Next.js with Turbopack: there, a warning from the
  plugin stopped `next build` with `node.rangeBy is not a function`. They are no longer accepted,
  because the plugin now calls `rangeBy`, a PostCSS method added in 8.4.0, to find the line and
  column of every problem it reports.
