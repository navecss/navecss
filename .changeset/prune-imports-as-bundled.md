---
'@navecss/prune': patch
---

The plugin now reads the file Next.js bundles in four more cases. Turbopack and webpack agree on each
of them, and the plugin read another file or none, so the stylesheet could miss rules, or a correct
build could stop on an import it called unresolved:

- `typescript.tsconfigPath` in `next.config` is read. The aliases came from `tsconfig.json` whatever
  it was set to.
- an import that names a JavaScript file, such as `./card.js`, reads that file when `card.ts` or
  `card.tsx` is beside it. The TypeScript file is still read too, because
  `experimental.extensionAlias` can have webpack take it.
- an import with no extension takes `card.tsx` before `card.ts`, and any file Next.js looks for
  before a `.mts`, `.cts` or `.cjs` file, which it does not.
- an import that starts with `/`, such as `/ui/card`, starts from the project directory.

An import with a query or a fragment, such as `./card?raw`, is also resolved again once the file it
names is created. The plugin kept the first result, so it did not see the new file until something
else changed.
