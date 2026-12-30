---
'@navecss/prune': patch
---

This package's README now says what to do when a page, a layout or a component is a symbolic link to
a file and you point the link at another file while `next dev --webpack` runs: stop `next dev`,
delete the `.next` folder and start it again. Until then Next.js can keep showing the old file, and
some of its Nave classes can have no rule. The same can happen with `next build --webpack` when
`.next` is left from before the move, so delete the folder before you build too. Only the README
changed.

With webpack, Next.js does not reliably notice such a move, with or without this package. Turbopack,
the default, serves it in `next dev` with no restart. Both were measured on Linux, on Next.js 16.2.0
and 16.5.1.
