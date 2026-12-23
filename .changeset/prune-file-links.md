---
'@navecss/prune': patch
---

Fix warm webpack builds in a project that holds a symbolic link to a file, such as a `CLAUDE.md` that
links to `AGENTS.md`. With `next build --webpack` and a `.next/cache` from an earlier build, every
build after an edit to your code or config failed with "changed after @navecss/prune/postcss read it"
until you deleted `.next/cache`. With `next dev --webpack`, a server started again after an edit made
while it was stopped could go on serving the atoms from before the edit, and nothing said so. A link
anywhere below the project's directory was enough, as was one in a workspace package the app imports,
unless its name begins with a dot. So was a page that is itself a link, or a file there that cannot
be read. Turbopack, the default, was not affected.

webpack fails to record what a stylesheet depends on when a directory it watches holds such a link,
and then never builds that stylesheet again. `withNave()` now adds a small plugin to webpack that has
the stylesheet holding Nave's atoms built again whenever that happens. A project with no such link
builds as before. In one with a link, each webpack build runs the plugin again even when nothing
changed.
