---
'@navecss/core': patch
---

The `@navecss/core/no-tokens` header now says to set `color-scheme` in a token layer you write
yourself, to the schemes its values support. That entry imports no token layer, so nothing else
sets it.
