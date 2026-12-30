---
'@navecss/prune': minor
---

The `postcss` peer is now `^8.4.0`. It was `^8`. Next.js 16.2.0, the oldest version this package
supports, depends on PostCSS 8.4.31. If your project installs an older PostCSS of its own, update it
to 8.4.0 or later.

- On PostCSS 8.0.x, a Turbopack `next build` failed with
  `withNave(): no record from @navecss/prune/postcss in this build`, even for a correct `@nave`. A
  webpack build worked, because there Next.js runs the plugin on its own PostCSS.
- PostCSS 8.1 to 8.3 worked with 0.8.0 and are no longer accepted. The code that expands `@nave` now
  calls `rangeBy`, a PostCSS method added in 8.4.0, to find the line and column of every problem it
  reports.
