---
'@navecss/prune': patch
---

The plugin now reads the file Next.js bundles in four cases where it read another file or none. With
their default options, Turbopack and webpack agree on each of them. Before, the stylesheet could
miss rules, or a correct build could stop on an import the plugin called unresolved:

- when `next.config` sets `typescript.tsconfigPath`, aliases come from the config it names. They
  came from `tsconfig.json` even then. If you added an alias to `tsconfig.json` because the plugin
  asked for it, add it to the named config too, unless that config extends `tsconfig.json` and sets
  no `paths` of its own. Without it, `next build` can stop on the import, or, when an installed
  package has the same name, the stylesheet can miss rules with nothing said. The line the build
  prints for an import it cannot resolve now points to that config too.
- an import that names a JavaScript file, such as `./card.js`, reads that file when `card.ts` or
  `card.tsx` is beside it. The TypeScript file is still read too, because
  `experimental.extensionAlias` can have webpack take it.
- an import with no extension, such as `./card`, reads `card.tsx` when `card.ts` is beside it, and
  reads a file such as `card.js` when `card.mts` or `card.cts` is beside it. The file it read before
  is still read too, because an option such as `turbopack.resolveExtensions` can have Next.js take
  it.
- a JavaScript or TypeScript import that starts with `/`, such as `/ui/card`, starts from the
  project directory. A path in a stylesheet that starts with `/` is still not followed.

A build that passed can now stop, because a `cx()` call the build cannot read is reported in the
files it now reads as well.

An import with a query or a fragment, such as `./card?raw`, is also resolved again once the file it
names is created. The plugin kept the first result, so it did not see the new file until something
else changed.
