---
'@navecss/eslint-plugin': patch
---

`@navecss/style-values` now allows `zIndex: -1` in a JSX `style` object, as a number or a string, beside `auto` and `0`. It places an element behind the content of its own stacking context, so it needs no layer token. Other numbers, such as `-2` and `1`, are still reported.

The release of `@navecss/stylelint-config` that comes with this one allows `z-index: -1` in a stylesheet too.
