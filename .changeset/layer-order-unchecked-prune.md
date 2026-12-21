---
'@navecss/prune': minor
---

`withNave()` takes a new option, `uncheckedLayerOrder`. With `uncheckedLayerOrder: 'error'`,
`next build` stops on every App Router route whose layer order it could not check, where by default
it warns and goes on, so such a route cannot pass with only a line in the build log. Every warning
of the check stops the build, with its fix, and so does `experimental.inlineCss`, under which the
check does not run. The default, `'warn'`, changes nothing. Under both values an inversion stops
the build, a route that passes in silence still passes, and the Pages Router, CSS that reaches a
page after it loads and `next dev` are not checked. Under `'error'`, an app whose root `template`,
boundary or slot brings a stylesheet stops on every build, and so does one whose Nave CSS only the
Pages Router loads, until it imports `@navecss/core/layers` first in each App Router root layout;
the README's "Layer order" says what clears each. Any other value is refused when `withNave()` is
called. This needs `@navecss/core` at the same version: upgrade the two together.
