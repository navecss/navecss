---
'@navecss/base-ui': patch
---

A Checkbox or a Radio whose indicator has `keepMounted` no longer looks checked while it is not. Base UI
keeps that indicator on the page all the time, and Nave drew its tick or its dot in it all the time too.
The mark is now hidden while the control is unchecked, as it now is in a Select's or a Menu's items.

You have nothing to do if you do not pass `keepMounted` to these indicators. If you do:

- **A CSS fade-out on the indicator itself still shows**, and the dash of an indeterminate Checkbox does too.
- **If you fade the mark out with JavaScript instead**, set `visibility: visible` on the indicator with a
  class of your own, end the fade at `opacity: 0`, and start an unchecked control there too. Otherwise the
  mark shows while the control is unchecked, and it looks checked.
- **If you draw something there on purpose while the control is unchecked**, set `visibility: visible` and
  `border: 0` on the indicator's `[data-unchecked]` state: the border is Nave's own tick or dot.

The README's Combobox example now names its input and the button that opens the list, with `aria-label`.
If you copied that example, add both names to yours: without them, a screen reader does not say what the
field is for, and announces the button only as a button.

Components you copied from the registry stay as they are until you run `add` again.
