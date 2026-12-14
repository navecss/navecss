---
'@navecss/core': patch
---

The PostCSS plugin now reads a declaration's `!important` flag as `true` or `false`. PostCSS
leaves the flag unset on a declaration without `!important`, and its types say so from 8.5.34, so
`@navecss/core` built against that version failed to compile. Nothing changes in what the plugin
emits.
