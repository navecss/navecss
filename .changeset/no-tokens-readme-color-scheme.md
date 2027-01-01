---
'@navecss/core': patch
---

This package's README now says that `@navecss/core/no-tokens` sets no `color-scheme`. If you write
the token layer yourself, set it on the root element in that layer, to the schemes your values
support: `light dark` if they carry light and dark values, `light` if they are light only, and
`dark` if they are dark only. Until something on the page sets it, `light-dark()` resolves to its
light value whatever the browser prefers. Only the README changed.
