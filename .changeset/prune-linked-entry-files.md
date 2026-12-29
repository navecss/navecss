---
'@navecss/prune': minor
---

`withNave()` now reads a page, layout or other entry file that is a symbolic link to a file the way
Next.js does: its imports resolve from the folder that holds the real file. They still resolve from
the link's folder too, so no atom that shipped before goes missing. Before, only the link's folder
was used: a build could stop on an import it could not resolve, or miss the atoms of a file Next.js
bundles. A build can now ship more atoms, or stop on a `cx()` call in a file it now reads.

With Turbopack, the `next build` layer order check now judges the stylesheets of such a file in the
App Router. Before, it warned that it could read no route, or warned naming another file, or said
nothing; under `uncheckedLayerOrder: 'error'` a warning stopped the build. A build that passed can
now stop, by default too, if a linked file's layers are out of order. The message names the import
that fixes it.

A folder in `app/` or `pages/` that is a symbolic link is still not read: list the atoms its pages
use in `keep`. A project with no linked entry file builds as before.
