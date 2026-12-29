---
'@navecss/base-ui': minor
---

Nave now places the scroll arrows of a Select. Put `Select.ScrollUpArrow` and `Select.ScrollDownArrow`
around a `Select.List` in the `Select.Popup`, and each lies along its edge of the popup, with the arrow in
the middle and the popup's background behind it. Until now they had no place, and the arrows showed
over the items or beside them. An item the keyboard moves to stops clear of them.

It also fixes a long Select that opens over its trigger and has a `Select.List`, **with or without scroll
arrows**. Its popup was cut to the height left below the trigger, so the chosen item could open tens of
pixels away from the trigger's text. The popup now takes the height Base UI gives it, up to the height of
the window, and the chosen item lines up with the trigger.

**Check these if they are in your app:**

- **Scroll arrows you place yourself.** Your own position, size and background still win. What you do not
  set now comes from Nave: the arrow is as wide as the popup, about 1.4rem high, `display: flex`, and
  against its edge.
- **Scroll arrows you show over the items, such as a fade.** While the up arrow shows, the first 1rem of the
  list under it is cut off, so that no item shows through. Set `clip-path: none` on your `Select.List` to
  undo it.
- **Scroll arrows with `keepMounted`.** One with nothing to scroll to is now hidden. Set
  `visibility: visible` on it to keep it in view.
- **A height you count on for a long Select.** Set a `max-height` in pixels on the `Select.Popup`, and Base
  UI keeps to it.

Nothing changes for scroll arrows without a `Select.List`, for the height of a popup that opens beside its
trigger, or for the other components. Components you copied from the registry stay as they are until you run `add` again.
