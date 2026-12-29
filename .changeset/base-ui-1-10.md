---
'@navecss/base-ui': patch
---

Base UI 1.10.0 is now tested, alongside every minor from 1.3.0 to 1.9.0. The components this package
already styles get no new parts or functions: the ones Base UI 1.10.0 adds to them are left out,
because this package supports Base UI from 1.3 and an app on an older Base UI would fail to build on
a name it does not export. The README lists what is left out:

- The Select's filtering parts, `Select.FilterProvider`, `Select.Input`, `Select.Clear`,
  `Select.Empty` and `Select.useFilter`, which Base UI marks as a preview. Import them from
  `@base-ui/react/select`; Nave does not style them.
- The objects that name the data attributes of more parts, such as `ComboboxChipDataAttributes`.
  They come through as types only; import their values from Base UI.
- Four types under a part: `Select.Root.HighlightEventDetails`, `Select.Root.HighlightEventReason`,
  and the type parameter of `Menu.RadioGroup.Props` and `ContextMenu.RadioGroup.Props`. Their flat
  names, such as `SelectRootHighlightEventDetails` and `MenuRadioGroupProps<Value>`, work from this
  package.
