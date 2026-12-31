# @navecss/core

## 0.9.0

### Minor Changes

- 1460863: The PostCSS plugin, `@navecss/core/postcss`, now writes Nave's layer order statement into each
  stylesheet that declares one of Nave's layers, just before the first rule that does. Nave's order
  then holds whichever of those stylesheets loads first. Importing `@navecss/core/layers` first was
  not enough in one case: since Next.js 16.3.0, when a page throws or calls `notFound()` on the
  server with no Suspense boundary above it, the browser adds the stylesheets in no fixed order.

  What you may notice:

  - Each such stylesheet grows by about 85 to 105 bytes before compression, so a snapshot of your
    built CSS changes.
  - A layer of your own keeps its place ahead of Nave's or between them in two cases: it is declared
    above the statement, or the statement goes just before a list that names it, such as
    `@layer reset, vendor, atomic;`. If you placed one between Nave's another way, it now comes after
    `overrides`. So does one first named inside a rule such as `@media` that also holds the first
    `@layer` rule for one of Nave's, in a list too: the statement goes before that outer rule, so
    declare your layer above it. One directly inside `components` or `tokens`, such as
    `components.card`, now comes after Nave's own there. The README says how to write the whole order
    yourself.
  - If you use Tailwind CSS 4, list Nave's plugin before Tailwind's, open the stylesheet that imports
    Tailwind with the whole order, and import it first. List Nave's plugin after any other plugin that
    writes `@layer` rules. The README's "Plugin order" shows how.

  There is no option to set. The Vite plugin, the Lightning CSS adapter and `navecss-core expand` do
  not write the statement. The README says which stylesheets are still yours to order, such as one
  brought in with `@import './x.css' layer(overrides)`.

- dc054b0: Nave's spacing, corners, border widths and focus ring now follow the page's root font size. With a 16px root, the browsers' default, and no override of these tokens, nothing changes size.

  - The `gap`, `rounded`, `roundedCard` and `border` atoms, the reset's `hr`, and any CSS of yours that reads these tokens follow through `@navecss/tokens`.
  - The `focusRing` atom's `outline-offset` is `round(down, max(2px, 0.125rem), 1px)` where it was `2px`: 2px at a 16px root, 3px at a 24px root. Its width falls back to the same value when the token is missing.

  With `html { font-size: 62.5% }`, a 16px gap becomes 10px. The `@navecss/tokens` notes for this version have the overrides that restore the old sizes, and say what changes if you override these tokens or read them in JavaScript.

  If you load a token file you built yourself, run `navecss-tokens build` again. Until you do, its gaps stay in pixels while the ring's offset grows, so at a 24px root the ring can reach past a 4px gap.

- 1f4095c: `@nave` now works in a stylesheet that Tailwind CSS 4 compiles, when `@navecss/core/postcss` is
  listed before `@tailwindcss/postcss`. Before, Tailwind removed every `@nave` from such a stylesheet,
  in either order, and nothing said so.

  **A build that passed can now stop.** It stops only where a `@nave` was not being expanded, or in
  the rare case described after this list:

  - Tailwind's plugin is listed first. List Nave's first.
  - A `@nave` in a stylesheet Tailwind compiles has a problem that went unreported, such as a
    misspelled atom name. Fix what the message names.
  - Its rule also holds another PostCSS plugin's at-rule, such as a mixin, or the `@nave` is directly
    inside one. Give the `@nave` a rule of its own.
  - Another PostCSS plugin fills in its atom name, as in `@nave $name`. Write the atom's name itself.

  The rare case is a stylesheet that Tailwind leaves as it is although it holds an at-rule such as
  `@import url(...)` or `@tailwind base`. Nave now expands `@nave` earlier there: before a PostCSS
  plugin listed after Nave's that works on the whole stylesheet at once, such as
  `postcss-conditionals` or `postcss-px-to-viewport`. With the first, a `@nave` directly inside `@if`
  stops the build. With the second, the build passes, but some `px` values in Nave's atoms are now
  converted. To get the old result, list that plugin before Nave's.

  `onUnknown` decides, as for any other problem: `'error'`, the default, stops the build, and `'warn'`
  prints it. With `'warn'` on webpack, delete the `.next` folder after you correct the order.

  One case is still not reported: a `@nave` in a file that Tailwind's stylesheet `@import`s. Import
  that file from your code. The README's new section, "Tailwind CSS 4", has the whole setup. Without
  Tailwind CSS 4 in your PostCSS config, nothing changes.

- 986707a: The optional `postcss` peer is now `^8.4.0`. It was `^8`. If your project has an older PostCSS,
  update `postcss` to 8.4.0 or later.

  - On PostCSS 8.0.x, an unknown atom in `@nave` was dropped from the CSS with no error.
  - PostCSS 8.1 to 8.3 worked with 0.8.0, except on Next.js with Turbopack: there, a warning from the
    plugin stopped `next build` with `node.rangeBy is not a function`. They are no longer accepted,
    because the plugin now calls `rangeBy`, a PostCSS method added in 8.4.0, to find the line and
    column of every problem it reports.

### Patch Changes

- 9e19c26: The README's "Layer order on Next.js" no longer says that its recipe holds wherever Next.js puts a
  stylesheet. It holds on every page whose stylesheets Next.js links. On Next.js 16.5.1, a page that
  throws or calls `notFound()` on the server with no Suspense boundary above it has no such links, and
  there a plain stylesheet that declares a layer needs the order statement itself, which the PostCSS
  plugin now writes for you; a CSS Module can keep the `@import`. The README also says that a file
  above the root layout, such as `app/template` where the root layout is `app/(shop)/layout`, can
  bring a stylesheet ahead of the root layout's first import. No code changed.
- a1d3912: `navecss-core expand` now names the file to link when your CSS imports `@navecss/tokens/no-colors`, the new stylesheet with every Nave token except the colours. The header of `@navecss/core/no-tokens` now shows where that stylesheet goes in the import order, and "Your own colours" in the `@navecss/tokens` README has the whole setup.
- 79588a2: The PostCSS plugin now names the right place for a problem in these cases, where it named a wrong one or failed.

  - On Turbopack, a problem in a file another tool inlined, such as one `postcss-import` reads, is printed with that file's name instead of the entry file's. The entry file keeps the path Turbopack gives it.
  - When an earlier tool's source map lists a problem's source as `null`, the message no longer points at a file named `null`. It names the CSS file as Nave received it, with the line and column there, followed by a line that says the source map names no file for it.
  - When the source map points past the end of its own list of sources, the same is printed. Before, the whole message was replaced by `No element indexed by 1`.
  - Both of those also hold for an order warning and for the error about an `extend` atom registered without declarations.
  - A source the map names but PostCSS cannot turn into a path is named as the map writes it, at its mapped line and column. Before, the whole message was replaced by PostCSS's own error.
  - Under `onUnknown: 'error'`, the report starts at the first problem in the stylesheet and lists the others in stylesheet order. Before, it sorted them by line number, even across files, so an imported file's problem on a low line could come first.
  - The order warnings of one rule follow the stylesheet too.

  A problem in a stylesheet read from one file, with no source map or with one that names every source, prints as before, unless a plugin added, moved or removed a directive.

- 8bf104e: The README's Astro section now names the versions its fixture measures: Astro 7.5.2, with Vite
  8.4.6 underneath, where it named Vite 8.4.4.
- Updated dependencies [d53ebef]
- Updated dependencies [dc054b0]
- Updated dependencies [a1d3912]
- Updated dependencies [4232eff]
  - @navecss/tokens@0.9.0

## 0.8.0

### Minor Changes

- cb82f14: `navePlugin()` takes a new option, `uncheckedLayerOrder`. With `uncheckedLayerOrder: 'error'`,
  `vite build` fails on every HTML page whose layer order it could not check, where by default it
  warns and goes on: a page that loads a stylesheet the build cannot read before Nave's layers are
  registered, a page whose HTML the build cannot read well enough to tell, and a page that registers
  some of Nave's seven layers and not all. Each failure keeps the warning's fix. A client build that
  writes no HTML page fails too under `'error'`, so a framework that writes its own HTML, such as
  Astro, and a library build cannot use it. The default, `'warn'`, changes nothing: under it, as
  under `'error'`, an inversion fails the build and a page that passes in silence still passes, and a
  server build is not checked under either. Any other value is refused when `navePlugin()` is called.
  `withNave()` from `@navecss/prune` takes the same option at the same version: upgrade the two
  together.

### Patch Changes

- 22fa715: Under `onUnknown: 'error'`, the one error that reports every problem in a stylesheet now says where each problem is, not only the first. When the later problems do not all sit where the first one does (in its file, located the same way), every later problem's line names its file (`file:line:column:`), so no line is read against the wrong file. That happens in the Vite plugin and in the PostCSS plugin when an earlier tool's source map puts the problems in more than one file or does not map them all the same way, and in the PostCSS plugin with no source map when the problems were not all read from one file, as when `postcss-import` inlines an imported file. In such a report, a problem whose position is in the CSS as Nave received it is followed by a line that says so and why, as the Vite plugin already does for each warning under `onUnknown: 'warn'`. Under PostCSS with a previous source map, a later problem the map reaches is now printed at its mapped position, as it already was in Vite, instead of the processed one. In the PostCSS plugin, a later problem with no position, as in a rule some plugins add, now prints only `<css input>:` and its text instead of a line and column it does not have. Apart from that, a report whose problems all sit where the first one does prints as before.
- 5a9e25a: `@nave` now knows four more CSS properties, read from mdn-data 2.39.0: `color-interpolation`,
  `text-autospace-size`, `text-decoration-skip-spaces` and `view-transition-group`. A marker on a
  directive that names one of them is no longer reported as "not a CSS property", and `all` counts as
  resetting each of them, as it does every other property it resets. No property was removed or
  changed, and none of Nave's atoms sets one of the four, so no warning about a later declaration
  overriding an atom changes.
- @navecss/tokens@0.8.0

## 0.7.0

### Minor Changes

- 9ec184b: Some Vite builds that passed before this release now fail, when the plugin ships only the atoms it reads a use for (the default, `atomic: 'used'`). Each failure is a take the build cannot read through, so a Nave class named through it could ship with no rule while the build passed: a `createRequire()` of a JavaScript module of a package that uses Nave, a file of your own project included; and, in a package listed in `keepFor`, a `createRequire()` of one of its own JavaScript files whose result it hands on, or a take of `cx` through a specifier of its own that it hands on. The fix is to `import` the specifier instead where the code is yours to change; otherwise set `atomic: 'all'` in `navePlugin()` to ship every atom.

  The Vite plugin now fails the build on a `createRequire()` of a JavaScript module of a package that uses Nave, such as `createRequire(import.meta.url)('@acme/ui/cn.js')`, in any module of the build outside Nave's own packages and outside a package listed in `keepFor`. Vite leaves a module required that way out of the module graph, so the plugin never read it, and a class any `cx()` call in it renders had no rule. The plugin judges the package by its name and its `package.json`, not by what the required module does, so a required module that hands out no `cx` fails the same way.

  A package uses Nave when `keepFor` lists it, when its `package.json` declares `@navecss/core` in `dependencies`, `peerDependencies` or `optionalDependencies`, or when it declares there another package that uses Nave, whether or not it re-exports anything from it. Nave's own `@navecss/` packages do not count (a `createRequire()` of `@navecss/core/cx` itself is judged as a `require()` of it).

  A required file outside `node_modules`, such as one of your own files or a workspace package's, belongs to the nearest `package.json` above it that has a name, or to your project's own (the nearest `package.json` at or above Vite's `root`) if none comes before it. Your project's own package always uses Nave, since its build runs the plugin, and any other is judged by the rule above. A `package.json` with no name on the way up that declares a package in one of those three fields is judged by the same rule, and the take fails when it uses Nave, whatever the file's package is. One with no name that declares none, such as a `{"type": "module"}` in a `dist` folder, is passed over.

  A module of a package listed in `keepFor` that requires a JavaScript file of its own package through `createRequire()` and hands on what it returns (exports it, stores it or passes it on) fails the build too, whatever your code takes from the package. `keepFor` stands in for the package's own calls, those in the files it requires included, but the build does not read the file `createRequire()` reaches, so it cannot tell whether the value handed on is Nave's `cx`; if it is, a call your code makes through it names classes that ship with no rule. No `keepFor` or `cxModules` entry clears it. The file is the package's own when the one Node's `require()` loads from the requiring module lies inside the package's installed directory, links followed, and not inside a `node_modules` folder within it, where a dependency of the package is installed. A take whose result is used only in calls, or one of a `.json` or `.node` file, still builds. A listed package's `createRequire()` of a module of another package is not part of this check.

  Each failure names the module and each specifier it requires that way, and says to `import` the specifier instead, so the build reads what it names; where the requiring module is one you cannot change, such as a dependency's, or the specifier does not load through `import`, it says to ship every atom with `atomic: 'all'`. These lines are part of the same error as the build's other end-of-build problems, after them.

  A required file is JavaScript unless it ends in `.json` or `.node`, as for Node's `require()`. A `createRequire()` of a Node built-in, of a `.json` or `.node` file (such as a `package.json`), or of a package that does not use Nave still builds, even a CommonJS one whose `exports` has only a `require` entry, as does `require.resolve()`. A `createRequire` imported under another name is read the same way.

  A package listed in `keepFor` that takes `cx` through a specifier of its own that resolves to Nave's file, such as a `#cx` subpath import, by a static `import` or `export ... from`, and hands it on (`export { cx as cn } from '#cx'`, `export * from '#cx'`, `export * as n from '#cx'`, or an imported `cx` or namespace stored, exported, bound or passed on), now fails the build whatever your code takes from the package, with the message a `require()` of it gets. Before, it built green with the atoms of your calls through it missing. No `keepFor` or `cxModules` entry clears it; `atomic: 'all'` builds it. Used as calls only, including `m.cx(...)` and `m?.cx(...)` through a namespace import, it is the package's own call, as before. A `createRequire()` take of such a specifier is judged by the file Node's `require()` loads for it, a `require()` take by that file or the one Vite resolves, and an `import` by the one Vite resolves: a `#cx` that `require()` maps to Nave's `cx` is a take of it by `createRequire()` and `require()` whatever it maps for `import`, and one that maps `require` to another file is no take of it by `createRequire()`.

- ca93911: Every JavaScript entry point of `@navecss/core` now also loads through `require()` on Node 22.18 or later. `@navecss/core/cx`, `@navecss/core/atoms`, `@navecss/core/vite`, `@navecss/core/lightningcss`, `@navecss/core/check` and `@navecss/core/collect` each gained a `default` export condition beside `import`, naming the same file. Before, a `require()` of any of them failed with `ERR_PACKAGE_PATH_NOT_EXPORTED`, so a CommonJS file, or a tool that loads its configuration through a CommonJS loader, could not use them. `import` is unchanged, and there is still no CommonJS build: `require()` returns the ES module itself. `@navecss/core/postcss` already loaded through `require()` and is unchanged. The README's requirements now say this, with the TypeScript settings that type-check a `require()` of an entry point.

  The Vite plugin reads the new route too. A module of a package listed in `keepFor` that requires `@navecss/core/cx` and only calls it is the package's own call, as before. One that hands the required `cx` on (re-exports it, as the CommonJS TypeScript writes for `export { cx as cn } from '@navecss/core/cx'` does, stores it or passes it on) now fails the build whatever your code takes from the package, and no `keepFor` entry clears it: the build cannot tell whether a call of yours goes through it. Before this release such a package could not be built at all, because the `require()` did not resolve; `atomic: 'all'` now builds it. The same holds when the package takes `cx` through a specifier of its own that resolves to Nave's file, such as a `#cx` subpath import, by `require()`, `createRequire()` or a dynamic import: used as calls only it is the package's own call, and handed on it fails the build. A dynamic import handed on this way built green with the atom missing before this release too.

  Because `@navecss/core/cx` now loads through `require()`, a module that takes `cx` through Node's `createRequire()` (`createRequire(import.meta.url)('@navecss/core/cx')`) now runs, where before it failed at the require. Vite leaves a module required that way out of the module graph, so the plugin did not see those calls, and the classes they render had no rule: server-rendered markup carried them with nothing in the stylesheet. The plugin now reads such a take from the module that makes it, in the client and in a server build. Outside a package listed in `keepFor` (where the rule above applies), it fails the build with the same message a plain `require()` of `cx` gets: import `cx` from `@navecss/core/cx` where it is called. A `createRequire` imported under another name (`import { createRequire as load } from 'node:module'`) is read the same way. A `createRequire()` result under a TypeScript assertion (`as`, `satisfies` or `!`), or a require function asserted where it is called (`(r as NodeRequire)('@navecss/core/cx')`), is read the same way. Other renamings are still not read, such as one assigned to another name (`const r = createRequire; r(import.meta.url)(...)`).

- 5c036aa: `vite build` now fails on a page whose stylesheets register Nave's layers out of order, where it
  passed before. For each HTML page the build writes, `navePlugin()` from `@navecss/core/vite` reads
  the page's inline styles and stylesheets in the order the page loads them and replays the layers
  they register. If one of them registers a layer of Nave's before Nave's layers are registered,
  which inverts the order your CSS is written against, the build fails and names the page, the
  stylesheet and the layer. To fix it, import `@navecss/core/layers` first in your entry, before
  anything that brings a stylesheet. A layer of your own registered ahead of Nave's is still allowed.
  A `@layer` inside `@media` or `@supports` counts even where its condition is false, so a page that
  registers one there ahead of Nave's fails too; the same fix clears it. Where a page loads a
  stylesheet from another site's URL before Nave's layers are registered, by a `<link>` or by an
  `@import` in its CSS, the plugin cannot read it, so it warns, naming the page and the URL, and the
  build goes on: Nave's order statement in a `<style>` first in the page's `<head>` fixes it. A page
  that registers some of Nave's seven layers and not all gets a warning too, unless it registers
  only the two token layers. A build whose HTML pages Vite
  does not write, such as Astro's, is not checked, and neither is the dev server.

  `@navecss/core/collect` exports `replayLayerOrder()`, the reader this check and `@navecss/prune`'s
  use: it takes a page's stylesheets, in order, and says whether they register Nave's layers in
  order. The subpath is not meant for application code.

- 1fd80f8: `navePlugin()` from `@navecss/core/vite` now sets Vite's `build.cssTarget` to Nave's browser floor,
  Chrome and Edge 125, Firefox 128 and Safari 18, when your config sets neither `build.cssTarget` nor
  `build.target`. Under `css.transformer: 'lightningcss'` it also sets `css.lightningcss.targets` to
  the floor when your config sets none, since `build.cssTarget` alone still rewrites `light-dark()`
  under that transformer. A project that runs the plugin needs neither line in its config, and a line
  already there keeps working.

  Vite's own default targets older browsers, so for a project that set neither key the build now
  writes all of its CSS for the floor, your own included:

  - `light-dark()` is kept, in Nave's colours and in yours. The build used to rewrite every one into
    an emulation that a `color-scheme` set from script, or on part of the page, does not switch.
  - CSS nesting is kept, where the build used to flatten it.
  - `-webkit-backdrop-filter` and `-webkit-mask-image` are no longer added beside `backdrop-filter`
    and `mask-image`, and ones you wrote are removed, since the floor does not need them.
  - Under `'lightningcss'`, Lightning CSS no longer lowers nesting before `@nave` is expanded, so the
    directive behaves as it does under the default transformer. In
    `.a { &:hover { color: red; } display: grid; @nave block; }`, `block` now wins where `grid` did.
    A rule written after a directive, such as `&:focus { outline: none }` after `focusRing`, now gets
    the order warning. And the error for a directive in a group rule nested in a style rule names the
    `& { @nave ...; }` workaround again.

  A `build.cssTarget` or `build.target` you set yourself is used as you wrote it, and so is a
  `css.lightningcss.targets` of your own. Vite uses `build.target` for CSS when `build.cssTarget` is
  unset, so a project that sets only `build.target`, for its JavaScript, keeps the CSS that target
  gives: `'es2020'` still rewrites `light-dark()` and flattens nesting. Set `build.cssTarget` beside
  it, to the floor or above, to keep Nave's colours.

  To keep the CSS your build wrote before, set `build: { target: 'baseline-widely-available' }`, which
  is Vite's own default and changes nothing for your JavaScript. Under `'lightningcss'`, also set
  `css.lightningcss.targets` to the targets Vite used by default:

  ```ts
  // vite.config.ts
  export default defineConfig({
    plugins: [navePlugin()],
    build: { target: 'baseline-widely-available' },
    css: {
      transformer: 'lightningcss',
      lightningcss: {
        targets: {
          chrome: 111 << 16,
          edge: 111 << 16,
          firefox: 114 << 16,
          safari: (16 << 16) | (4 << 8),
          ios_saf: (16 << 16) | (4 << 8),
        },
      },
    },
  })
  ```

  `vite build` now prints a warning when a CSS target is below the floor, these two included. The
  plugin has no option to turn it off, since Nave's colours need the floor whatever the build targets.
  Vite's `logLevel: 'error'` hides it, along with every other warning.

### Patch Changes

- f793d44: The README's Astro section now names the versions its fixture measures: Astro 7.5.2, with Vite
  8.4.4 underneath, where it named Astro 7.4.0 and Vite 8.3.5.

  - In `astro dev`, the first paint holds every atom, with `@nave` already expanded, until the page's
    scripts load; after that the dev server serves what the build would, as far as it has read.

- 19d837d: The `@navecss/core/no-tokens` header now says to set `color-scheme` in a token layer you write
  yourself, to the schemes its values support. That entry imports no token layer, so nothing else
  sets it.
- 57c1610: The PostCSS plugin now reads a declaration's `!important` flag as `true` or `false`. PostCSS
  leaves the flag unset on a declaration without `!important`, and its types say so from 8.5.34.
  Building `@navecss/core` from source against that version failed its typecheck; published versions
  are unaffected, and nothing changes in what the plugin emits.
- 4e389b2: `navePlugin()`'s return assigns to Vite's `Plugin[]` again on Vite 8.4. Vite 8.4 types the
  `sources` of a transform's combined source map as `(string | null)[]`, as the source map format
  allows, and the plugin's own type for that map said `readonly string[]`, so
  `const plugins: Plugin[] = navePlugin()` failed to type-check with TS2322. Passing it straight to
  `defineConfig({ plugins: [navePlugin()] })` type-checked and still does. The plugin's type now
  accepts a `null` source too.

  At run time, when a stylesheet's source map leads a `@nave` problem to a source it lists as
  `null`, the message now names the stylesheet Vite passed, at its position there, with the line
  `(position in <file> as processed; the source map names no file for it)`. Before, it named the file
  `null` (`<sourceRoot>/null` when the map had a `sourceRoot`). A mapping that points past the end of
  the map's `sources` list is now reported the same way; before, it named the file `undefined`
  (`<sourceRoot>/undefined` when the map had a `sourceRoot`).

- @navecss/tokens@0.7.0

## 0.6.0

### Minor Changes

- 66ff926: `@navecss/core/collect` exports `judgeReexports()`. It decides which re-exports of `cx` in a package
  listed in `keepFor` stay errors, because code in your project takes the `cx` the package gives out.
  It reads the module graph of any host through a small interface the caller supplies, and the Vite
  plugin calls the same function. The subpath is not meant for application code.

### Patch Changes

- c1a4dfb: The warnings `@nave` prints no longer include the sentences that said what the result was before 0.5.0. They were there for one release, for projects upgrading from 0.4. Every warning is still reported where it was, the rest of its text is unchanged, and so is the CSS.
- e1b0dd4: The dev server no longer reloads a page whose stylesheet is inline in its HTML on that page's
  first load. The page's response now waits until the modules it loads have been read, as an
  imported stylesheet already does. This needs `server.preTransformRequests`, which is on by
  default: with it set to `false` Vite does not start those modules before the page asks, and the
  page is still reloaded once.
- 66ff926: The Vite plugin now fails the build, instead of building green with an atom's rule missing, in two
  cases where a package listed in `keepFor` re-exports `cx` under another name and your code takes it:

  - A file of yours imports another export from that module and also takes `cx` from it by `require()`
    or `import x = require()`. The build now fails as it does for the same file without that import.
    A `createRequire()` require counts the same way. Vite does not bundle one, though, so it only has
    an effect beside an import that puts the module in the build.
  - You take it through a dependency that forwards it in CommonJS, with `module.exports = require(...)`
    or `exports.cn = require(...).cn`, or with what TypeScript emits when it compiles
    `export { cn } from` or `export * from` to CommonJS (a getter defined on `exports`, or
    `__exportStar`, its own or `tslib`'s). The report now names your file, as it does for an
    `export ... from` forward.

- fad9195: The Vite plugin now fails the build, instead of building green with an atom's rule missing, when a
  package listed in `keepFor` hands Nave's `cx` out without calling it. Before this change each case
  below built green and printed nothing.

  - The package gives `cx` out under another name by assigning it first, with
    `export const cn = cx`, `const cn = cx; export { cn }`, `const cn = cx; export default cn`, or a
    chain of such aliases (also with `as`). A file of yours that takes that export now
    fails like a re-export of `cx` by name does, and the report names the file and the name. A
    dependency that forwards the export through an alias (`const k = cn; export { k }`) is followed
    to the file that takes it. Without a `keepFor` entry the package's line now also tells you to
    import `cx` from `@navecss/core/cx` where your code takes it.
  - The package hands `cx` out where the build cannot follow it to an export: `obj.cn = cx`,
    `memo(cx)`, `{ cn: cx }`, `cx.bind(null)`, an alias that is assigned to afterwards, or a
    dynamic `import()` of `@navecss/core/cx` whose result is not only called. This fails the build
    whatever your code imports from the package, and a `keepFor` entry does not clear it. The report
    names the file and the form, says the fix is the package's, in a release of it or a patched copy:
    export `cx` by name. It points to "Which atoms the build ships". A package that imports `cx`
    dynamically and only calls it stays the package's own call and still builds green.
  - A dependency takes a module that gives `cx` out in a form the build reads neither as calls only
    nor as a forward. This also fails the build whatever your code imports, with the same kind of
    line. Measured forms: `module.exports = Object.assign({}, require('./cn.js'), ...)`, a required
    module that is stored or passed on, a namespace import that is passed on, a call of another
    member of the module (`ns.helper()`, which has the module as `this` and may return it), names
    taken from a dynamic `import()` and exported again, and the
    CommonJS output of `export *` from Babel, from esbuild and from Rollup, and of `export { cn }`
    from esbuild. TypeScript's CommonJS output, and Babel's and Rollup's for `export { cn }`, are
    followed as forwards, and a dependency that only calls what it takes builds green, including
    the code TypeScript writes for `import { cn }` and `import * as ns` that is only called.

  A listed package that did none of this is unchanged. A consumer who lists a package with one of
  these forms and never uses the export now gets the error too; the build cannot tell that consumer
  from one who does.

  For a build tool that writes this report through `@navecss/core/collect`, `buildReport` also takes
  `{ remedies, everyAtom }` as its fourth argument, so the line above can point to the host's own
  documentation on shipping every atom; a function there is still read as `remedies`.

- @navecss/tokens@0.6.0

## 0.5.0

### Minor Changes

- 61aca56: Astro: the Vite plugin now ships only the atoms it reads on Astro, where it shipped every atom
  before, and it checks every stylesheet Astro ships. Add `navePlugin()` under `vite.plugins` in
  `astro.config`; the README's new Astro section has the setup and what is measured (Astro 7.4.0,
  Vite 8.3.5).

  - Astro writes its CSS in its server build, before the browser's build runs. The plugin now
    chooses the atoms there, from everything read so far. An atom named only by code the browser
    runs, such as a `client:only` component or a `<script>` in an `.astro` file, fails the build
    and names the module; list the atom in `keep`. A dependency the server build leaves external is
    named with `resolve.noExternal`, which reaches every environment Astro builds. In
    `output: 'server'` with prerendered pages, the stylesheet the on-demand pages share still ships
    every atom.
  - The end-of-build checks now also read the stylesheets Astro writes into the page instead of as
    files. A `@nave` left in a small `<style>` block used to ship there with the build green.
  - In `astro dev`, the dev server serves the build's atoms once the page's scripts have loaded.
    Until then the first paint holds the stylesheet with every atom and every `@nave` unexpanded.
  - On plain Vite, a builder whose server environment writes assets and builds before the
    browser's now writes that server stylesheet with only the atoms read so far, where it shipped
    every atom, and its two warnings about a dependency the build does not read name
    `resolve.noExternal` instead of `ssr.noExternal`. The browser's stylesheet and its file name are
    unchanged.

- 0be82a0: `@navecss/core/collect`: `buildReport()` takes an optional fourth argument, a function that
  returns the remedy lines only the calling build tool can write. It is given the application's
  problems, and its lines print after the lines for the application's kinds of problem and before
  any package's line. Left out, the report is byte for byte what it was. The subpath is not meant
  for application code.
- 2fc3054: Adds `pruneAtomicLayer()`, `inspectAtomicLayer()`, `unprunedAtoms()` and `withRestorers()` to the `@navecss/core/collect` subpath. A build tool that is not the Vite plugin can now trim the `@layer atomic` block to whole atoms (a set holding `srOnly` also holds `srOnlyFocusable`) the way `navePlugin()` from `@navecss/core/vite` does, without a copy of the trimming code. Like the rest of the subpath it is not meant for application code, and nothing the Vite plugin does changes.
- 2fc3054: The PostCSS plugin takes a new option, `printWarnings` (default `true`): with `printWarnings: false`, each problem under `onUnknown: 'warn'` and each order warning is raised as a PostCSS warning and never printed, even on Turbopack, for a tool that runs the plugin itself and reports its warnings. Such a tool can tell the two apart with `isOrderWarning()`, a new export of `@navecss/core/postcss` that is `true` for an order warning: report those whatever `onUnknown` says and never count one as a problem, since the plugin never fails a build on an order warning.
- 01b7705: `@nave` now expands in the order CSS mixins will apply it: each atom's declarations, then that
  atom's own pseudo-class, `@media` and `@container` blocks, atom by atom, where the directive is
  written, and whatever your rule says after the directive comes after all of it. Until this
  release every atom's blocks were placed at the end of the rule, so they won over anything written
  after the directive. Now the later declaration wins, as it does elsewhere in CSS, and two shapes
  change what a page shows:

  - A responsive atom named before an atom that sets the same property. `@nave hideDesktopUp flex;`
    used to hide the element from 75em up, and now shows it as flex. Name the responsive atom last:
    `@nave flex hideDesktopUp;`.
  - A declaration or nested block of your own, after the directive, that sets a property one of the
    atom's blocks sets. `.panel { @nave hideDesktopUp; display: grid; }` used to hide the panel from
    75em up, and now shows it as a grid. Move the declaration above the directive to keep the old
    result.

  This includes focus styles. After `@nave focusRing;`, a later `&:focus { outline: none }` or
  `&:focus-visible { outline: none }` in the same rule used to leave the ring in place, and now
  removes it, so the element has no focus indicator from `focusRing` under keyboard focus. Move
  the block above the directive to keep the ring. A later `&:focus-visible { outline-color: ... }`
  after `focusRing`, or `&:focus-visible { position: fixed }` after `srOnlyFocusable`, used to be
  ignored and now applies.

  With Vite's `css.transformer: 'lightningcss'` at targets below the browser floor, Lightning CSS
  moves what a rule says after a directive into a rule of its own before Nave sees it, so that
  content already resolved this way there, focus styles included, and the build cannot report it.

  The build reports each such place as a warning naming the atom, the condition, the property with
  both values, and, where a move lets the atom win without a new warning, that move. Where the later
  content is not itself an atom's block, the warning also
  says what the result was before: `Before @navecss/core 0.5.0 "hideDesktopUp" won, because an atom's
blocks were placed last in the rule.` It never fails the build, `onUnknown` does not change it, and
  no option turns it off. Where the later declaration is meant to win, mark the directive:
  `@nave /* nave-allow-override: display */ hideDesktopUp;`. The marker covers the properties it
  names on that directive only, and is reported once nothing overrides them. A directive written
  inside a nested rule is checked against what follows it in that rule and also against what each
  enclosing rule holds after it, as in `.card { & { @nave hideDesktopUp } display: flex; }`. A
  warning of that second kind does not say what the result was before, because the later content
  won before this release as well. See "Order inside a rule" in the package README.

  Declarations that now follow a nested block are written inside `& { }`, the wrapper Nave already
  used for a directive written after a nested rule. Under a selector list, `&` matches with the
  specificity of the list's most specific selector, so such a declaration can now win over a rule
  elsewhere that it used to lose to; write it above the directive to keep the old result.
  `dist/atomic.css` and `cx()` are unchanged.

  `LICENSE` now also credits mdn-data and the CSS specifications that the property table behind the warning is derived from.

### Patch Changes

- 2fc3054: `navecss-core expand --watch` now rewrites `--out` for an edit the operating system never reports, such as one saved in the moment after the watch starts on macOS, by also checking the watched files every second.

  An edit a file event reports now runs even when the file's modification time and size have not moved, on a filesystem that keeps whole-second or two-second times, as long as that filesystem's clock is within a second of this machine's.

- fc27dde: The README now explains why `@nave` copies an atom's declarations into every rule that uses it, what that costs after compression, what reduces it (brotli at level 11, CSS split by route), and why Nave does not merge the copies or turn `@nave` atoms into shared classes. Only the README changes; no code or behaviour does.
- 2a9930d: A Nave class a CSS Module composes from global now ships its atom. With `composes: nave-flex from global` in a `.module.css` file (or a `.module.scss`, or a Vue `<style module>` block), the Vite plugin's collection reads the class lists the module exports and ships the rule for each Nave class in them, in a build and in the dev server, where before the element was rendered with the class and no rule. Only those exported class lists are read, so a Nave class that the module's stylesheet names only in a selector (`:global(.nave-grid)`) is not a use. The exception is `css.modules.exportGlobals: true`, which writes that class into the class map, where it is read and its rule ships. A `?inline` import of the module brings in its CSS, not its class map, so the collection reads no use from it; the plugin still processes that CSS as it does any stylesheet imported with `?inline`.
- 2fc3054: The atom reader behind the Vite plugin and `@navecss/core/collect` now reads a class written with a numeric character reference in a JSX attribute, such as `className="nave&#45;flex"`, as the `nave-flex` it is when the page runs, where it used to miss the atom.

  On Vite, a module whose only mention of an atom is such a reference is now read as well, where the plugin used to skip it unread.

- 9e4f9bc: The agent guide's token list (`SKILL.md`) gains `--nave-color-action-secondary-hover` and
  `--nave-color-action-secondary-active`, the two colours `@navecss/tokens` adds in this release.
  `@navecss/core` versions together with `@navecss/tokens`, so it moves with that release too.
- f32850c: A side-effect import of a CSS entry point, such as `import '@navecss/tokens/css'` or `import '@navecss/core'`, now type-checks under TypeScript's default side-effect import check. TypeScript 6 refused it with error 2882 because the entry point named a stylesheet and no declaration file. Each CSS-only export now names a declaration file that exports nothing, next to the stylesheet it opens.
- a9640e9: `@nave` now knows six more CSS properties, read from mdn-data 2.37.2: `flex-line-count`,
  `link-parameters`, `path-length`, `scroll-axis-lock`, `text-fit` and `window-drag`. A marker on a
  directive that names one of them is no longer reported as "not a CSS property", and `all` counts as
  resetting each of them, as it does every other property it resets. No property was removed or
  changed, and none of Nave's atoms sets one of the six, so no warning about a later declaration
  overriding an atom changes.
- 556ba65: Fix `onUnknown: 'warn'` printing nothing on Next.js's default bundler, Turbopack. Turbopack shows
  no warning a PostCSS plugin raises, so an unknown atom was dropped from the page with no message,
  where the README says each problem is logged. The PostCSS plugin now prints each problem to the
  terminal as `file:line:column:` and the message, and raises no PostCSS warning, whenever the
  `TURBOPACK` environment variable is set and not empty, which Next.js does for Turbopack;
  elsewhere it still raises the PostCSS warning. The README's Next.js section now says where the
  warning shows.
- cf8c854: Fix `@nave` in the Vite plugin, the Lightning CSS adapter and `navecss-core expand` when the
  input ends before a rule closes and its last token is a comment or a backslash. The expander now
  closes what the input left open (a nested rule, a function, the last declaration) ahead of the
  comment, and keeps a trailing backslash from escaping what it writes after it, so the blocks the
  atoms add are no longer swallowed by what the input left open.
- cf8c854: Fix `@nave` in the Vite plugin, the Lightning CSS adapter and `navecss-core expand` when the
  last declaration in a rule has no semicolon. The first pseudo-class, `@media` or `@container`
  block the atoms add at the end of the rule was written into that declaration's value, so the
  declaration and the block were both invalid and dropped: in `.button { @nave focusRing; color: red }`,
  `color` was lost and the button had no outline under keyboard focus. The PostCSS plugin, and Vite
  with `css.transformer: 'lightningcss'`, were not affected.
- Updated dependencies [f32850c]
- Updated dependencies [9e4f9bc]
  - @navecss/tokens@0.5.0

## 0.4.0

### Minor Changes

- 9ec0b86: New subpath `@navecss/core/collect`: the code the Vite plugin uses to read which atoms a module
  uses (`readModule`), to print the report of the calls it cannot read (`buildReport`, with its
  `REPORT_CAUSE` sentence) and to check the plugin's options (`assertOptions`). It contains no
  parser: the caller hands it a syntax tree it parsed itself, so a build tool other than Vite can
  read modules the same way. It is public so that a package outside core can import it, and it is not
  meant for application code: an application reaches the same behaviour through `navePlugin()` from
  `@navecss/core/vite`, which behaves as before.
- 29e563f: In a build, the Vite plugin turns each `cx()` call it read into the class string the call returns,
  so the map from atom names to classes is not in your bundle. `cx('flex', 'grid')` becomes
  `"nave-flex nave-grid"`, and a call with a condition keeps its arguments where they are, with each
  atom name replaced by its class and the result joined as `cx.raw()` joins, so every argument is
  evaluated once, in the order you wrote it. A direct `cx.raw()` call becomes the same join, and a
  direct `cx.dynamic()` call a lookup in a map of the atoms in `keep` and `keepFor`. The dev server
  keeps the run-time functions, which return the same strings, and `atomic: 'all'` rewrites nothing.

  A bundle in which every use of `cx` is one of those direct calls, and no module that imports `cx`
  calls `eval` directly, holds neither the name map nor the atoms' declarations. Two forms keep the
  map, because the build cannot follow the alias: `const r = cx.raw` and `const { raw } = cx`. So
  does a package listed in `keepFor` whose calls the build cannot read, because those calls stay
  calls to the run-time `cx()`. A module that calls `eval` directly keeps its import of `cx`, and
  with it the map, whatever text it runs (`eval('1')` too), because that text can read the module's
  names and the build cannot read the text. An indirect call, `(0, eval)(text)` or
  `globalThis.eval(text)`, runs its text in the global scope, where `cx` is not visible, and does
  not keep the import. Each rewritten module returns a source map.

### Patch Changes

- 9413d53: `readModule` from `@navecss/core/collect` now reads a closed list of TypeScript forms as an author
  writes them, so a host that parses source files without stripping their types gets, for those
  forms, the verdict the stripped file gets. A type assertion around an argument or an initialiser
  (`as`, `satisfies`, the non-null `!` and the angle-bracket `<T>x`) is read as the value it wraps, a
  name written in a type position is no reference, and an `import type` binds nothing. A value under
  an assertion is still judged like any other argument, and a report line quotes the call without its
  assertions. Outside the list the reader is not promised to agree with the stripped file: an
  assertion around `cx` itself (`(cx as typeof cx)('flex')`) is refused, and a string-literal type
  such as `'nave-grid' | 'nave-block'` still collects `grid` and `block`. `readModule` takes the tree
  with no node for a pair of parentheses, as Vite's parser returns it, and throws a `TypeError` on one
  that keeps them. None of this changes what the Vite plugin reads: it reads the code after its types are gone.
- 9413d53: The Vite plugin now reads a `cx()` call in a decorator's arguments, on a class, a class member or a
  parameter (`@tracked(cx('flex'))`), so its atoms are kept instead of trimmed with no report, and a
  use of `cx` there that is not a call is reported like anywhere else. A module holding a very long
  array or argument list, hundreds of thousands of elements, is read like any other module; it was
  refused with a report saying it was nested too deeply. Only nesting deeper than the reader's stack
  is still reported that way. `readModule` from `@navecss/core/collect` reads both the same way.
- fdd79bb: The Vite dev server no longer serves the first stylesheet response with an empty set of atoms when the stylesheet is transformed before the script that imports it has finished its own transform (Vite's warm-up does this under load). A stylesheet a script imports now waits for the graph whether or not that import is registered yet; a stylesheet a page links is still answered at once. A first paint that came without its rules is fixed; builds were never affected.
- e9172bb: `cx.dynamic()` also reads its map of kept atoms when a bundler inlines it as a JSON string, as
  Next.js's `compiler.define` does. A Vite build with `navePlugin()`'s default is unchanged: the
  bundler drops the new branch. A bundle with no map (no plugin, or `atomic: 'all'`) gains the few
  bytes that read the string.
- 3187930: Importing only `cx` no longer pulls every atom's CSS declarations into your bundle. `cx()` needs a name-to-class map and nothing else, but that map was built from the declarations object, so a bundler could not drop it: a bundle that imports `cx` alone was 4.4 KB minified and is now 1.2 KB. `atomClassMap`, `toClassName` and `AtomName` are unchanged and still exported from `@navecss/core/atoms`.
- e9172bb: In the dev server, a stylesheet that the atoms in use outgrew before the page was listening for
  updates is now reloaded when the page connects, so its classes get their rules without a manual
  reload. Vite drops a stylesheet update sent while no page is connected, and a `<link>` stylesheet
  answered before the page's script was read could be left without the rules for that script's
  classes. A connection resends only a reload that no page heard.

  A stylesheet inlined in an HTML page now reloads the pages open on the dev server when the atoms in
  use outgrow it, and one inlined in a page no longer open, or served for another route, still costs
  them one reload each time the set grows. Its text is part of the HTML a page was given, so the page
  has to be reloaded to get the new rules; the reload Vite sent for it named the HTML file by its
  file-system path, which Vite's client ignores, so a class a module added later had no rule for the
  rest of the session.

- Updated dependencies [2b2399c]
  - @navecss/tokens@0.4.0

## 0.3.0

### Minor Changes

- ea55128: The `@nave` directive's resolution and placement logic now lives in a host-free core, with the
  PostCSS plugin as one adapter over it. This lays the ground for other build tools to support
  `@nave` the same way. It also changes what the PostCSS plugin accepts and what it prints, so a
  stylesheet that built before can now fail, and an error message you match on can read
  differently:

  - The directive name now matches case-insensitively on its unescaped value (`@NAVE`, `@n\61ve`
    are directives, and now expand where they used to reach your CSS unchanged; a spelling like
    `@navex` or `@nave-flex` still passes through unchanged).
  - The directive's argument list is now read as CSS component values instead of split on
    whitespace. A name glued to punctuation used to be reported as one unknown atom (`flex, block`
    as `unknown atom "flex,"`), and under `onUnknown: 'warn'` or `'ignore'` only `block` expanded.
    Now the comma itself is reported (`separate atom names with spaces`), and under those two
    modes both names expand. A comment between two names now separates them (`flex/**/block`
    expands both), where it used to make one unknown name.
  - The directive name now ends where CSS tokenization ends it, so `@nave` followed directly by
    `,`, `.` or `:` (`@nave,flex;`, `@nave.flex;`, `@nave:flex;`) is now a directive, where it used
    to reach your CSS unchanged. That character is reported (for the first, `unexpected ","`), so
    under the default `'error'` a stylesheet holding one now fails the build; under `'warn'` or
    `'ignore'` the names after it expand. Put a space after `@nave`.
  - A directive with a `{}` block (`@nave flex { color: red }`) is now reported through
    `onUnknown` instead of its block being dropped with no message, so under the default
    `'error'` a stylesheet holding one now fails the build. Write the block's declarations in the
    rule itself.
  - Under the default `'error'`, every problem in one stylesheet is now reported in one error
    instead of only the first one found: the first problem's message, then
    `N more in this stylesheet:` and one `line:column:` line for each of the others. The report
    covers one stylesheet, so a bundler that stops at the first failing file reports one file per
    build.
  - An unknown atom is now reported at the column of its name instead of the column of the `@`:
    for `@nave nope;` indented by two spaces, column 9, where it used to be column 3.
  - The unknown-atom message now suggests the nearest atom name when one is close
    (`unknown atom "flx". Did you mean "flex"?`). Only when none is close does it list the
    available atoms, on a line of their own after
    `If it is an atom of your own, pass it in the extend option.`; it used to append
    `Available: ...` to the same line every time.
  - A directive placed directly inside a group rule nested in a style rule
    (`.card { @media (...) { @nave flex; } }`) keeps its message, which now adds a sentence naming
    the `& { @nave ...; }` workaround.
  - `extend` can now be a path to a module instead of only an inline object. The plugin declares
    that file to PostCSS as a dependency of every stylesheet, so a host with a persistent build
    cache can see it and invalidate when the file changes; an object has no such visibility. The
    path is resolved from the directory the build runs in, the module's default export is the
    atoms object, and with a path the plugin is async: call `process(css).then(cb)`, not the sync
    `.css` getter. The file's atoms are validated the same way as an inline object's, but when a
    stylesheet is processed rather than when the plugin is created. See CONSUMER-ATOMS.md.
  - `@navecss/core/postcss` now also has a default export, for tools that load it that way.
  - New: `navecss-core check` (also `@navecss/core/check`), a command that scans built CSS for a
    `@nave` directive that never got resolved (for example because a build tool's PostCSS step
    was bypassed) and fails instead of shipping a page missing the declarations it needed. See
    the package README.

- fef6ecf: `@nave` now has two more routes, for hosts that run Lightning CSS directly and for projects with no
  bundler, and Nave ships its whole stylesheet as one file. Nothing that built before changes: the
  export map only grows, and `@navecss/core` gains no dependency and no new peer.

  - New `@navecss/core/lightningcss`: `navePlugin()` returns `{ expand, resolver }`. `expand(code,
filename)` expands the directives in a stylesheet's text and returns `{ code, map }` to pass to
    Lightning CSS's `transform()` as `code` and `inputSourceMap`; `resolver.read` does the same for
    each file `bundleAsync()` asks for, so a file reached through `@import` is covered. Lightning CSS
    never sees a directive, so it prints no `Unknown at rule` warning and cannot fail on a malformed
    one; Nave's own messages name the real file, line and column. The adapter imports nothing from
    `lightningcss` and declares no peer: bring your own copy, version 1.24.1 or later. Earlier
    releases can drop the message of an error a resolver throws during `bundleAsync()`, so a malformed
    directive could fail a build with an empty error, and 1.20 and 1.21 cannot parse the nested rules
    the adapter writes. It takes `extend` (an object) and `onUnknown`, as the other plugins do. It is
    for a host that runs Lightning CSS itself, not for Vite: on Vite, keep using the Vite plugin.
  - New `navecss-core expand --source=<file> --out=<file>`, with `--extend=<module>` and `--watch`:
    expands every `@nave` in each source and writes it, reporting every problem across every file in
    one run. `--source` and `--out` repeat as pairs, matched by order. Exit `0` when every file was
    written; `1` when a stylesheet had a problem, and then nothing is written; `2` when the run could
    not be done as asked: a usage error, an `--extend` module that could not be used, a source that
    could not be read, or an output that could not be written (files written before it stay
    written). It does not resolve or inline `@import`; an import of a package
    (`@import url('@navecss/core')`) is reported as an error, because a browser cannot load it.
  - New `@navecss/core/standalone`, the file `dist/standalone.css`: the layer order statement, then
    the token layer, the reset and the atoms, each in its own layer as before, with no `@import` in
    it. A page with no bundler links it instead of importing Nave from its CSS, by path or from a CDN,
    before the stylesheet `navecss-core expand` wrote. Both names are fixed from this release: a
    `link` element pointing into `node_modules` bypasses `exports`, so the file path is as much part of
    the public surface as the subpath.
  - `@navecss/core/lightningcss` also has a default export, as the PostCSS and Vite plugins do. The named
    `navePlugin` is the documented form.

  See "Without a bundler" in the repository README and the Lightning CSS adapter and `navecss-core
expand` sections of the package README.

- 304eee4: New: `@navecss/core/vite`, a Vite plugin for the `@nave` directive. Add `navePlugin()` from it to
  `plugins`, with the same `extend` and `onUnknown` options as the PostCSS plugin. It returns two Vite plugins in
  an array, which `plugins` takes as one entry. It has no dependency and no peer, it needs no PostCSS,
  and it adds no code to the browser bundle. It expands `@nave` after Vite's own CSS step has run, so a stylesheet reached only through
  `@import`, a Sass file (a `@mixin` that holds a directive included), a CSS Module, an `?inline` or
  `?url` import, and a Vue or Svelte style block are all covered, in `vite build` and in the dev
  server, under either `css.transformer`. Under `css.transformer: 'lightningcss'` it also drops
  Lightning CSS's `Unknown at rule: @nave` warning, and only that warning, by wrapping the logger
  Vite resolved.

  The build is checked at its end. The plugin reads the CSS files the build wrote and fails the build
  if a `@nave` directive is left in one, printing the lines `navecss-core check` prints for the same
  content. There is no option to turn that off. The dev server serves no bundle, so dev has no scan;
  CSS that ends inside a JavaScript string (`?inline`), files copied from `public/`, and a CSS file
  another plugin adds after the scan (from a post-ordered `generateBundle` in a plugin listed after
  `navePlugin()`, or from `writeBundle`) are not scanned.

  Passing `extend` as a path to a module now works with Vite's own watching: edit the module and the
  dev server serves the new value with no restart, and `vite build --watch` rebuilds.

  To migrate a project that already runs the PostCSS plugin on Vite: move `navePlugin()` from
  `css.postcss` or `postcss.config.js` to `plugins`, importing it from `@navecss/core/vite`. Leaving
  both is harmless, because whichever pass runs second finds no directive left. Moving also changes
  which atoms ship, as another entry in this release describes. Webpack and any other pipeline that
  runs PostCSS plugins keep using `@navecss/core/postcss`, and so can Next.js. The plugin sets no browser
  floor of its own: `build.cssTarget` (and, under Lightning CSS, `css.lightningcss.targets`) stay
  yours, and the package README shows both at the floor.

  `@navecss/core/vite` also has a default export, for tools that load it that way.

- 1e83194: The Vite plugin ships only the atoms its build can read a use for, in the CSS files of a client
  build. `navePlugin()` from `@navecss/core/vite` reads the `cx()` calls in the code the build
  compiles, dependencies included, and in those files the atom layer keeps the rules for the atoms the
  calls name, for the atom of each Nave class written as text (in a module or in `index.html`) and for
  the atoms in `keep` and `keepFor`. It keeps no others, with two exceptions: `srOnlyFocusable` is
  kept whenever `srOnly` is, and the client build also keeps the atoms that a separate server build
  (`vite build --ssr`) recorded in the cache directory. A stylesheet imported with `?inline` or `?raw`
  becomes text in the JavaScript, which the plugin does not filter: if it holds the atom layer, every
  atom in it ships and the client build warns, naming the file. A `cx()` call whose atoms the build
  cannot read fails the build: `vite build` lists every such use once, at the end, naming the file
  each one is in, then says how to fix them. A Nave class built from pieces (`'nave-' + tone`) fails
  the build the same way. The PostCSS plugin ships every atom, on Next.js and webpack alike.

  The dev server serves the same set as far as it has read: it filters the atom layer of each
  stylesheet as the build does, from the code and the pages it has read so far, so a class the build
  cannot see has no rule in dev either. The first stylesheet response waits until every module
  reachable from the page's entries has been read, and the stylesheet reloads when an edit adds an
  atom. A build or dev server that read no use and no markup (a backend rendering its own templates)
  warns once.

  New: `cx.dynamic(name)` on `@navecss/core/cx`, for a name known only at run time. In the dev server
  and in code that `vite build` bundles under the Vite plugin, it returns a class only for an atom
  listed in `keep` or in a `keepFor` list, unless `atomic` is `'all'`; in dev a name outside the list
  also prints a line to the console. Under `atomic: 'all'`, and without the plugin, it
  maps like `cx()`, except that a name that is no atom returns `''` where `cx()` returns it
  unchanged.

  New Vite plugin options: `keep`, the atoms always shipped; `keepFor`, by package name, the atoms a
  dependency's own calls can produce, for a package whose calls the build cannot read; `cxModules`,
  the modules that re-export `cx` from `@navecss/core/cx`, in your code or in a dependency, so a file
  that imports `cx` from one is read as if it imported it from `@navecss/core/cx` (the same setting
  as `@navecss/eslint-plugin`'s); and `atomic: 'all'`, which reads no `cx()` call and ships every
  atom.

  Unless `atomic` is `'all'`, the plugin also sets two Vite options for `@navecss/core` itself: it
  adds it to `optimizeDeps.exclude`, so the dev server can read your dependencies' `cx()` calls, and
  to every server environment's `resolve.noExternal`, so `cx.dynamic()` resolves through `keep` and
  `keepFor` in a server build too.

  A file of yours that imports a module listed in `cxModules` through a specifier the build does not
  recognise fails `vite build`, which names the file and says how to fix it.

### Patch Changes

- 2cfc317: The `LICENSE` shipped in the `@navecss/core` package now credits the material its directive tokenizer takes from CSS Syntax Level 3 and the material its source-map encoder takes from ECMA-426 (the source map format specification) and RFC 4648 (the base64 alphabet). Only the licence text changes; no code or behaviour does.
- 304eee4: The PostCSS plugin (`@navecss/core/postcss`) now refuses three kinds of `extend` value it did not
  check in 0.2.0, so an `extend` map that built on 0.2.0 can now fail the build, with an error naming
  the atom. `extend` is trusted, consumer-authored config, not sanitised input: these are correctness
  fixes, closing three ways a value reached the CSS without being checked. If your build now fails
  here, write the value the error names as a plain object (`{ ... }`).

  - A `pseudos`, `media` or `container` value that is a function, an array, a non-empty string, a
    non-zero number, `true` or a boxed primitive such as `new String('x')`, or a declarations map
    inside one that is any of these, is now refused; a falsy one is skipped and emits nothing. 0.2.0
    did not check them: `pseudos: { ':hover': ['a; } body { display: none'] }` emitted
    `body { display: none }` outside the rule, a string or a `String` object where a declarations
    map belongs emitted one numbered declaration per character (`0: a; 1: b`), and a `media` or
    `container` value that was itself a string or an array was dropped with no message. It skipped
    most falsy values too, but `false`, `0` or `''` as a pseudo's declarations emitted an empty rule
    (`&:hover {}`), and `null` or `undefined` there, or as a `media` or `container` block, failed
    the build with a `TypeError` naming neither Nave nor the atom.
  - An atom that is a function, an array, a non-empty string, a non-zero number, `true` or a boxed
    primitive such as `new String('x')` is now refused, even if no `@nave` directive uses it. 0.2.0
    built with such an atom as long as no directive used it. A directive that used an array, a
    non-empty string, a non-zero number, `true` or a boxed primitive failed the build, whatever
    `onUnknown` said, and a function with a `declarations` property was accepted: its
    `declarations` were read once to check them and again to write them, so a value that changed
    between the two reads reached the CSS unchecked. A falsy atom (`false`, `0`, `''`, `null`,
    `undefined`) is unchanged: it is skipped, and a directive that uses it reports an unknown atom
    through `onUnknown`, so `brandBox: isBrand && { declarations: { ... } }` keeps working.
  - An atom's own `declarations` that is a function, an array, a non-empty string, a non-zero
    number, `true` or a boxed primitive is now refused too, even if no `@nave` directive uses the
    atom. 0.2.0 built with it as long as no directive used the atom, and a directive that used it
    failed the build, except that a `String` object emitted one numbered declaration per character
    (`0: a; 1: b`) and any other boxed primitive added nothing. A missing or falsy `declarations` is
    unchanged: it fails the build only at a directive that uses the atom.

- 1d89ba5: The `focusRing` atom now draws a ring on keyboard focus even when its focus tokens are missing. It used to restore its outline with a single `outline` shorthand that read `--nave-border-width-focus` and `--nave-color-border-focus` without fallbacks, so when the token stylesheet did not load, or when your own token layer (`@navecss/core/no-tokens`) left those properties out, the shorthand was invalid as a whole and computed to `none`: the default outline was removed and nothing replaced it. A value of the wrong type in one of them could do the same. The ring is now `outline-style: solid` with separate `outline-width` and `outline-color` declarations, which fall back to `2px` and the element's own text colour (`currentColor`) when the properties are not defined. A value of the wrong type now affects only the declaration that reads it, so the ring still draws. With valid tokens, the ring is the same as before. The `@navecss/core/no-tokens` header comment no longer cites the focus outline as its example of a lost property.
- 526c829: `@navecss/core/postcss` now loads through `require()` as well as `import`, so a CommonJS `postcss.config.js` can use the plugin. It also loads when a host reads the plugin by its package name, which is the form Next.js's webpack pipeline accepts: `plugins: { '@navecss/core/postcss': {} }`. Before, both failed (`ERR_PACKAGE_PATH_NOT_EXPORTED`, or `An unknown PostCSS plugin was provided`), so the README's PostCSS setup did not work for Next.js on webpack. `require('@navecss/core/postcss')` returns the plugin function itself and is the same function `import` gives you, with its own CommonJS type declarations. `@navecss/core/cx` and `@navecss/core/atoms` still load through `import` only. The README now has the Next.js setup and its browser floor.
- Updated dependencies [7eb53f5]
- Updated dependencies [5f01e71]
- Updated dependencies [fef6ecf]
  - @navecss/tokens@0.3.0

## 0.2.0

### Minor Changes

- d88fc5c: This release refuses some input that 0.1.1 accepted, so an `extend` map or a DTCG source that built on 0.1.1 can now fail the build. Before upgrading, check yours for the shapes listed below.

  `@navecss/core`: `navePlugin({ extend })` now validates your atoms when the plugin is created; 0.1.1 did not check their CSS strings at all and emitted them as written. Every declaration, pseudo selector key and `media`/`container` condition in an `extend` atom must parse as exactly that one CSS construct, or the build fails with an error naming the atom, even if no `@nave` directive uses it. Newly refused: a value that ends its declaration or rule and starts another (`red; background: blue`), a value ending in `;`, and a value carrying a CSS comment, even a closed one (`red /* note */`). Still accepted: a `;`, `{` or `/*` inside a string or a `url()`, leading or trailing whitespace, and `!important`. A comment in a pseudo selector key is accepted and now read as a comment: 0.1.1 took an `&` inside one (`/* note & */:hover`) as the key's anchor, so it matched a descendant instead of the same element, and split the key at a comma inside a comment.

  `@navecss/tokens`: the DTCG reader (`navecss-tokens build`, and `build()` from `@navecss/tokens/build`) now refuses these source shapes, all accepted by 0.1.1, with an error naming the token:

  - A key starting with `$` other than the metadata keys (`$value`, `$type`, `$description`, `$extensions`, `$deprecated`, `$ref`). 0.1.1 skipped it along with everything under it. `$root` and `$extends` (DTCG 2025.10 §6.2, §6.4) are named as not supported yet, with how to convert them.
  - A key containing a `.`, which a DTCG 2025.10 name may not contain (§5.1.1). A lone one used to build; one that coincides with a nested path (`"b.c"` in `a`, and `c` in `a.b`) could not be told apart from it.
  - A token that also has child tokens. 0.1.1 dropped the children.
  - A raw string value containing `;` or `/*`. 0.1.1 wrote it into the generated CSS as is.
  - An alias chain longer than 1000 links. 0.1.1 overflowed the call stack.

  Also in `@navecss/tokens`:

  - `build --out` pointing at an existing file (or a similar path conflict), and a broken install (the package's own built manifest missing), now exit 2 with a message naming the problem instead of 1 with a raw filesystem error; `build()` and `validate()` reject with the exported `UsageError`. Other write failures still surface as themselves.
  - A CLI flag given twice is now refused instead of silently using the last value.
  - In the generated CSS, the `layer` (stacking-order) tokens register as `<integer>` instead of `<number>`, so a fractional override can no longer produce an invalid `z-index`, and the neutral ramp pins its alpha to `1`, so a semi-transparent `--nave-color-tint` no longer makes every neutral surface semi-transparent.

- f616c71: Ships `skills/navecss/SKILL.md`, an Agent Skills guide generated from the atom source and the resolved token/palette data: every built-in atom with its declarations and variants, every `--nave-*` custom property with its description where one exists, the `@layer` order, and the `@nave`/`cx()`/`cx.raw()` idiom. No coding agent discovers a file under `node_modules` on its own, so reach it through a pointer block in your project's `AGENTS.md` (documented in a later change) rather than expecting it to load automatically.
- 7c49380: Ships `nave.css-data.json`, a CSS custom-data file generated from the atom source that declares the `@nave` at-rule to VS Code's CSS language service. Point `css.customData` at it and the editor stops reporting `@nave` as an unknown at-rule, still catches a misspelt one, and on hover describes `@nave` and lists the built-in atom names by section. The file adds no atom-name suggestions as you type. `ATOMS.md`'s Variants column now also renders each pseudo-class, `@media` and `@container` variant's own declarations beside its selector, rather than the selector alone.

### Patch Changes

- f616c71: `ATOMS.md` now shows `disabledState`'s aria-disabled note in the atom's own row, beside the declarations it applies to.
- cc4c78b: Updates the `cx()` documentation (the README's "Escape hatch" section and `cx.ts`'s own docblock) to name `@navecss/eslint-plugin`, which now checks the rest of the `className` attribute — a bare string sitting beside `cx()`/`cx.raw()` is no longer unchecked once that plugin is installed. No runtime behaviour changes.
- f616c71: The README's layer-order paragraph now says that `!important` reverses the order, so an `!important` in `overrides` does not beat Nave's own layers.
- Updated dependencies [314680e]
- Updated dependencies [d88fc5c]
- Updated dependencies [9695371]
  - @navecss/tokens@0.2.0

## 0.1.1

### Patch Changes

- Updated dependencies [180a423]
  - @navecss/tokens@0.1.1
