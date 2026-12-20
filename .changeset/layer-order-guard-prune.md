---
'@navecss/prune': minor
---

`next build` now fails on an App Router route whose stylesheets register Nave's layers out of
order, where it passed before. For each App Router route, `withNave()` reads the stylesheets
Next.js links for it, root layout first, then each nested layout, then the page, and replays the
layers they register. If one of them registers a layer of Nave's before Nave's layers are
registered, the build stops and names the route, the stylesheet and the layer. A component whose
stylesheet declares a layer, imported ahead of Nave's stylesheet in the root layout, does this. To
fix it, make `@navecss/core/layers`, or an `app.css` that opens with it, the first import of your
root layout. An inline `<style>` does not fix it: on the App Router, Next.js places its stylesheets
ahead of it. A `@layer` inside `@media` or `@supports` counts even where its condition is false,
and the same fix clears that. Next.js lists a route's stylesheets in files it writes for its own
use, not in a documented API, so the build stops only on a list it read whole; it warns about the
routes it cannot read whole, in one warning per reason, and a route that uses no Nave CSS passes
silently when its stylesheets all exist, import nothing from another site and come from its layouts
or its page. One reason is an `@import` of another site's stylesheet ahead of Nave's layers, which
Next.js can move above them: load such a stylesheet with a `<link>` in the root layout instead. If
the build cannot read one of the files in which Next.js lists routes' stylesheets, it checks none
of the routes in that file, and one warning names each such file. The Pages Router, CSS that
arrives on client-side navigation or through `next/dynamic`, and `next dev` are not checked, and
with `experimental.inlineCss` set the check does not run. This needs `@navecss/core` at the same
version: upgrade the two together.
