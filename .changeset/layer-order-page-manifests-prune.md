---
'@navecss/prune': minor
---

`withNave()` now warns in three cases where the `next build` layer order check read nothing and said
nothing: your App Router has pages and the build wrote none of the files in which Next.js lists
their stylesheets, one of those files names no page, or its list has a shape this package does not
know. Each can be a sign that a Next.js release changed those files, and the warning asks you to
report it. The first also happens when `--debug-build-paths` limits a build to paths with no App
Router page; the warning says so, and there is nothing to report.

An app whose App Router holds only route handlers is no longer warned that its layer order could not
be read: it has no page to check.

By default none of this stops a build. Under `uncheckedLayerOrder: 'error'`, a build that passed can
now stop on a list whose shape this package does not know. The other two cases already stopped it.
