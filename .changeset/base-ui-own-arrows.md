---
'@navecss/base-ui': minor
---

Nave now draws the arrow and the cross in the parts you leave empty, in the text's colour and with the
same space around them in every field:

- an arrow in `Select.Icon`, `Combobox.Icon`, `Autocomplete.Icon`, `NavigationMenu.Icon`,
  `Select.ScrollUpArrow` and `Select.ScrollDownArrow`
- a cross in `Combobox.Clear`, `Autocomplete.Clear` and `Combobox.ChipRemove`

Until now Base UI filled all of these but the last with a character of its own, ▼, ▲ or x, which looked
different in every font. An empty `Combobox.ChipRemove` showed nothing.

**You have nothing to do if** you put an icon or a text in these parts, or pass a `render` that has
content of its own: they look as before. If you left them empty, they show Nave's symbol. A clear button
without an `aria-label` is still named "x".

**Check these if they are in your app:**

- **A part you keep blank on purpose**, with `null` or `false` as its children. It shows the arrow or the
  cross now. Hide it with `display: none` on the part's `::before` and `::after`.
- **A symbol your own CSS draws in an empty part.** If it is a background or a mask, both show, or the
  mask cuts Nave's symbol. If it is the part's `::before` or `::after`, the two mix. Hide Nave's as above,
  or move yours to an element inside the part, and Nave then draws none.
- **CSS that hid or changed Base UI's character**, such as `font-size: 0` or `color: transparent`. A font
  size no longer changes the symbol, and `color` still does.
- **The scroll arrows of a Select.** Each is now a box of 1rem by 1rem with the arrow in the middle. Your
  own position, size and background still win, and Nave still gives them none of its own.
- **A `render` function that shows the `children` it is given.** With none from you, it now gets `null`
  where it got the character.
- **Tests that look for ▼, ▲ or x** in these parts. They are empty now.
- **Your own margins on the empty `Combobox.ChipRemove`.** The button now reaches 4px further towards the
  end of its chip, so the chip is that much narrower.

Base UI's own parts, imported from `@base-ui/react`, keep their characters. Components you copied from
the registry stay as they are until you run `add` again.
