---
'@navecss/prune': patch
---

Turbopack and webpack can take one import to two different files, because they read the same
`tsconfig.json` or `jsconfig.json` differently. The plugin followed one of them, so a build on the
other could ship without the CSS of the file it bundled, or stop on an import it had resolved. The
plugin now reads both files, and keeps the atoms of both, in these cases:

- an import such as `button` that is both under your `baseUrl` and in `node_modules`. Turbopack takes
  the file under `baseUrl`, webpack the package.
- a config with its own `paths` that extends one with `paths`. Turbopack adds the two together,
  webpack uses only the first.
- `paths` in one config and `baseUrl` in another. Turbopack starts from the config that sets the
  `paths`, webpack from the `baseUrl`.
- `paths` in an extended config, with no `baseUrl` in any config, on Next.js 16.2.0 to 16.2.11.
  Turbopack starts from the config that sets the `paths`, webpack from your app's directory. From
  16.2.12 on, webpack starts from that config too.
- an extended config that is a symbolic link. Turbopack starts from the file it links to, webpack
  from the link, for its `paths`, its `baseUrl` and what it extends.
- an `extends` that is a list. Webpack follows it, Turbopack does not.
- `paths` or `baseUrl` set to `null` over an inherited value. Turbopack keeps the value. Webpack
  removes the `paths`. It removes the `baseUrl` too on Next.js 16.2, and later versions take the
  directory of your app's `tsconfig.json` instead.
- an import that starts with `/`, such as `/ui/card`, with a `paths` entry that matches it.
  Turbopack follows the entry, webpack takes the file in your project.
- an import in a dependency that only your `baseUrl` answers. Webpack takes it there, Turbopack does
  not.

A config that only one of the two bundlers can read no longer stops the build of the other.

When your app has no `tsconfig.json`, only Turbopack opens the config of a workspace package, or of
a directory of your app. The plugin now reads it as Turbopack does, and:

- a package with no config above it no longer misses the CSS of an import that your `jsconfig.json`
  sends to a file of your app. Turbopack takes that import from `node_modules`.
- a `cx()` call the build cannot read is no longer reported in a file that neither bundler takes.

`next dev` on Turbopack, and the check `next build` makes, also notice a change to a package that an
extended config names when that config is a symbolic link: its link in `node_modules`, and its
`package.json`. Turbopack looks for the package beside the linked file, not beside the link.

When a config extends a package that is installed twice, Turbopack looks for a `main` or an
`index.json` in every `node_modules` up the tree before it takes the `tsconfig.json` of the nearest
one. The plugin took that `tsconfig.json`, and now takes the file Turbopack does.

The plugin also missed a file that both bundlers take. Neither one tries `.cjs`, `.mts` or `.cts`
for an import written without an extension, but the plugin stopped at such a file, and the build
passed without the CSS of the file on the page. It now reads that file as well when it is:

- the next target of a `paths` entry, such as `./lib/kit.js` for `"kit": ["./gen/kit", "./lib/kit"]`
  when the first target is there only as `gen/kit.cjs`.
- a package with the same name as such a file under your `baseUrl`, or at the only target of a
  `paths` entry.
- the `index` file of a directory with such a file beside it, such as `ui/card/index.js` beside
  `ui/card.cjs`.

The `.cjs`, `.mts` or `.cts` file is still read too, because an option such as
`turbopack.resolveExtensions` can have Next.js take it.

The plugin also missed the file that a `paths` target starting with `/` leads to, such as
`"kit": ["/own/kit"]`. Both bundlers read such a target from the directory the other targets start
from, but the plugin looked for it at the top of the disk.

The stylesheet can hold a few more atoms than before in such a project. A build that passed can now
stop, because a `cx()` call the build cannot read, or an import it cannot resolve, is reported in
either file, also in the one your bundler leaves out.

If a name in `cxModules` is both a file under your `baseUrl` and a package, the plugin now reads the
package too, and stops the build if the package's export can give a `cx` it does not follow. On
Turbopack, list your file by its path instead, such as `./src/cx.js`.
