---
'@navecss/prune': patch
---

Fix a page that lost its styles after an edit to `paths` or `baseUrl` in `tsconfig.json`, a
config it extends, or `jsconfig.json`. It happened with `next build --webpack`, and with
`next dev --webpack` started again after the edit. Turbopack, the default, is not affected.

Next.js does not tell webpack's saved cache about that config, so webpack kept the component an alias
named before the edit, while the stylesheet held the rules of the one it names now. The build passed.
`withNave()` now adds a digest of `paths` and `baseUrl` to webpack's cache version, so the first build
and the first `next dev` after an edit to either start without the saved cache, and you do not have to
delete `.next/cache` yourself. An edit to anything else in the config keeps the cache.

A webpack dev server that is already running still shows the old component after such an edit. Start it
again to see the new one.
