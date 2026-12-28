---
'@navecss/prune': patch
---

`oxc-resolver`, which finds the file an import names, moves from 11.24.2 to 11.25.0. The new version
applies `customConditions` and `moduleSuffixes` from your `tsconfig.json`, which Next.js does not
read, so the plugin no longer hands it your config. It applies `paths` and `baseUrl` itself.

Turbopack and webpack do not read every config the same way. Where a package your config `extends`
gives each of them a different file, the plugin reads both. Elsewhere it follows one of the two: an
alias for an absolute import such as `/lib/card` applies, as it does on Turbopack.

The plugin now also finds the file Next.js bundles, or watches for it, in these cases:

- an alias in a project whose config lists `references`, which Next.js ignores. A referenced config
  in the same directory, such as `tsconfig.node.json`, could stop every alias from resolving.
- a `paths` entry that lists a `.d.ts` file before the source file.
- an alias that begins with a dot, such as `.app/*`.
- a `tsconfig.json` that is a symbolic link, whose `paths` start from the project directory.
- on webpack, a config that extends a package which names its config in the `tsconfig` field of its
  `package.json`.
- a package config that offers a different file under the `import` condition, which neither bundler
  reads.
- `next dev` and the build check now notice a new file at an earlier alias target beside a linked
  config, or under a `baseUrl` written with `${configDir}`.
- a config with a no-break space or other white space that TypeScript accepts and JSON does not,
  which was reported as unreadable.

A `paths` target that ends in a slash, such as `./ui/`, names the directory, as it does in both
bundlers. A config with a block comment that is never closed is now reported as unreadable.
