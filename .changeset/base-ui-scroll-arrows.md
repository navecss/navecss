---
'@navecss/base-ui': minor
---

Nave now places the scroll arrows of a Select. Put `Select.ScrollUpArrow` and `Select.ScrollDownArrow`
around the `Select.List`, all three directly inside the `Select.Popup`. Each arrow lies along its edge of
the popup, as wide as the popup and with its background. Until now they had no place, and showed over the
items or beside them. As before, they show while the list itself scrolls, as it does in a long Select
that opens over its trigger, and never when the Select is opened by touch.

It also fixes a long Select that opens over its trigger and has a `Select.List`, **with or without scroll
arrows**. Its popup was cut to the height left below the trigger, so the chosen item could open tens of
pixels away from the trigger's text. The popup now takes the height Base UI gives it, up to the height of
the window, and the chosen item lines up with the trigger's text. There is one exception: with scroll
arrows and a trigger near the top of the window, the item opens lower, by up to about 15px at the default
text size, to stay clear of the up arrow. At larger text sizes it moves further, and near the bottom of the
window it can open higher, to stay clear of the down arrow.

**Check these if they are in your app:**

- **Anything you place outside the popup from within it**, such as a scroll arrow above its edge. In a
  Select with a `Select.List`, it is now cut off while the popup is open over its trigger, because the popup
  is `position: relative` there.
- **Anything else in the popup beside the list and the arrows**, such as a header or a search field. It now
  goes under an arrow.
- **Scroll arrows you place yourself.** What you do not set now comes from Nave: the arrow is as wide as the
  popup, 1.5rem high, `display: flex`, and against its edge. Your own background and any larger size still
  win. To make an arrow you leave empty smaller, set `min-inline-size` and `min-block-size` too. Your
  position still wins, with one addition: with `right`, also set `left: auto`; with `bottom` on the up
  arrow, `top: auto`; with `top` on the down arrow, `bottom: auto`; and in a right-to-left page, with
  `left`, `right: auto`. If your arrows are taller than Nave's, set `scroll-padding-block` to their height
  on the `Select.List`.
- **The top of the list under your own up arrow**, for example a fade. While that arrow shows, the
  top of the list is cut off, wherever you put the arrow: about the first 1.6rem in a popup over its trigger
  with only the list and the arrows in it, and about 1.2rem in a popup beside its trigger or with something
  else in it. Set `clip-path: none` on the `Select.List` to undo it. The cut fits Nave's own padding and
  arrow height: if you change either, items can show over the arrow's lower edge.
- **Scroll arrows with `keepMounted`.** One is now hidden when there is nothing to scroll to, or when the
  Select is opened by touch.
- **A height you count on for a long Select.** It can now be as tall as the window. To limit it, set
  `alignItemWithTrigger={false}` on the `Select.Positioner` and
  `max-height: min(20rem, var(--available-height))` on the `Select.Popup`, with your own height in place of
  `20rem`. Keep the `min()`: with a height alone, the popup can reach outside a short window, and the item the
  keyboard moves to with it. The popup then opens beside its trigger, and scroll arrows show only if the
  `Select.List` is what scrolls. A `max-height` in pixels without that prop is kept too, but the popup can
  open away from its trigger.

Nothing changes for scroll arrows without a `Select.List`, for the height of a popup that opens beside its
trigger, or for the other components. Components you copied from the registry stay as they are until you run `add` again.
