---
'@navecss/prune': patch
---

The layer order check `withNave()` runs on `next build` now recognises your layouts and pages when
`pageExtensions` holds an extension with a dot of its own, such as `page.jsx`, with files named
`layout.page.jsx` and `page.page.jsx`. It took them for files that are neither, so it could warn
about an app whose order holds, and only warned about one whose layers are out of order.

A build of such an app can now stop where it was warned about before, by default too, if its layers
are out of order. The message names the layout and the import that fixes it. An app that sets no such
extension builds as before.
