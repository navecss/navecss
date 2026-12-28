---
'@navecss/prune': patch
---

The plugin now follows imports by each config file Turbopack and webpack take them from. Turbopack
and webpack disagree when your app has no `tsconfig.json`: webpack reads your app's `jsconfig.json`
alone, and Turbopack reads the `tsconfig.json` or `jsconfig.json` nearest to the file that imports.
The plugin reads both, so CSS that one of them needs is no longer missing with nothing said:

- on Turbopack, when a workspace package, or a directory of your app, has a config of its own that
  sends an alias to another file.
- on webpack, when your `jsconfig.json` extends another config. webpack does not follow `extends`
  there.

A build that passed can now stop, because a `cx()` call the build cannot read, or an import it
cannot resolve, is reported in the file each bundler takes, whichever one you run. Fix what the
report names, or send the alias to the same file in both configs.

When `next.config` sets `typescript.tsconfigPath`, the config it names counts as the
`tsconfig.json`, and every file follows it. If that config is not there, Turbopack stops and webpack
reads your `jsconfig.json` alone, so the plugin does too.

A build that was right no longer stops in these cases:

- on webpack, a `jsconfig.json` with keys without quotes or another JSON5 form, or one that extends
  a config that is missing or cannot be read.
- on Turbopack, an app with no config of its own below a directory that has one.

A `jsconfig.json` that webpack cannot read either is still reported.

`next dev` on Turbopack, and the check `next build` makes, also notice more of what decides where an
import leads:

- the package your config `extends`: its link in `node_modules` moving to another version, as an
  upgrade with pnpm does, and an edit to its `package.json`. `next dev` on Turbopack kept the old
  CSS under the new page.
- for a stylesheet's `@import`, a file added at an earlier target of its alias.

On webpack, restart `next dev` after either change to the package your config extends, as webpack
reads the config only when it starts.
