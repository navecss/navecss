---
'@navecss/prune': patch
---

Turbopack and webpack can still take one import to two different files when their config is the same,
because each has its own rule for which of two files comes first. The plugin followed one rule, so a
build could pass without the CSS of the file it bundled. The plugin now reads both files, and keeps
the atoms of both, in these cases:

- an import written without an extension, such as `./card`, with two files that answer it. Turbopack
  takes `.tsx`, `.ts` and `.jsx` before `.js` and `.mjs`, webpack takes `.js` and `.mjs` first.
- two `paths` entries that match one import. For `@ui`, Turbopack takes `"@ui*"` before `"@ui"`,
  webpack the exact entry. For `@/card/idx`, Turbopack takes `"@/*/idx"` before `"@/*"`, webpack the
  one your config lists first.
- a `paths` entry such as `"kit*"` for the import `kit`, where the star stands for nothing. Turbopack
  follows it, webpack takes the package, or a target of the entry that has no star.
- a file and a directory of one name under your `baseUrl`, such as `k.js` and `k/index.js` for the
  import `k`. Turbopack takes the directory, webpack the file.
- an import in a package that `transpilePackages` names. Turbopack applies your `paths` and `baseUrl`
  there. webpack applies no `paths` there, and uses your `baseUrl` only for an import that nothing
  else answers. You can take an atom out of `keep` if you listed it only for this.

It also reads two files it missed or refused on both bundlers:

- a file of your project that `paths` or `baseUrl` gives for a name Node.js also has, such as
  `events`. Next.js sends that file to the browser when a client component imports it, except that
  webpack takes a package of that name in `node_modules` over one that `baseUrl` gives.
- the file that the `exports` of a `package.json` name in a directory under your `baseUrl`. The build
  stopped there on an import it called unresolved.

The stylesheet can hold a few more atoms than before in such a project. A build that passed can now
stop, because a `cx()` call the build cannot read, or an import it cannot resolve, is reported in
either file, also in the one your bundler leaves out. Fix what the report names, or remove the file
that is not used.
