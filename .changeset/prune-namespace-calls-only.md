---
'@navecss/prune': patch
---

A package listed in `keepFor` that takes Nave's `cx` as a namespace through a specifier of its own, `import * as m from '#cx'`, and uses it only as `m.cx(...)`, now builds with `next build`, as a named import used only in calls already did. Before, `next build` failed on it. The namespace still fails the build when it is passed on, when its `cx` member is exported or bound, or when it is called through a computed key. An `export {} from '#cx'`, which forwards no name, now builds too.
