---
'@navecss/base-ui': minor
---

An empty `Select.ItemIndicator`, `Combobox.ItemIndicator` or `ListboxPreview.ItemIndicator` now shows
Nave's tick, in the colour of the item's text. Until now it showed Base UI's own default, the character
✔️. Many systems draw that as an emoji, which ignores the text's colour and can be nearly invisible in
dark mode, so people could not see which item was selected.

**You have nothing to do if** you put an icon or a text in these indicators, or pass a `render` that has
content of its own: they look as before. If you left them empty, they show the new tick.

**Check these if they are in your app:**

- **An indicator you keep blank on purpose**, with `null` or `false` as its children. It shows the tick
  now too. Hide it with `display: none` on the indicator's `::before`.
- **A mark your own CSS draws in an empty indicator.** Both show: hide Nave's in the same way. If yours
  is that `::before`, the two mix: move yours to an element inside the indicator, and Nave then draws
  none.
- **A `render` function that shows the `children` it is given.** With none from you, it now gets `null`
  where it got ✔️.
- **Tests that look for ✔️** in these indicators. They are empty now.

Base UI's own parts, imported from `@base-ui/react`, keep their ✔️. Components you copied from the
registry stay as they are until you run `add` again.
