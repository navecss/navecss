---
'@navecss/base-ui': minor
---

Base UI's Listbox is now styled: a list of options that is always open, for picking one or several.
Change `@base-ui/react/listbox` to `@navecss/base-ui/listbox` in your import.

It needs `@base-ui/react` 1.10 or later, the version that added it, so like the Password Field it is
imported from its own subpath and `@navecss/base-ui` itself does not export it. Every component but
these two still works from 1.3. Base UI marks it as a preview and exports it as `ListboxPreview`;
this package keeps that name.

The items look like the Select's, with the mark of a selected item in a column before the text. The
stylesheet has four new classes: `nave-base-ui-listbox`, a bordered box with the Input's corners,
which scrolls once you give it a height; `nave-base-ui-listbox-label`, the space between the label
and the list; and `nave-base-ui-listbox-item` and `nave-base-ui-listbox-item-indicator`, that
column. The shadcn registry has a copy of the component too, `base-ui-listbox`.
