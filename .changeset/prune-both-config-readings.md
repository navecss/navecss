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
- an extended config that is a symbolic link. Turbopack starts from the file it links to, webpack
  from the link, for its `paths`, its `baseUrl` and what it extends.
- an `extends` that is a list. Webpack follows it, Turbopack does not.
- `paths` or `baseUrl` set to `null` over an inherited value. Webpack removes the value, Turbopack
  keeps it.
- `extends` in a `jsconfig.json`. Turbopack follows it, webpack does not.
- an import in a dependency that only your `baseUrl` answers. Webpack takes it there, Turbopack does
  not.

A config that only one of the two bundlers can read no longer stops the build of the other.

The stylesheet can hold a few more atoms than before in such a project. A `cx()` call the build
cannot read is reported in either file, also in the one your bundler leaves out.
