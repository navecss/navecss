---
'@navecss/core': patch
'@navecss/tokens': patch
---

If you write your own token layer and your project has a dark theme only, set `color-scheme: dark`
on the root element in that layer, not `light dark`. Three texts said `light dark` for this case,
and are now corrected: the header comments of `@navecss/core/no-tokens` and
`@navecss/tokens/no-colors`, and "Your own colours" in the README of `@navecss/tokens`.

If that layer sets `light dark` today, change it to `dark`. With `light dark`, on a system in light
mode, the browser draws a native `<select>` with a light background, unless you give it one of your
own. The reset in `@navecss/core` gives it your light text colour, so its text is very hard to read.

The three texts also now say that `light-dark()` resolves to its light value until something on the
page sets `color-scheme`, where they said until your layer sets it. Only these words change, and no
CSS declaration changes with them.
