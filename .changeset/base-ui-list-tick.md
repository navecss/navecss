---
'@navecss/base-ui': minor
---

An empty `Select.ItemIndicator` or `Combobox.ItemIndicator` now shows Nave's tick, in the colour of the
item's text. Until now it showed Base UI's own default, the character ✔️. Many systems draw that as an
emoji, which ignores the text's colour and can be nearly invisible in dark mode, so a selected item
could look unselected. The Listbox, new in this release, draws the same tick.

**You have nothing to do if** what you put in these indicators draws something, such as an icon or a
text, or you pass a `render` that has content of its own: they look as before. If you left them empty,
they show the new tick.

**Check these if they are in your app:**

- **An indicator you keep blank on purpose.** It shows the tick now too, whether its children are
  `null`, `false`, `true`, `''`, an empty array or fragment, `undefined` passed as `children`, or a
  component that renders nothing. Hide it with `display: none` on the indicator's `::before`, and show
  what is selected in another way, not by colour alone.
- **A mark your own CSS draws in an empty indicator.** Both show: hide Nave's in the same way. If yours
  is that `::before`, the two mix: move yours to an element inside the indicator, and Nave then draws
  none.
- **A fade-out of your own on an empty indicator with `keepMounted`.** Nave's tick goes as soon as the
  item is no longer selected: it does not fade with the indicator, as ✔️ did. For a mark that fades, put
  your own icon in the indicator.
- **A `render` function that shows the `children` it is given.** With none from you, it now gets `null`
  where it got ✔️. If it puts them inside another element, or does not pass on the other props it is
  given, the item shows no mark at all: draw an icon of your own there.
- **Tests that look for ✔️** in these indicators. They are empty now.

Base UI's own parts, imported from `@base-ui/react`, keep their ✔️. Components you copied from the
registry stay as they are until you run `add` again.
