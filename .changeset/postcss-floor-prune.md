---
'@navecss/prune': minor
---

The `postcss` peer is now `^8.4.0`. It was `^8`. Next.js 16.2.0, the oldest version this package
supports, comes with PostCSS 8.4.31. If your project installs an older PostCSS of its own, update it
to 8.4.0 or later.

- On PostCSS 8.0.x the plugin never ran: `@nave` stayed in the CSS, and nothing said so. That version
  has no `Once` hook.
- PostCSS 8.1 to 8.3 worked with 0.8.0 and are no longer accepted. The code that expands `@nave` now
  calls a PostCSS method, `rangeBy`, that was added in 8.4.0 to place a problem in your CSS.
