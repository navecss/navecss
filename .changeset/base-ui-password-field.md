---
'@navecss/base-ui': minor
---

Base UI's Password Field is now styled: a password input with a button that shows and hides what was
typed. Change `@base-ui/react/password-field` to `@navecss/base-ui/password-field` in your import.

It needs `@base-ui/react` 1.10 or later, the version that added it. Every other component still works
from 1.3, and the package's peer range does not change. Because an app on an older Base UI does not
have the module, `@navecss/base-ui` itself does not export the Password Field: import it from its own
subpath.

Base UI marks the component as a preview and exports it as `PasswordFieldPreview`; this package keeps
that name. The field takes the Number Field's look and the toggle the Combobox trigger's, so the
stylesheet does not change. The shadcn registry has a copy of it too, `base-ui-password-field`.
