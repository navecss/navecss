---
'@navecss/base-ui': minor
---

Base UI's Listbox is now styled: a list of options that is always open, for picking one or several.
Change `@base-ui/react/listbox` to `@navecss/base-ui/listbox` in your import.

It needs `@base-ui/react` 1.10 or later, the version that added it, so like the Password Field it is
imported from its own subpath and `@navecss/base-ui` itself does not export it. Every component but
these two still works from 1.3. Base UI marks it as a preview and exports it as `ListboxPreview`;
this package keeps that name. Base UI may change or rename a preview in a minor release, and the
import can then stop building until a later release of this package follows. The README says how to
avoid that.

The items look like the Select's, with the mark of a selected item in a column before the text. The
stylesheet has four new classes: `nave-base-ui-listbox`, a bordered box with the Input's corners,
which scrolls once you give it a height and in a horizontal list keeps each item on one line;
`nave-base-ui-listbox-label`, the space between the label and the list; and
`nave-base-ui-listbox-item` and `nave-base-ui-listbox-item-indicator`, that column. The shadcn
registry has a copy of the component too, `base-ui-listbox`, which also needs `@base-ui/react` 1.10
or later.

Base UI's Listbox does not work with `Field`, and a form does not send its value. For a choice in a
form, use the Select.
