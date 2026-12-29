---
'@navecss/core': minor
---

`@nave` now works in a stylesheet that Tailwind CSS 4 compiles, when `@navecss/core/postcss` is
listed before `@tailwindcss/postcss`. Before, Tailwind removed every `@nave` from such a stylesheet,
in either order, and nothing said so.

**A build that passed can now stop.** It stops only where a `@nave` was not being expanded, or in
the rare case described after this list:

- Tailwind's plugin is listed first. List Nave's first.
- A `@nave` in a stylesheet Tailwind compiles has a problem that went unreported, such as a
  misspelled atom name. Fix what the message names.
- Its rule also holds another PostCSS plugin's at-rule, such as a mixin, or the `@nave` is directly
  inside one. Give the `@nave` a rule of its own.
- Another PostCSS plugin fills in its atom name, as in `@nave $name`. Write the atom's name itself.

The rare case is a stylesheet that Tailwind leaves as it is although it holds an at-rule such as
`@import url(...)` or `@tailwind base`. Nave now expands `@nave` earlier there: before a PostCSS
plugin listed after Nave's that works on the whole stylesheet at once, such as
`postcss-conditionals` or `postcss-px-to-viewport`. With the first, a `@nave` directly inside `@if`
stops the build. With the second, the build passes, but some `px` values in Nave's atoms are now
converted. To get the old result, list that plugin before Nave's.

`onUnknown` decides, as for any other problem: `'error'`, the default, stops the build, and `'warn'`
prints it. With `'warn'` on webpack, delete the `.next` folder after you correct the order.

One case is still not reported: a `@nave` in a file that Tailwind's stylesheet `@import`s. Import
that file from your code. The README's new section, "Tailwind CSS 4", has the whole setup. Without
Tailwind CSS 4 in your PostCSS config, nothing changes.
