---
'@navecss/core': minor
---

`vite build` now fails on a page whose stylesheets register Nave's layers out of order, where it
passed before. For each HTML page the build writes, `navePlugin()` from `@navecss/core/vite` reads
the page's inline styles and stylesheets in the order the page loads them and replays the layers
they register. If one of them registers a layer of Nave's before Nave's layers are registered,
which inverts the order your CSS is written against, the build fails and names the page, the
stylesheet and the layer. To fix it, import `@navecss/core/layers` first in your entry, before
anything that brings a stylesheet. A layer of your own registered ahead of Nave's is still allowed.
A `@layer` inside `@media` or `@supports` counts even where its condition is false, so a page that
registers one there ahead of Nave's fails too; the same fix clears it. Where a page loads a
stylesheet from another site's URL before Nave's layers are registered, by a `<link>` or by an
`@import` in its CSS, the plugin cannot read it, so it warns, naming the page and the URL, and the
build goes on: Nave's order statement in a `<style>` first in the page's `<head>` fixes it. A page
that registers some of Nave's seven layers and not all gets a warning too, unless it registers
only the two token layers. A build whose HTML pages Vite
does not write, such as Astro's, is not checked, and neither is the dev server.

`@navecss/core/collect` exports `replayLayerOrder()`, the reader this check and `@navecss/prune`'s
use: it takes a page's stylesheets, in order, and says whether they register Nave's layers in
order. The subpath is not meant for application code.
