---
'@navecss/stylelint-config': minor
---

New entry, `@navecss/stylelint-config/color`: the color part of the check that values use a `var()` or an admitted keyword, on its own. Name it in `extends`, inside an `overrides` entry, to check only colors in your old stylesheets while the rest of the project keeps the full config. It has the same allowed values and message as the full config, and adding it changes nothing in the default export.

The README also says how to check your own custom property names with stylelint's `no-unknown-custom-properties` rule.
