---
'@navecss/core': patch
---

`@nave` now knows four more CSS properties, read from mdn-data 2.39.0: `color-interpolation`,
`text-autospace-size`, `text-decoration-skip-spaces` and `view-transition-group`. A marker on a
directive that names one of them is no longer reported as "not a CSS property", and `all` counts as
resetting each of them, as it does every other property it resets. No property was removed or
changed, and none of Nave's atoms sets one of the four, so no warning about a later declaration
overriding an atom changes.
