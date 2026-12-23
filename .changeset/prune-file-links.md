---
'@navecss/prune': patch
---

Fix stale webpack builds in a project that holds a symbolic link to a file, such as a `CLAUDE.md`
that links to `AGENTS.md`. This affects 0.6.0, 0.7.0 and 0.8.0 with `next build --webpack` and
`next dev --webpack`. Turbopack, the default, is not affected. Once `.next/cache` held an earlier
build, every build after an edit failed with "changed after @navecss/prune/postcss read it" until you
deleted that folder. A dev server started again after an edit made while it was stopped could serve
the atoms from before the edit, with no message. The link can be anywhere in the project or in a
workspace package the app imports, unless its name begins with a dot or it is inside a folder there
whose name does, such as `.claude`. A page that is itself a link, or a file that cannot be read, has
the same effect.

When a directory webpack watches holds such a link, webpack keeps no record of what the stylesheet
depends on, and so never built it again. In such a project, `withNave()` now has webpack build the
stylesheet that holds Nave's atoms on every build and every start of `next dev`, even when nothing
changed.

`withNave()` also adds this package's version to webpack's cache version. In every project that
builds with webpack, the first build and the first `next dev` after you upgrade this package, now or
later, start without webpack's saved cache. That drops a stale stylesheet an earlier version left
there, so you do not have to delete `.next/cache` yourself. Apart from that first run, a project with
no such link builds as before.
