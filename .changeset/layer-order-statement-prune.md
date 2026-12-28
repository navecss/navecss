---
'@navecss/prune': minor
---

`@navecss/prune/postcss` now writes Nave's layer order statement into each stylesheet that declares
one of Nave's layers, as `@navecss/core/postcss` does from this release. Nave's order then holds
whichever of those stylesheets loads first, also when a page fails on the server and Next.js 16.3.0
or later leaves the browser to add the stylesheets in no fixed order. `@navecss/core`'s release
notes say what changes in your CSS.

The `next build` layer order check has the same rules and less to report. A build that stopped
because a stylesheet of yours came before `@navecss/core/layers` now passes when the plugin wrote
the statement into that stylesheet, because its layers are now in order. The warnings about a route
that registers only some of Nave's layers, and about a stylesheet in a `template`, a boundary or a
parallel-route slot, go away for such a stylesheet too, and so do their stops under
`uncheckedLayerOrder: 'error'`.

Keep `@navecss/core/layers` the first import of your root layout: the plugin does not cover a
stylesheet brought in with `@import './x.css' layer(overrides)`, or another site's. Upgrade
`@navecss/core` with this package: beside an older one, no statement is written and nothing says
so.
