---
'@navecss/core': minor
---

Nave's spacing, corners, border widths and focus ring now follow the page's root font size. With a 16px root, the browsers' default, and no override of these tokens, nothing changes size.

- The `gap`, `rounded`, `roundedCard` and `border` atoms, the reset's `hr`, and any CSS of yours that reads these tokens follow through `@navecss/tokens`.
- The `focusRing` atom's `outline-offset` is `round(down, max(2px, 0.125rem), 1px)` where it was `2px`: 2px at a 16px root, 3px at a 24px root. Its width falls back to the same value when the token is missing.

With `html { font-size: 62.5% }`, a 16px gap becomes 10px. The `@navecss/tokens` notes for this version have the overrides that restore the old sizes, and say what changes if you override these tokens or read them in JavaScript.

If you load a token file you built yourself, run `navecss-tokens build` again. Until you do, its gaps stay in pixels while the ring's offset grows, so at a 24px root the ring can reach past a 4px gap.
