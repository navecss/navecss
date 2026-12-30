---
'@navecss/prune': minor
---

`withNave()` now reads the pages, layouts and other entry files in a folder of `app/` or `pages/`
that is a symbolic link to a folder, as `next build` does. The atoms they use ship, so you no longer
need to list them in `keep` for that reason. Before, those files were not read, and an atom only
they used had no rule.

A build can now ship more atoms, or stop on a `cx()` call or an import in a file it now reads.
With Turbopack, the `next build` layer order check now judges the stylesheets of these files in the
App Router. Before, it warned that it could read no route, or said nothing. A build that passed can
now stop, by default too, if their layers are out of order. The message names the import that fixes
it.

The same applies to a folder of `src/app/` or `src/pages/`, and when `app/`, `pages/`, `src/app/`,
`src/pages/` or `src/` is itself the link: its files were already read, but their imports now
resolve from the real folder too. Otherwise, with this change alone, a project with no linked folder
in `app/` or `pages/` builds as before.
