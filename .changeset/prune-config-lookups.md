---
'@navecss/prune': patch
---

The plugin now finds the file Next.js bundles in more projects whose `tsconfig.json` uses
`${configDir}`, or extends a config from a package.

In these cases the stylesheet could miss the rules of a file on the page, with no message:

- `${configDir}` in a `paths` target. Neither bundler finds the file it names, so both go on to the
  next target, or to the package of that name. With `${configDir}` in `baseUrl` too, webpack looks
  for the next target under the replaced `baseUrl`.
- `${configDir}` in `baseUrl`, on Turbopack. Turbopack does not replace it, and goes on to the
  package. Webpack does replace it in a `tsconfig.json`, and finds the file.
- `paths` in a package's config that TypeScript finds and Node does not, on webpack with Next.js 16.3
  or later. Webpack starts them from your project directory, and the plugin started them from the
  package. Three examples: a `next.js` beside `next.json` in a package with no `exports`, a config
  the `exports` give only under `types`, and a config that another one in the package extends by the
  package's own name (`"extends": "cfg/base"` inside `cfg`), in a monorepo that links `cfg` only into
  the app.

In these cases the plugin stopped a correct build:

- a config from a package that is installed twice, when the `exports` of the nearer copy do not offer
  it. Both bundlers go on to the copy further up.
- a config from a package whose `exports` name a script with the JSON config beside it, such as
  `next.js` with `next.json`, on webpack.

The plugin now reads the file each bundler takes. Adding or removing a script beside such a config
also makes webpack drop its saved cache, so a later build does not show the component from before.

A build that passed can now stop, because a `cx()` call the build cannot read, or an import it cannot
resolve, is reported in the files it now reads as well, also in one your bundler leaves out.
