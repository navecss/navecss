---
'@navecss/prune': patch
---

Fix CSS that other PostCSS plugins left unprocessed in some webpack builds. In 0.6.0, 0.7.0 and
0.8.0, `@navecss/prune/postcss` could keep those plugins from working on a stylesheet that holds
`@nave`, and nothing said so. Turbopack, the default in Next.js 16, gave the right CSS in every
install tested.

You can only have been affected if all of these are true:

- You build with webpack: `next build --webpack` or `next dev --webpack`.
- Your PostCSS config also lists a plugin that works on one rule or declaration at a time, such as
  `postcss-nested`, `postcss-simple-vars` or `postcss-mixins`, before this plugin or after it.
- A stylesheet that holds `@nave` also holds syntax for that plugin.
- Next.js and `@navecss/prune` load the same copy of PostCSS.

To check the last point, run `npm ls postcss` or `pnpm ls postcss --depth 1` before you upgrade.
Compare the version of `postcss` under `next` with the one under `@navecss/prune`. If they differ,
there are two copies and you were not affected. If they are the same, expect one copy.

If all four are true, the CSS of those stylesheets can change with this release: the other plugins
now process them, so nested rules, `$variables` and `@mixin` no longer stay as you wrote them. Check
the pages that use them. A stylesheet without `@nave` was not affected.
