---
'@navecss/prune': patch
---

`next build --webpack` and `next dev --webpack` now notice a symbolic link that you point at another
file or folder. Before, webpack could keep what it had built from the old file when both files had
the same modification date, as after a `git clone`, or, in a build, the same text. In 0.8.0, the
next build then passed with the old component when the link was a component's. When it was a page's,
the build stopped and asked you to delete `.next/cache`.

The first build and the first `next dev` after such a move now start without webpack's saved cache,
so you do not have to delete it yourself. While `next dev` runs, a moved link still needs a restart.
Turbopack, the default, is not affected.
