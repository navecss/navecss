---
'@navecss/prune': minor
---

`withNave()` takes a new option, `uncheckedLayerOrder`. With `uncheckedLayerOrder: 'error'`, every
warning of the layer order check stops `next build`, with its fix, where by default the build
prints it and goes on, so an App Router route the check warns about cannot pass with only a line in
the build log. `experimental.inlineCss`, under which the check does not run, stops the build too. A
route handler is not checked and stops nothing. The default, `'warn'`, changes nothing. Under both
values an inversion stops the build, a route that passes in silence still passes, and the Pages
Router, CSS that reaches a page after it loads and `next dev` are not checked. Under `'error'`, an
app whose root `template`, boundary or slot brings a stylesheet stops on every build, and so does
one with an App Router page when only the Pages Router loads Nave's CSS, until it imports
`@navecss/core/layers` first in each App Router root layout; the README's "Layer order" says what
clears each. Any other value is refused when `withNave()` is called. This needs `@navecss/core` at
the same version: upgrade the two together.
