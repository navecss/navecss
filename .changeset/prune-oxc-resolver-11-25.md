---
'@navecss/prune': patch
---

`oxc-resolver`, which finds the file an import names, moves from 11.24.2 to 11.25.0. The new version
applies `customConditions` and `moduleSuffixes` from your `tsconfig.json`, which Next.js does not
read, so the plugin no longer hands it your config. It applies `paths` and `baseUrl` itself, the way
Next.js does.

The plugin now also finds the file Next.js bundles in these cases:

- an alias in a project whose config lists `references`, which Next.js ignores. A referenced config
  in the same directory, such as `tsconfig.node.json`, could stop every alias from resolving.
- a `paths` entry that lists a `.d.ts` file before the source file.
- an alias that begins with a dot, such as `.app/*`.
- a `tsconfig.json` that is a symbolic link, whose `paths` start from the project directory.
- a config that extends a package which names its config in the `tsconfig` field of its
  `package.json`.
