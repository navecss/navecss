---
'@navecss/prune': patch
---

A package listed in `keepFor` that imports Nave's `cx` as a namespace through a specifier of its own, such as `import * as m from '#cx'`, and only calls it (`m.cx('flex')`), no longer fails `next build`: it is the package's own call, as a named import only called already was. Before, the namespace was judged handed out and the build failed with no way to clear it. A namespace that is passed on, has its `cx` member exported or bound, or is called through a computed key still fails.
