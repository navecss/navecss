---
'@navecss/base-ui': minor
---

The components' spacing, corners, borders, focus ring and popup arrows now follow the page's root font size, as their text and control sizes already did. With a 16px root, the browsers' default, and no override of Nave's tokens, this changes no size.

- **Tokens.** Spacing, corners and borders follow through `@navecss/tokens`, so upgrade the two together. The `@navecss/tokens` notes for that release cover pages that set `html { font-size: 62.5% }`. Give an override a unit, on zero too: a bare `0`, which used to work, now removes the gaps and padding described below, and a dialog's maximum width. Write `0px`.
- **Arrows.** A popup's arrow is `0.5rem` where it was `8px`. A `sideOffset` you pass is in pixels and does not grow with it: with `sideOffset={8}`, the arrow overlaps the trigger at a 24px root. Pass a larger one if your pages have a root that size. With `html { font-size: 62.5% }`, an arrow is 5px and no token sets it. For 8px, give the arrow a class of your own: `0.8rem` for `inline-size` and `block-size`, and `-0.4rem` for the offset Nave sets on each side, such as `top` under `[data-side='bottom']`.
- **Focus ring.** Its offset is `round(down, max(2px, 0.125rem), 1px)` where it was `2px`, on every control and on the active option in Combobox and Autocomplete.
- **Room for the ring.** Where the ring needs a gap or padding, it is now at least 4px, and at least 6px inside a list popup, even if you set `--nave-spacing-control-xs` or `--nave-spacing-control-sm` to a lower length. Setting them to `0px` no longer makes the controls of a Toolbar, for one, touch: set `gap` in a class of your own.
- **Dialog and Alert Dialog.** On a narrow window, their padding and their distance from the window's edge stop at 24px, or at 6% of the window's width if that is more. You see it at a large root, or if you set `--nave-spacing-content-lg` above 24px.

Components you copied from the registry keep the arrow, the ring offset and the gaps they were copied with. Run `add` again to take these rules.
