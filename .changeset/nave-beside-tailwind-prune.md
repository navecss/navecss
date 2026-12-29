---
'@navecss/prune': minor
---

When Tailwind CSS 4's `@tailwindcss/postcss` is listed before `@navecss/prune/postcss`, Tailwind
removes each `@nave` from the stylesheets it compiles, and nothing said so. Now `next build` stops
and lists each one, and `next dev` lists them in its terminal.

**A build that passed can now stop.** It stops only where a `@nave` was not being expanded. To fix
it, list `@navecss/prune/postcss` first. If your PostCSS config takes its plugin list from another
file and you build with webpack, delete the `.next` folder too. `onUnknown` in `withNave()` decides,
as for any other problem in a `@nave`: `'error'`, the default, stops the build, and `'warn'` prints
it.

One case is still not reported: a `@nave` in a file that Tailwind's stylesheet `@import`s. Import
that file from your code. The README's new section, "Tailwind CSS 4", has the setup. The README also
says now that this plugin does not expand a `@nave` that a mixin holds or one whose atom name is a
variable.
