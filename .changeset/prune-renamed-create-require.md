---
'@navecss/prune': patch
---

A `cx` taken through a `createRequire` imported under another name from `node:module` or `module` (`import { createRequire as load } from 'node:module'`, then `load(import.meta.url)('@navecss/core/cx')`) is now read like one taken through `createRequire` itself. `next build` fails and names the module as one that imports `cx` through a specifier the build does not follow, where before the module passed unread and the classes its calls render had no rule. A `createRequire()` result under a TypeScript assertion (`as`, `satisfies` or `!`), or a require function asserted where it is called (`(r as NodeRequire)('@navecss/core/cx')`), is read the same way. A `createRequire` assigned to another name (`const r = createRequire`) is still not read.
