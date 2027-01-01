---
'@navecss/stylelint-config': patch
---

`z-index: -1` is now allowed, beside `auto` and `0`. It places an element behind the content of its own stacking context, so it needs no layer token. A Slider you copy from the registry uses it, for the bar behind its focus ring, and would have been reported without this.
