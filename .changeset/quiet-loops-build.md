---
'@navecss/prune': patch
---

`withNave()` no longer breaks the build of a project that holds a symbolic link to a folder the link is in, or two workspace packages that depend on each other. With webpack, such a build could stop with `RangeError: Invalid array length`, hang, or exit 0 with nothing built. With Turbopack, it could stop with an unexpected error, or hang. A project like this that builds without `withNave()` now builds with it.

With webpack, the stylesheet that imports Nave is built again on every build in such a project. Other projects build as before.
