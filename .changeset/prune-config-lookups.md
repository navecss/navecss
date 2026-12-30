---
'@navecss/prune': patch
---

The plugin now follows the `paths` of a `tsconfig.json` to the file Next.js bundles in three more
cases:

- when `paths` or `baseUrl` is written with `${configDir}`. Neither bundler finds the file such a
  target names, so both go on to the next target, or to the package of that name. The plugin read
  the file the target names and nothing else, so the stylesheet missed the rules of the file on the
  page, with nothing said. It now reads both: the file the target names is still read, because
  `next.config` can alias it too.
- when the config extends one from a package that is installed twice, and the `exports` of the
  nearer copy do not offer it. Both bundlers go on to the copy further up. The plugin stopped a
  correct build, and said that `extends` names no config file it can read.
- when the config extends one from a package, and Node finds another file under that name than
  TypeScript does, such as `next.js` beside `next.json`, or a config the package's `exports` give
  only under `types`. From 16.3 on, webpack then starts the `paths` of that config from the project
  directory. The plugin started them from the package, so the stylesheet could miss rules with
  nothing said. It now reads the file in both places. Adding or removing such a file also makes
  webpack drop its saved cache, so a later build does not show the component from before.

A build that passed can now stop, because a `cx()` call the build cannot read, or an import it cannot
resolve, is reported in the files it now reads as well, also in one your bundler leaves out.
