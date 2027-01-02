---
'@navecss/prune': patch
---

`next build` no longer warns that no App Router route registers all seven of Nave's layers when only
your Pages Router loads Nave's CSS. `withNave()` now works out from your imports which stylesheets
your App Router loads. When it read them all and none registers one of Nave's layers, there is no
order to check, and it prints nothing.

Under `uncheckedLayerOrder: 'error'`, such an app stopped until it imported `@navecss/core/layers`
in its App Router root layouts. It now passes without that import.

The warning, and the stop, stay when your App Router brings in CSS this package did not read, such
as a Sass file or a font `@import` from another site, or loads Nave's CSS only through
`next/dynamic`. Importing `@navecss/core/layers` first in each App Router root layout still clears
them. A font `@import` has a warning, or a stop, of its own, which that import does not clear: load
the font with a `<link>` in the root layout instead. No build that passed stops because of this
change.
