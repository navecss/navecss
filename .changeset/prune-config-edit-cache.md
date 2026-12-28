---
'@navecss/prune': patch
---

Fix a page that still showed the old component, and could lose its styles, after an edit to `paths`
or `baseUrl` in `tsconfig.json`, a config it extends, or `jsconfig.json`. It happened with
`next build --webpack`, and with `next dev --webpack` started again after the edit. Turbopack, the
default, is not affected.

Next.js does not tell webpack's saved cache about that config, so webpack kept the component that an
import led to before the edit, while the stylesheet held the rules of the one it leads to now. The
build passed. `withNave()` now adds a digest of `paths` and `baseUrl` to webpack's cache version. So
after a change to either one, the first build and the first `next dev` start without the saved
cache, and you do not have to delete `.next/cache` yourself, except in the case below. An edit that
changes neither, such as one to `strict` or `include`, keeps the cache.

A webpack dev server that was running when you made the edit can still show the old component. Stop
it and start it again to see the new one. If you made the edit while it was running and then put the
old value back, the next `next dev` can still show the component from the edit, without its styles.
Stop it, delete `.next/cache` and start it again.
