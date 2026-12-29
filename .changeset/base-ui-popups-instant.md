---
'@navecss/base-ui': minor
---

The popups of Select, Combobox, Autocomplete and Preview Card now open and close at once, with no
fade, when Base UI marks the change as instant, as Menu and Popover already do. Every other open and
close fades as before (100ms with the shipped tokens).

- Preview Card, from Base UI 1.3.0: a card opened by keyboard focus no longer fades in. Closing with
  Escape no longer fades, and neither does tabbing away or clicking outside a card that was opened
  by focus. A card opened by hover still fades in.
- Select, Combobox and Autocomplete, from Base UI 1.10.0: opening with the keyboard, picking an
  option with Enter and closing with Escape no longer fade. Typing to open, opening or picking with
  a pointer, clicking outside and tabbing away still fade. Earlier Base UI versions do not mark
  these three, so they behave as before.

**Check these if they are in your app:**

- **CSS or tests that name Nave's own class on one of these popups.** They no longer carry
  `nave-base-ui-popup-fade`; they carry `nave-base-ui-popup-motion`. Nave's classes are internal and
  a release can change them. Pass a `className` of your own to the part and use that.
- **Components you copied from the registry.** They stay as they are until you run `add` again.
