---
'@navecss/base-ui': minor
---

The marks of selected and checked items now line up in one column before the text, in the Select, the
Combobox, the Menu and the Context Menu. Until now each mark sat where you wrote it, so marks after
the text were all in different places.

**You have nothing to do if** every item that can be selected or checked has an indicator with an icon
up to 1rem wide, and you neither style the items or the indicators yourself nor pass `keepMounted`.
What you will see:

- **Every Select, Combobox, checkbox and radio item keeps room for the mark**, selected or not. Text
  that had no mark before it starts 1.375rem further in: `--nave-size-icon-sm` plus
  `--nave-spacing-control-sm`, so another length if you set those tokens. A popup as wide as its
  longest item can get wider by as much.
- **In a menu with checkbox or radio items, the other items keep the room too.** A menu with neither
  looks as it did, and so does the Autocomplete, whose items have no indicator.
- **A Select's popup opens 1.375rem further toward the start**, so that the chosen item still covers
  the value. It stays where it was if you write the mark before the text and a value is chosen. When
  the trigger is less than about 2rem from that edge of the window, there is no space for this, and the
  item's text sits to the side of the value.

**Check these if they are in your app.** The README says what to write, under "Selected items":

- **An empty indicator in a Menu or a Context Menu.** It now shows a mark while its item is checked: a
  tick in a checkbox item, a dot in a radio item. Until now it showed nothing. If your own CSS draws a
  mark there, both show: hide Nave's with `display: none` on the indicator's `::before`. If yours is
  that `::before`, the two mix: move yours to an element inside the indicator, and Nave then draws none.
- **Items with no indicator, and the cells of a `grid` Combobox.** They keep the room too. Take it out
  with the README's rule.
- **An indicator you place yourself, or one wider than 1rem, such as a word.** It is now in the column,
  in a box 1rem wide: a margin no longer pushes it to the far end, and a word runs over the text. The
  same rule puts it back where you wrote it, with `position: static` and `inline-size: auto`.
- **Items you lay out yourself** with `justify-content`, `flex-direction: column` or `display: block`.
  The text or the mark moves. Take the room out there too.
- **Content of your own in an item's `::before`, or in a `Combobox.Item`'s `::after`.** The room is
  drawn there now, so your content sits at the start, squeezed into 1rem. Write it as an element inside
  the item instead.
- **A background on items, such as the selected ones.** It can now cover the edge of the focus ring on
  the item before it, as it already did in the Combobox. Give the focused item `position: relative` and
  `z-index: 1`.
- **Indicators with `keepMounted`.** They are now hidden while their item is not selected or checked. If
  you draw something there on purpose, such as an empty box, set `visibility: visible` on them.

Components you copied from the registry stay as they are until you run `add` again.
