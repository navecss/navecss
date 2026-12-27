---
'@navecss/base-ui': minor
---

The marks of selected and checked items now line up in one column before the text, in the Select, the
Combobox, the Menu and the Context Menu. Until now each mark sat where you wrote it, so marks after
the text were all in different places.

**What changes in your app:**

- **Every Select, Combobox, checkbox and radio item keeps room for the mark**, selected or not. Its
  text starts further in, by `--nave-size-icon-sm` plus `--nave-spacing-control-sm`: 1.375rem, unless
  you set those tokens. A popup as wide as its longest item gets wider by as much.
- **The mark is in that room wherever you write it in the item**, in a box as wide as
  `--nave-size-icon-sm`. A margin that pushed it to the far end no longer does.
- **In a menu with checkbox or radio items, the other items keep the room too**, so all the text lines
  up. A menu with neither looks as it did, and so does the Autocomplete, whose items have no indicator.

**To keep an item as it was,** for one with no indicator or whose indicator you place yourself, hide
the room with a class of your own in `@layer components.consumer`: `display: none` on the item's
`::before`, or on its `::after` for a `Combobox.Item`, whose `::before` is the focus ring. Give an
indicator you place yourself `position: static`. The README has the rule, under "Selected items".

Components you copied from the registry stay as they are. Run `add` again to take these rules.
