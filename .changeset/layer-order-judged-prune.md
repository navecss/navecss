---
'@navecss/prune': minor
---

The `next build` layer order check now judges App Router routes that have a stylesheet in a
`template`, a `loading`, `error` or `not-found` boundary or a parallel-route slot. Before, one such
stylesheet at the app's root put every route under a "not checked" warning, whether the order was
right or not. Now it is ignored when it registers none of Nave's layers, or when the layouts above
it register all seven first. Otherwise the warning names the entry and the fix:
`@navecss/core/layers` as the first import of the root layout, and, for a file above the root
layout, that stylesheet opened with `@import url('@navecss/core/layers');` too.

A build that passed with that warning can now stop, but only when a layout or the page registers one
of Nave's layers before Nave's order. It is the inversion that already stopped other routes, with
the same fix, and a `@layer` under a condition that is false in the browser still counts. A
`template`, `loading` or slot stylesheet that registers one of Nave's layers and may come first
keeps it a warning.

A stylesheet that a `template`, boundary or slot shares with a nested layout or the page is no
longer skipped. So a route that passed in silence can now be warned about, or stop under
`uncheckedLayerOrder: 'error'`, and a route that stopped can now be warned about instead.

A parallel-route slot's page is now judged together with the page it is shown beside, when both have
the same URL. Before, it was also judged on its own, without that page, so a build whose order was
right could stop, and one route could be named in two warnings. When the slot's own stylesheet is
what is out of order, a build that stopped now warns and names the slot, even where that order is
wrong. Under `uncheckedLayerOrder: 'error'` it still stops.

Two other false results are gone. With Turbopack, when a root `template` and a nested layout import
the same stylesheet and it registers all seven first, the nested layout's own order no longer stops
the build: the route is warned about. With webpack, a Server Component `template` that imports the
root layout's `globals.css` no longer brings the warning that no App Router route registers all
seven.
