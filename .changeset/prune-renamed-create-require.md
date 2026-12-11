---
'@navecss/prune': patch
---

A `cx` taken through a `createRequire` imported under another name from `node:module` or `module` (`import { createRequire as load } from 'node:module'`, then `load(import.meta.url)('@navecss/core/cx')`) is now read like one taken through `createRequire` itself. `next build` reports it as a `cx` the build cannot read, where before the module passed unread and the classes its calls render had no rule. A `createRequire` assigned to another name (`const r = createRequire`) is still not read.
