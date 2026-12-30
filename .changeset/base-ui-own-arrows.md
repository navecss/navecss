---
'@navecss/base-ui': minor
---

Nave now draws the arrow and the cross in the parts you leave empty, in the text's colour and as far
from the edge of a field as its text is:

- an arrow in `Select.Icon`, `Combobox.Icon`, `Autocomplete.Icon`, `NavigationMenu.Icon`,
  `Select.ScrollUpArrow` and `Select.ScrollDownArrow`
- a cross in `Combobox.Clear`, `Autocomplete.Clear` and `Combobox.ChipRemove`

Until now Base UI filled all of these but the last with a character of its own, ▼, ▲ or x, which looked
different in every font. An empty `Combobox.ChipRemove` showed nothing.

**You have nothing to do if** what you put in these parts draws something, such as an icon or a text, or
you pass a `render` that has content of its own: they look as before, except a Select's scroll arrows
around a `Select.List`, which Nave now places. If you left them empty, they show Nave's symbol. A clear
button you leave empty is still named "x" when it has no `aria-label`, and an empty `Combobox.ChipRemove`
still has no name without one.

**Check these if they are in your app:**

- **A part you keep blank on purpose.** It shows the arrow or the cross now, whether its children are
  `null`, `false`, `true`, `''`, an empty array or fragment, `undefined` passed as `children`, or a
  component that renders nothing. Hide it with `display: none` on the part's `::before` and `::after`. A
  button you hide it in still works, so show an icon of your own there and give the button an
  `aria-label`: hiding the cross of a clear button also removes the name "x".
- **A symbol your own CSS draws in an empty part.** If it is a background, both show. If it is a mask, it
  cuts Nave's symbol. Hide Nave's as above, with the `aria-label`. If it is the part's `::before` or
  `::after`, the two mix, and hiding Nave's would hide yours too: move yours to an element inside the
  part, and Nave then draws none. A clear button that holds only that element has no name "x" either, so
  give it an `aria-label` too.
- **CSS that hid or changed Base UI's character**, such as `font-size: 0` or `color: transparent`. A font
  size no longer changes the symbol, and `color` still does.
- **The scroll arrows of a Select.** Left empty, each is now at least 1.5rem by 1.5rem, with the arrow in
  the middle. Your own background and any larger size still win. For a smaller one, set `min-inline-size`
  and `min-block-size` too.
- **A `render` function that shows the `children` it is given.** With none from you, it now gets `null`
  where it got the character. If it puts them inside another element, or does not pass on the other props
  it is given, the part shows no symbol at all, and a clear button without an `aria-label` has no name:
  draw an icon of your own there, and give the button an `aria-label`.
- **Tests that look for ▼, ▲ or x** in these parts. They are empty now.
- **The empty `Combobox.ChipRemove`.** The button now reaches `--nave-spacing-control-xs` (4px at a 16px
  root) further towards the end of its chip, so the chip is that much narrower. A `margin-inline-end` of
  your own still wins.

Base UI's own parts, imported from `@base-ui/react`, keep their characters. Components you copied from
the registry stay as they are until you run `add` again.
