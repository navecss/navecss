---
'@navecss/prune': patch
---

In a stylesheet that holds `@nave`, `@navecss/prune/postcss` kept other PostCSS plugins from
running, and nothing said so. This affects 0.6.0, 0.7.0 and 0.8.0. It happened to every plugin that
works node by node, such as `postcss-nested`, `postcss-simple-vars` and `postcss-mixins`, whether
listed before it or after it, so nested rules, `$variables` and `@mixin` reached the browser as
written. Those plugins now do what they do without it.

If your PostCSS config lists such a plugin, the CSS of each stylesheet that holds `@nave` can change
with this release. A stylesheet without one was not affected.
