---
'@navecss/base-ui': minor
---

Base UI's Password Field is now styled: a password input with a button that shows and hides what was
typed. Change `@base-ui/react/password-field` to `@navecss/base-ui/password-field` in your import.

It needs `@base-ui/react` 1.10 or later, the version that added it. The package's peer range does not
change, and nothing changes for an app that does not import it. Because an app on an older Base UI
does not have the module, `@navecss/base-ui` itself does not export the Password Field: import it
from its own subpath.

Base UI marks the component as a preview and exports it as `PasswordFieldPreview`; this package keeps
that name. Base UI may change or rename a preview in a minor release, and the import can then stop
building until a later release of this package follows. The README says how to avoid that.

The field takes the Number Field's look and the toggle the Combobox trigger's, so the stylesheet does
not change. The shadcn registry has a copy of it too, `base-ui-password-field`, which also needs
`@base-ui/react` 1.10 or later.
