# @navecss/prune

## 0.8.0

### Minor Changes

- cb82f14: `withNave()` takes a new option, `uncheckedLayerOrder`. With `uncheckedLayerOrder: 'error'`, every
  warning of the layer order check stops `next build`, with its fix, where by default the build
  prints it and goes on, so an App Router route the check warns about cannot pass with only a line in
  the build log. `experimental.inlineCss`, under which the check does not run, stops the build too. A
  route handler is not checked and stops nothing. The default, `'warn'`, changes nothing. Under both
  values an inversion stops the build, a route that passes in silence still passes, and the Pages
  Router, CSS that reaches a page after it loads and `next dev` are not checked. Under `'error'`, an
  app whose root `template`, boundary or slot brings a stylesheet stops on every build, and so does
  one with an App Router page when only the Pages Router loads Nave's CSS, until it imports
  `@navecss/core/layers` first in each App Router root layout; the README's "Layer order" says what
  clears each. Any other value is refused when `withNave()` is called. This needs `@navecss/core` at
  the same version: upgrade the two together.

### Patch Changes

- 75b5fa9: The `next build` layer order check now reads the route manifests of a larger App Router app built
  with Turbopack on Next.js 16.5. Before, it could not read them. It warned that it could not read
  each route's manifest, asked for a report with your Next.js version, and checked none of those
  routes, so a build whose layer order was inverted still passed. Now it reads those manifests and
  checks each route as it does on a smaller app.

  Turbopack writes the lists of files a route uses into a shared array. When a list of file names is
  long enough, it writes the list as a call to a small helper function instead of an array, and the
  check took any call in that array as a shape it could not read, even though the stylesheet list it
  needs was another entry of the same array. It now reads only the entry it needs. A manifest whose
  stylesheet list itself is not plain data is still not read, and still gets the same warning.

- 4af7a68: State the module format in the README: ES modules with no CommonJS build, `import` and `require()` on Node 22.18 or later (through a one-line file that loads the ES module), and the TypeScript `moduleResolution` settings that find the types.
- Updated dependencies [22fa715]
- Updated dependencies [cb82f14]
- Updated dependencies [5a9e25a]
  - @navecss/core@0.8.0

## 0.7.0

### Minor Changes

- 02b7aeb: `next build` now fails on an App Router route whose stylesheets register Nave's layers out of
  order, where it passed before. For each App Router route, `withNave()` reads the stylesheets
  Next.js links for it, root layout first, then each nested layout, then the page, and replays the
  layers they register. If one of them registers a layer of Nave's before Nave's layers are
  registered, the build stops and names the route, the stylesheet and the layer. A component whose
  stylesheet declares a layer, imported ahead of Nave's stylesheet in the root layout, does this. To
  fix it, make `@navecss/core/layers`, or an `app.css` that opens with it, the first import of your
  root layout. An inline `<style>` does not fix it: on the App Router, Next.js places its stylesheets
  ahead of it. A `@layer` inside `@media` or `@supports` counts even where its condition is false,
  and the same fix clears that. Next.js lists a route's stylesheets in files it writes for its own
  use, not in a documented API, so the build stops only on a list it read whole; it warns about the
  routes it cannot read whole, in one warning per reason, and a route that uses no Nave CSS passes
  silently when its stylesheets all exist, import nothing from another site and come from its layouts
  or its page. One reason is an `@import` of another site's stylesheet ahead of Nave's layers, which
  Next.js can move above them: load such a stylesheet with a `<link>` in the root layout instead. If
  the build cannot read one of the files in which Next.js lists routes' stylesheets, it checks none
  of the routes in that file, and one warning names each such file. The Pages Router, CSS that
  arrives on client-side navigation or through `next/dynamic`, and `next dev` are not checked, and
  with `experimental.inlineCss` set the check does not run. This needs `@navecss/core` at the same
  version: upgrade the two together.
- 0a5fe04: `withNave()` now checks the build's CSS before it runs the `compiler.runAfterProductionCompile`
  hook your config or another wrapper set, and runs that hook only if the check passes. In 0.6.0 the
  hook ran first, so a hook with an effect outside the build, such as uploading source maps or
  creating a release, did that even on a build the check then stopped.

### Patch Changes

- 9ec184b: A package listed in `keepFor` that takes Nave's `cx` as a namespace through a specifier of its own, `import * as m from '#cx'`, and uses it only as `m.cx(...)`, now builds with `next build`, as a named import used only in calls already did. Before, `next build` failed on it. The namespace still fails the build when it is passed on, when its `cx` member is exported or bound, or when it is called through a computed key. An `export {} from '#cx'`, which forwards no name, now builds too.
- 1399042: `oxc-parser`, which reads the modules your entry files import, moves from 0.157.0 to 0.158.0. The
  new version fixes parser bugs (among them, escaped contextual keywords are now read as names) and
  changes nothing in how the plugin finds `cx()` calls and `nave-*` classes.
- ca93911: A `cx` taken through a `createRequire` imported under another name from `node:module` or `module` (`import { createRequire as load } from 'node:module'`, then `load(import.meta.url)('@navecss/core/cx')`) is now read like one taken through `createRequire` itself. `next build` fails and names the module as one that imports `cx` through a specifier the build does not follow, where before the module passed unread and the classes its calls render had no rule. A `createRequire()` result under a TypeScript assertion (`as`, `satisfies` or `!`), or a require function asserted where it is called (`(r as NodeRequire)('@navecss/core/cx')`), is read the same way. A `createRequire` assigned to another name (`const r = createRequire`) is still not read.
- Updated dependencies [f793d44]
- Updated dependencies [9ec184b]
- Updated dependencies [ca93911]
- Updated dependencies [5c036aa]
- Updated dependencies [19d837d]
- Updated dependencies [57c1610]
- Updated dependencies [1fd80f8]
- Updated dependencies [4e389b2]
  - @navecss/core@0.7.0

## 0.6.0

### Minor Changes

- 2d3ca21: First release. `@navecss/prune` ships only the atoms a Next.js build can read a use for. List
  `@navecss/prune/postcss` in your PostCSS config and wrap your Next.js config in `withNave()`: the
  plugin reads the `cx()` calls in the modules your entry files import, dependencies included, and
  the atom layer keeps the rules for the atoms those calls name, for the atom of each `nave-*` class
  written as text in those modules, and for the atoms in `keep` and `keepFor`. A `cx()` call whose
  atoms the build cannot read fails `next build` with a report that says how to fix it. A `nave-*`
  class the build cannot see, such as one in CMS text or one a package listed in `keepFor` applies at
  run time, has a rule only while its atom ships for another reason: a use the build reads elsewhere,
  `keep`, or a `keepFor` entry. List the atom in `keep` or in a `keepFor` entry if the class must keep
  its rule when other code changes. The package README's "What it cannot see" lists what the build
  does not read. It needs Next.js 16.2.0 or later, on Turbopack or webpack. It is released at the
  same version as `@navecss/core`: upgrade the two together.

  This corrects an earlier `@navecss/core` release note, which said the PostCSS plugin ships every
  atom on Next.js. `@navecss/core/postcss` still ships every atom, on Next.js and webpack alike; on
  Next.js, `@navecss/prune` is how you ship only the atoms the build can read a use for. On Vite you
  do not need it: `navePlugin()` from `@navecss/core/vite` already does this.

### Patch Changes

- Updated dependencies [66ff926]
- Updated dependencies [c1a4dfb]
- Updated dependencies [e1b0dd4]
- Updated dependencies [66ff926]
- Updated dependencies [fad9195]
  - @navecss/core@0.6.0
