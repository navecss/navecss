---
'@navecss/prune': patch
---

This package's README now says what to do when a page is a symbolic link to a file and you point the
link at another file while `next dev --webpack` runs: stop `next dev` and start it again. Until then
the page can keep showing the old file, and some of its Nave classes can have no rule. Only the
README changed.

With webpack, Next.js does not reliably notice such a move, with or without this package. Turbopack,
the default, serves it with no restart. Both were measured on Linux, on Next.js 16.2.0 and 16.5.1.
