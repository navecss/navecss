---
'@navecss/base-ui': patch
---

A Checkbox or a Radio whose indicator has `keepMounted` no longer looks checked while it is not. Base UI
keeps that indicator on the page all the time, and Nave drew its tick or its dot in it all the time too.
The mark is now hidden while the control is unchecked, as it now is in a Select's or a Menu's items.

You have nothing to do if you do not pass `keepMounted` to these indicators. If you do, the README has more
under "Checkbox and Radio with `keepMounted`":

- **A CSS fade-out on the indicator itself still shows**, and the dash of an indeterminate Checkbox does too.
  If the fade is on `[data-ending-style]`, transition `opacity` only: with `all`, or with `visibility` in the
  list, the mark comes back for as long as the fade lasted, then goes. Do not fade out the mark of a
  Checkbox that can be indeterminate: once it is unchecked, its dash turns into a tick until the fade ends.
- **If you fade the mark out with JavaScript instead**, set `visibility: visible` on the indicator with a
  class of your own, end the fade at `opacity: 0`, start there too while the indicator has
  `data-unchecked`, and go back to `opacity: 1` when it loses that attribute. Otherwise the control can
  look checked while it is not, or show no mark while it is.
- **If you draw something there on purpose while the control is unchecked**, it is hidden now too. The
  README has the CSS that shows it, and takes away Nave's own tick or dot in that state.

The README's Combobox example now names its input and the button that opens the list, with `aria-label`.
If you copied that example, add both names to yours: without them, a screen reader does not say what the
field is for, and announces the button only as a button.

Components you copied from the registry stay as they are until you run `add` again.
