---
'@navecss/prune': patch
---

Fix a `next build --webpack` that stopped with "app/ changed after @navecss/prune/postcss read it"
when no file had changed. It happened when `.next/cache` was written on a machine, or in a terminal,
set to one language and used in another: Czech puts `chip` after `hover` and English before it, so
an `app` directory with folders of those names looked like it had changed. Turbopack, the default, is
not affected.

The package now lists files and folders in the same order in every language. You do not have to
delete the cache when you upgrade.
