# @navecss/prune

NaveCSS atom pruning for Next.js: a PostCSS plugin and a `next.config` wrapper that ship only the atoms the build can read a use for. On Vite you do not need it: `navePlugin()` from `@navecss/core/vite` already does this.

## Installation

```sh
npm install @navecss/core @navecss/prune
```

`@navecss/core` and `@navecss/prune` are released together, at the same version. Upgrade them together.

## Requirements

- Next.js 16.2 or later, with the App Router and the Pages Router, on Turbopack or webpack. Next.js 15 is not covered.
- `postcss` 8.4 or a later 8.x.
- ES modules, with no CommonJS build. `@navecss/prune` and `@navecss/prune/postcss` load through `import`, and also through `require()`, which Node 22.18 supports for ES modules. `require()` reaches a one-line CommonJS file that loads the same ES module, so there is one copy of the code either way. `require('@navecss/prune')` returns an object holding `withNave`, and `require('@navecss/prune/postcss')` returns the plugin function itself. In TypeScript, set `moduleResolution` to `bundler`, `node16` or `nodenext`; under `node10` the types are not found.
- Node 22.18 or later.
- Your browser floor in `package.json`, as `@navecss/core` asks of a Next.js project ([why it is needed](https://github.com/navecss/navecss/tree/main/packages/core#nextjs)):

```json
{
  "browserslist": ["chrome 125", "edge 125", "firefox 128", "safari 18", "ios_saf 18"]
}
```

## Setup

Next.js loads PostCSS plugins by name, so give the plugin its package name as a key, with `{}`. That works on Turbopack, Next.js 16's default, and with `next dev --webpack` and `next build --webpack`:

```js
// postcss.config.mjs
export default {
  plugins: { '@navecss/prune/postcss': {} },
}
```

If the file already lists `'@tailwindcss/postcss'`, put this plugin above it: [Tailwind CSS 4](#tailwind-css-4).

Then wrap your Next.js config in `withNave()`:

```ts
// next.config.ts
import type { NextConfig } from 'next'
import { withNave } from '@navecss/prune'

const nextConfig: NextConfig = {
  // your existing options stay as they are
}

export default withNave(nextConfig)
```

This package serves only the atoms it can read a use for, in `next dev` as in `next build`. A `nave-*` class it cannot see, such as one in CMS text or one a package listed in `keepFor` applies at run time, has a rule only while its atom ships for another reason: a use the package reads elsewhere, `keep`, or a `keepFor` entry. List the atom in `keep` or in a `keepFor` entry if the class must keep its rule when other code changes. Run your checks, keyboard, screen-reader and automated accessibility checks included, against a production build as well as in dev, because the two can still differ: `next build`, then `next start`, or, for a static export (`output: 'export'`), the web server you deploy its output folder to. [What it cannot see](#what-it-cannot-see) says what the package reads and where dev differs.

The plugin takes no options in the PostCSS config: `keep`, `keepFor`, `cxModules`, `extend` and `onUnknown` all go in `withNave()`, so every option has one home. Options found on the PostCSS entry are reported, and the build trims with the ones `withNave()` was given.

```ts
export default withNave(nextConfig, {
  keep: ['flex', 'grid'],
})
```

Every `next build` prints `Running next.config.js provided runAfterProductionCompile ...`, even when your config is a `.ts` file. That is Next.js announcing the hook `withNave()` installs: it checks the build's CSS against the atoms the plugin read, and checks the order in which each App Router route registers Nave's layers ([Layer order](#layer-order)), and it prints the report and stops the build when either is wrong.

To use `withNave()` with another wrapper, make it the outermost one: `export default withNave(withMDX(nextConfig))`. It keeps the `compiler.define` entries, the `compiler.runAfterProductionCompile` hook and the `webpack` function the other wrapper set, and runs theirs. Their hook runs only after `withNave()` has checked the build's CSS and the check has passed: when the check stops the build, a hook that uploads source maps or creates a release never runs. Your config can be an object or a function that returns one, and an async function works too. `withNave()` adds `@navecss/core` to `transpilePackages`, and adds `turbopack: {}` when it adds a `webpack` function and your config has no `turbopack` key, since Next.js refuses a Turbopack build in that case. On webpack it makes three more changes. It adds a plugin, which has webpack build the stylesheet that holds Nave's atoms on every build and every start of `next dev` when webpack could not record what that stylesheet depends on, as when the project holds a symbolic link to a file. The same plugin has webpack build that stylesheet again when a folder that `withNave()` looks for pages in, or a page file in `pages/`, has a name that starts with a dot and was added or removed since the last build, because webpack does not notice such names. It also appends this package's version to webpack's `cache.version`, so the first build and the first `next dev` after you upgrade this package start without webpack's saved cache. When your `tsconfig.json` (or the config that `typescript.tsconfigPath` in `next.config` names in its place), a config it extends, or your `jsconfig.json` sets `paths` or `baseUrl`, `withNave()` also appends a digest of them and of `extends`, so after you change any of the three, the first build and the first `next dev` start without that cache too: webpack would otherwise keep the files your imports led to before. If `next dev` is running when you make the change, stop it and start it again. If you then put the old value back and a page shows the wrong component, stop `next dev`, delete the `.next` folder (or the one your `distDir` names) and start it again. Last, it adds a second plugin, which lists the symbolic links webpack went through and where each one led. The list is kept beside webpack's saved cache in the `.next` folder (or the one your `distDir` names), in one file for each webpack compiler, with a name that ends in `-nave-links.json`. When a link on it leads elsewhere at the next start of `next build` or `next dev`, `withNave()` appends a new part to `cache.version`, so that run starts once without the saved cache: webpack could otherwise keep what it built from the old file. The same happens when webpack's last run crashed, or when the list is missing and the cache is there. In `node_modules`, the only links it follows are those of packages that lie outside `node_modules`, such as workspace packages.

On webpack, the two changes below can go unnoticed. After either one, stop `next dev`, delete the `.next` folder (or the one your `distDir` names), then build or start `next dev` again:

- You patch an installed package, or replace it with another copy of the same version, such as another commit of a git dependency.
- You replace a plain file or folder with a symbolic link, and the files it leads to have the same modification date as the old ones, as after a `git clone`, or, in a build, the same text.

If you do not, the page can keep the old code while the stylesheet has the rules of the new code. Some of its Nave classes can then have no rule, and `next build` still passes. This lasts until you delete the folder. With pnpm, it also ends for a package once pnpm removes the old copy, which can take 7 days or more. If your CI service keeps `.next/cache` between builds, clear that cache too.

On Next.js 16.3 and later, `next dev` may keep a block of its own in `AGENTS.md` and create `CLAUDE.md` as `@AGENTS.md`; put the Nave pointer in `AGENTS.md`, outside that block, and Next.js leaves it in place.

If `withNave()` is in place and the plugin is not listed, `next build` fails and names the PostCSS entry to change. `next dev` does not report it: there is no hook in dev, so it serves the full atom layer, and nothing says the plugin is missing. If `cx.dynamic()` seems to return nothing in dev, check that the plugin is listed. If the plugin is listed and `withNave()` is not, the build ships every atom, as `@navecss/core/postcss` does, and prints one line naming `withNave()`.

### Tailwind CSS 4

List this plugin before Tailwind's:

```js
// postcss.config.mjs
export default {
  plugins: {
    '@navecss/prune/postcss': {},
    '@tailwindcss/postcss': {},
  },
}
```

[Tailwind CSS 4](https://github.com/navecss/navecss/tree/main/packages/core#tailwind-css-4) in
`@navecss/core`'s README shows the stylesheet and the imports that go with it. Import from your
code, not from Tailwind's stylesheet:

- `@navecss/core`, because its styles can be lost there.
- Any file that holds `@nave`, because Tailwind removes it there and nothing says so.

If Tailwind is listed first, it removes each `@nave` from the stylesheets it compiles before this
plugin runs. By default `next build` then stops and lists each one. `next dev` lists them in its
terminal and serves the page without those styles. Correct the order, and the next build no longer
reports them. If your PostCSS config takes its plugin list from another file and you build with
webpack, delete the `.next` folder too. Otherwise the build can repeat the old report.

The setup was built with Tailwind CSS 4.3.5 on Next.js 16.5.3's App Router, with Turbopack and with
webpack.

### Layer order

Nave's layers keep their order only if Nave's order statement is the first `@layer` declaration a
page sees. On the App Router, make `@navecss/core/layers`, or an `app.css` that opens with it, the
first import of your root layout, ahead of any component. An inline `<style>` does not work there.
Load a stylesheet from another site, such as a font provider's, with a `<link>` in the root
layout, never with an `@import` in your CSS: Next.js can move that `@import` above Nave's layers.
[Layer order on Next.js](https://github.com/navecss/navecss/tree/main/packages/core#layer-order-on-nextjs)
has the recipe for the App Router and the Pages Router.

The plugin also writes Nave's order statement into each stylesheet with an `@layer` rule that names
one of Nave's layers, just before the first such rule or the outermost rule around it, as
`@navecss/core/postcss` does. Nave's order then holds even where one of those stylesheets loads
first. If that rule is a list with no rule around it, your own top-level layers in it keep their
places among Nave's. A layer of your own first named inside that outermost rule, such as an
`@media`, comes after Nave's, in a list too: to keep it ahead, declare it above that rule. A list
that by itself puts all seven of Nave's layers in order is left as it is. To keep an order of your
own, write such a list in a stylesheet that holds nothing else, and import that before everything,
`@navecss/core/layers` included.

Some things are left to you: a layer that `@import './x.css' layer(overrides)` brings in, since an
`@import` alone gets no statement; another site's stylesheet that you `@import`; layers that a
PostCSS plugin listed after this one writes; and a stylesheet this plugin does not process, such as
a file in `public/`. The place of your own layers can still depend on which stylesheet loads first.
With Tailwind CSS 4, open Tailwind's stylesheet with the whole order: [Tailwind CSS 4](#tailwind-css-4).
[The order statement it writes](https://github.com/navecss/navecss/tree/main/packages/core#the-order-statement-it-writes)
has the details.

`next build` checks the order. For each App Router route, `withNave()` reads the stylesheets
Next.js links for it, in the order it links them: the root layout's, then each nested layout's,
then the page's. If one of them registers a layer of Nave's before Nave's layers are registered,
the build stops, naming the route, the stylesheet and the layer. A layer of your own registered
ahead of Nave's is allowed. A `@layer` inside `@media` or `@supports` counts, because the browser
registers it whenever the condition holds. The build cannot know which conditions hold where the
page is viewed, so it counts such a layer even when its condition is false there, and can stop a
build whose order holds in the browser. Making `@navecss/core/layers` the first import of the root
layout clears that too.

A stylesheet the plugin wrote the statement into declares Nave's layers in order, so importing it
ahead of `@navecss/core/layers` does not stop the build. What can is a layer the statement does not
cover: one that `@import './x.css' layer(overrides)` brings in, or one that a PostCSS plugin listed
after this one writes.

Next.js lists a route's stylesheets in files it writes for its own use, not in a documented API, so
the build stops only on what it could read whole: every stylesheet it counts ahead of the inversion
exists and imports nothing from another site, and the layouts and the page register all seven of
Nave's layers. A route read whole whose layers keep Nave's order passes, and nothing is printed. A
route whose stylesheets all exist, import nothing from another site and register none of Nave's
layers, one with no stylesheet included, uses no Nave CSS: it passes, and nothing is printed. So
does a route whose stylesheets meet the same terms and register only the two token layers, from its
layouts or its page. For any other route the build warns, in one warning per reason that lists the
routes, and goes on. Under `uncheckedLayerOrder: 'error'`, it stops instead, as the end of this
section says. Two of these reasons are worth knowing:

- A stylesheet that registers one of Nave's layers, in a `template`, a `loading`, `error` or
  `not-found` boundary, a parallel-route slot or any other entry that is neither a layout nor the
  page. A bare `@layer tokens` or `@layer components` counts as one. Next.js links that stylesheet
  after the layouts above that entry, and the build cannot read where. It is ignored if those
  layouts register all seven first, outside any condition. So is one that opens with
  `@import url('@navecss/core/layers');`, if the layouts and the page also register all seven
  first, or none. On the same terms, so is one the plugin wrote the statement into. Otherwise the
  warning names the entry, and this clears it: make `@navecss/core/layers` the first import of the
  root layout. That import does not reach an entry above the root layout, as `app/template` is
  above `app/(shop)/layout`: open its stylesheet with that `@import` too.
- An `@import` of another site's stylesheet ahead of Nave's layers, because the build cannot read
  which layers that stylesheet declares. A route that uses no Nave CSS and imports one this way is
  named too, since the build cannot tell that it registers none. The warning says to load it with a
  `<link>` in the root layout instead. A file that replaces the root layout, such as `global-error`
  or an `error` above it, needs that `<link>` itself.

On the terms above, an inversion in a layout or the page stops the build, unless a `template`,
`loading` or slot stylesheet that registers one of Nave's layers, or that the build cannot read
whole, may come ahead of it: that route gets the warning. An `error`, `forbidden`, `global-error`,
`not-found` or `unauthorized` file outside a slot never prevents the stop, because an ordinary page
load does not link its stylesheet.

If the build can read no route from one of the files in which Next.js lists App Router pages'
stylesheets, it checks none of the routes in that file, whatever CSS they use, and warns once,
naming each such file and asking you to report it with your Next.js version. That is a file it
cannot read, one whose list has a shape this package does not know, or one that names no page. If
the build wrote none of those files while your App Router has pages, it warns once that nothing was
checked. Report that too, unless `--debug-build-paths` limited the build to paths with no App
Router page.

If no App Router route registers all seven while the build's CSS holds Nave's atoms, it warns once.
It prints nothing when only the Pages Router loads Nave's CSS, if this package read every stylesheet
your App Router loads and none of them registers one of Nave's layers: there is then no order to
check. It has not read them all when your App Router brings in a Sass file, an `@import` it cannot
follow (a font from another site, say), CSS that does not parse, or Markdown or another file that
can bring in CSS and that this package does not read. The warning then stays. It stays too when your
App Router loads Nave's CSS only through `next/dynamic`. If only the Pages Router loads Nave's CSS,
or your App Router loads it only that way, there is nothing to report; otherwise the order could not
be read for this version of Next.js. A build with no App Router page of its own prints nothing, even
when its App Router holds route handlers.

What it does not check:

- The Pages Router. Its recipe is an inline statement in `pages/_document`, which the build does
  not see, so a check would stop a build whose order is right.
- A page that fails on the server, `global-error` and `global-not-found`. The check judges pages
  whose stylesheets Next.js links. When a page throws or calls `notFound()` with no Suspense
  boundary above it, Next.js links none, and since 16.3.0 the browser adds them in no fixed order.
  The statement the plugin writes keeps Nave's order there. `global-error` and `global-not-found`
  are documents of their own, without the root layout.
- CSS that reaches a page after it loads, on client-side navigation or through `next/dynamic`. The
  build reads each route as it loads on its own, and where Next.js puts that later CSS was not
  measured.
- `experimental.inlineCss`. With it set, the check does not run and prints nothing: the check is
  built for the stylesheets Next.js links, and with this option, which Next.js marks experimental,
  Next.js writes their CSS into the page inside `<style>` instead of linking them.
- `next dev`, where there is no build hook.

The warnings above are the default, `uncheckedLayerOrder: 'warn'`. With
`withNave(nextConfig, { uncheckedLayerOrder: 'error' })`, each warning above stops the build
instead, printed once with the same fix, and so does `experimental.inlineCss`, under which the
check does not run. Set that flag in the config `withNave()` wraps: a wrapper outside `withNave()`
that sets it is not seen. An app with no App Router page still passes, with that flag set too: a
route handler has no page to check. An inversion stops the build under both values, and a route
that passes in silence still passes. The rest of the list above stays unchecked under both.

An app whose Nave CSS only the Pages Router loads passes too, if this package read every stylesheet
your App Router loads and none of them registers one of Nave's layers. If it did not read them all,
or if your App Router loads Nave's CSS only through `next/dynamic`, the build stops. Import
`@navecss/core/layers`, which holds only Nave's order statement, first in each App Router root
layout: every App Router page then registers all seven, and this stop no longer applies.

Choose `'error'` if a warning in the build log can go unread, as in CI: the build then stops on it
instead of going on. The cost comes with a Next.js upgrade: a release can change the files this check
reads, and every build then stops until a release of this package reads them, with nothing to fix in
your app.

Four stops ask you to report them rather than change your app: the build could read no route from a
file in which Next.js lists App Router pages' stylesheets, such a file lists a stylesheet that is
not in the build, the build wrote none of those files while your App Router has pages (unless
`--debug-build-paths` left those pages out), or the order could not be read for your version of
Next.js. A Next.js upgrade can bring any of them. Until a release of this package reads that
version, unset `uncheckedLayerOrder` for the upgrade, or stay on the version of Next.js that last
built.

One case is silent under both values: a list that reads as empty cannot be told from a route with
no CSS. A Next.js release that empties those lists is reported only when no App Router route
registers all seven and the build's CSS holds Nave's atoms.

This was measured on Next.js 16.2.0 and 16.5.1, on Turbopack and on webpack.

## Which atoms the build ships

### What it does

The plugin reads the `cx()` calls in the code your build compiles, dependencies included, and ships the rules for the atoms those calls name, for the atom of each Nave class written as text (`nave-grid` in a JSX attribute or a string in your code, say), and for the atoms you list in `keep` and `keepFor`. `srOnlyFocusable` also ships whenever `srOnly` does. Every atom ships whole. `@nave` is expanded as `@navecss/core/postcss` expands it, except where a mixin or a variable supplies it (below), and a project that never calls `cx()` and writes no Nave class ships no rule from the atom layer on the CSS-first path.

This plugin does not expand a `@nave` that a mixin holds, or one whose atom name is a variable, as with `postcss-mixins` or `postcss-simple-vars`. `@navecss/core/postcss` does, except in a stylesheet that Tailwind CSS 4 compiles. One that comes from a mixin written in JavaScript reaches the browser as it is, and nothing says so. Write the `@nave` in the rule itself, and run [`navecss-core check`](https://github.com/navecss/navecss/tree/main/packages/core#navecss-core-check) after `next build` to find any that is left. If you use `@navecss/core/postcss` instead and a variable gives the atom name, list it after the plugin that replaces the variable.

So that nothing is dropped on a guess, a `cx()` call whose atoms the build cannot read fails `next build`. The build reads everything first and fails once, at the end, with a report that lists each such use with its file, line and column, then says how to fix them. It opens with the same message as on Vite, so a search for it finds one answer:

```text
2 problems in 2 files: the build cannot tell which atoms these apply, and it ships only the atoms it can read.
app/page.tsx:4:22: cx(tone): the argument is not a literal atom name.
node_modules/.pnpm/fake-ui@1.0.0/node_modules/fake-ui/dist/index.js:1:80: cx(t): the argument is not a literal atom name.
Name the atoms at the call: a string literal, a const in the same file, or a condition choosing between them, as in cx(on ? 'flex' : 'grid').
To choose by a value, call cx() once per case and pick between the results: ({ row: cx('flex'), grid: cx('grid') })[variant].
If the name comes from data the build never sees, write cx.dynamic(name) and list every atom it can take in keep in withNave().
fake-ui is a dependency, so its code is not yours to change. List the atoms its calls can produce, from its documentation, under its name in withNave(): keepFor: { 'fake-ui': ['<atom>'] }. The lasting fix is the package's: names chosen at run time go through cx.dynamic().
```

### What the build reads

It starts from the files Next.js treats as entries and follows imports: for the App Router, `page`, `layout`, `template`, `loading`, `error`, `global-error`, `not-found`, `global-not-found`, `forbidden`, `unauthorized`, `default` and `route`, with the extensions in your `pageExtensions`; `mdx-components`, `proxy`, `instrumentation` and `instrumentation-client`; the targets of `next/dynamic`; and, for the Pages Router, every file under `pages/` (`_app`, `_document`, pages and API routes), under `app/` or `src/app/` and `pages/` or `src/pages/`. It resolves imports as your project does, through `paths` in `tsconfig.json` or `jsconfig.json` and the `react-server`, node, browser and edge conditions, and it reads dependencies under `node_modules` too. When `next.config` sets `typescript.tsconfigPath`, the config it names takes the place of `tsconfig.json`. When your app has no `tsconfig.json` and `next.config` sets no `typescript.tsconfigPath`, the two bundlers can take aliases from different files: webpack from your app's `jsconfig.json` alone, and Turbopack from the `tsconfig.json` or `jsconfig.json` nearest to the file that imports. The build reads the file each of them leads to, whichever one you run, and a problem in either counts. It does the same when the two take one import to different files from the same config, as with a name that is both a file under your `baseUrl` and a package, or `card.js` beside `card.ts`, so fix a problem it reports even in a file your bundler leaves out. Imports in a package under `node_modules` are read as written, with no `paths` applied; an import there that nothing else answers is also tried under your `baseUrl`, because webpack applies `baseUrl` there. When `transpilePackages` names the package, Turbopack applies your aliases there and webpack does not, so both files are read. TypeScript is read as written: `as`, `satisfies`, `!` and angle-bracket assertions are transparent, and an import of a type is not an import.

In your own code, and in a package that reaches `cx`, an import it cannot resolve is an error, because the `cx()` calls behind it are unread; the report says `the build cannot resolve this import, so it cannot read the cx() calls behind it`, and the remedy line asks you to set the alias you gave Next.js in `paths` too. A file it selects and cannot parse is an error as well, never a skip.

To choose by a value, such as a `variant` prop, call `cx()` once per case and pick between the results:

```tsx
import { cx } from '@navecss/core/cx'

const layouts = { row: cx('flex'), grid: cx('grid') }

export function List({ variant }: { variant: keyof typeof layouts }) {
  return <ul className={layouts[variant]} />
}
```

An argument is readable when the build can list its values: a string literal, `null`, `undefined`, `false` or `''`, a condition between those, or a `const` in the same file bound to one of them. A prop, a parameter, an import from another file, an array element and a spread are not, and `cx` itself must be called, never passed on.

### Names chosen at run time

When a name is known only at run time, because it comes from data, pass it to `cx.dynamic()` and list every atom it can take in `keep`:

```tsx
// next.config.ts
export default withNave(nextConfig, { keep: ['flex', 'grid'] })

// Block.tsx, whose layout comes from your CMS
import { cx, type AtomName } from '@navecss/core/cx'

export const Block = ({ layout }: { layout: AtomName }) => <div className={cx.dynamic(layout)} />
```

`cx.dynamic()` takes one name. A name listed in `keep` (or in a `keepFor` list) gets its atom's class; any other value gets none. `withNave()` hands `cx.dynamic()` the list as JSON text, once, through `compiler.define`, and a `cx.dynamic()` call with `keep` empty is an error.

### Code you import

A module that re-exports `cx`, such as a design system's `index.ts` holding `export { cx } from '@navecss/core/cx'`, is an error until you list it in `cxModules`. Write an entry as a path from the directory that holds `next.config`, an alias from your `paths`, or a package name. `@navecss/eslint-plugin` has a `cxModules` setting with the same name and entries, resolved from the directory it runs in, so write aliases or package names where those two differ.

A dependency whose `cx()` calls the build cannot read fails the build with the package named, because its code is not yours to change. List the package in `keepFor`, under its name, with the atoms its calls can produce, which its documentation should give you:

```ts
export default withNave(nextConfig, {
  keepFor: { '@acme/ui': ['flex', 'inlineFlex', 'itemsCenter'] },
})
```

Those atoms ship as if they were in `keep`. The calls the build cannot read are not changed: one that produces any other atom still puts that atom's class on the element, and the class has a rule only while its atom ships for another reason, such as a use the build reads elsewhere, `keep`, or another package's `keepFor` entry. List the atom under the package's name if the class must keep its rule when other code changes. A `cx.dynamic()` call in a package that the Pages Router reaches needs the package in `transpilePackages` (or `bundlePagesRouterDependencies: true`), or the build fails and says so.

### In next dev

`next dev` serves the atoms `next build` would ship for the code the plugin reads. The plugin reads every file the build would, not only the pages you have requested, and re-reads when a file changes, with no restart. Two kinds of file are the exception when they lie outside the workspace root Next.js uses: a file the plugin reads that no bundler compiles, such as an `extend` module, and, on webpack, a module your app imports. The plugin tells neither bundler about a file outside that root, so it asks neither one to run it again when such a file changes, and `next dev` can keep serving what the plugin made from the old version. To see the edit, stop `next dev`, delete the `.next` folder and start it again. `next build` checks such a file before it finishes, and fails and names it if it changed after the plugin read it.

Some pages you add while `next dev` runs can also wait for their rules. This happens only on Turbopack, from Next.js 16.4 on, and only to a page in a new folder whose name starts with a dot, other than `.well-known`, or to a new page file in `pages/` whose own name starts with a dot. The folder can be anywhere under `app/` or `pages/`, or under `src/app/` or `src/pages/`. Next.js does not tell the plugin that something with such a name appeared, so the page is served with its classes, but an atom no other file uses may have no rule yet. To bring the rule, edit a file the plugin has already read, such as another page, or stop `next dev` and start it again. Editing only the new page does not bring it, and you do not need to delete `.next`. `next build` is not affected, and neither is `next dev` on webpack.

On webpack, if a page, a layout or a component is a symbolic link to a file and you point the link at another file while `next dev` runs, stop `next dev` and start it again. Until then Next.js can keep showing the old file, and some of its Nave classes can have no rule. You do not need to delete `.next`.

In `next dev` the same list of problems goes to the terminal running `next dev`, not to the browser: Next.js shows no error overlay for it, and the page keeps loading. An element styled only by a call on the list renders without its atoms, except those that ship for another reason, such as a use the plugin reads elsewhere, `keep`, or a `keepFor` entry. Keep that terminal in view, or run `next build` before you push, which stops on the list. When a later run finds nothing after one that printed, the terminal says the problems listed earlier are fixed. A wrapper with no plugin is not reported in `next dev`, as Setup says.

### What it cannot see

The build reads the JavaScript and TypeScript modules your entry files import, and nothing that reaches the page another way. A file convention a later Next.js release adds is not read until this package reads it. A `@nave` problem goes to the report, where `@navecss/core/postcss` throws; this plugin never throws, because a throw from a PostCSS plugin leaves Turbopack stuck on the failure until you restart. A module reached only through an `import()` or `require()` whose specifier is built at run time is not read either, and neither are Markdown or MDX files: `next build` prints one warning naming each `.md` or `.mdx` file it met and did not read.

`next build` prints one warning when it read no use of an atom (none in a `cx()` call, no Nave class and no `@nave`) and `keep` is not set. The build cannot tell an app that uses no atom yet from one whose Nave classes all come from where it cannot look. If your app uses no atom yet, set `keep: []` in `withNave()`: it adds no atom and turns this warning off, and it can stay once your code uses atoms the build reads. `keepFor` alone does not turn it off. If your Nave classes come from a CMS or another place the build cannot read, list their atoms in `keep`, or [ship every atom](#shipping-every-atom) if they are too many to list. Until you do, the atom layer holds only what `keepFor` names.

A package listed in `keepFor` can give `cx` to your code without the build failing if it redefines or adds a method on `Function.prototype` or `Object.prototype`, or declares its own function under one of the names compilers reserve for their interop helpers, such as `__importStar`: the build cannot see either.

A class this package does not read has a rule in the production stylesheet only while its atom ships for another reason: a use the package reads elsewhere, `keep`, or a `keepFor` entry (`nave-sr-only-focusable` also has its rule whenever `nave-sr-only` has one). List the atom in `keep` or in a `keepFor` entry if the class must keep its rule when other code changes. This package reads your code by following imports from Next.js's route files, so it does not read text from a CMS or a rich-text field, HTML inserted with `dangerouslySetInnerHTML`, HTML files in `public/`, a class taken at run time from `@navecss/core/atoms`, Markdown or MDX files and the modules only they import, a module loaded through `import()` or `require()` with a specifier built at run time, a class a CSS Module composes `from global`, a module Next.js reaches only through an alias set in `next.config` and not in `paths`, or a class a package listed in `keepFor` applies at run time. Without its rule, an element carrying such a class renders as if the class were absent: a `nave-sr-only` or `nave-sr-only-focusable` element is shown, a `nave-hidden` or `nave-hide-*` element is displayed, and a `nave-focus-ring` element falls back to the browser's default focus indicator. A `nave-hidden` or `nave-hide-*` element that other styles also keep out of sight (moved off-screen, made transparent or clipped) stays out of sight but can take keyboard focus and is exposed to screen readers. `next dev` serves the atoms `next build` would ship for the code this package reads, so a class it does not read has a rule in dev only in the same cases. Next.js can still order, merge and minify CSS differently in the build than in dev, so a page can still look and behave differently there. Before you ship, run your checks, keyboard, screen-reader and automated accessibility checks included, against the production build: `next build`, then `next start`, or, for a static export (`output: 'export'`), the web server you deploy its output folder to.

### Shipping every atom

If most of your Nave classes are written where no build reads them, such as in a CMS, listing them in `keep` may not be practical, and shipping every atom is the better trade. Swap the PostCSS key back and remove `withNave()`: put `'@navecss/core/postcss': {}` in place of `'@navecss/prune/postcss': {}` in `postcss.config.mjs`, and export your plain `nextConfig`. It gives up what this section describes: no `cx()` call is read or checked, and `cx.dynamic()` maps through every atom. Do not make this change to silence a report about your own code: fix the call, or name its atoms in `keep`.

### For package authors

If you publish components that call `cx()`, your users' builds read your code. Write every name your components choose at run time through `cx.dynamic()`, and export the atoms they can take so a user lists them in one line. The contract, with an example, is in [`@navecss/core`'s README](https://github.com/navecss/navecss/tree/main/packages/core#which-atoms-the-build-ships).

## Options

All of them go in `withNave(nextConfig, options)`, typed against `AtomName`:

| Option                | What it does                                                                                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keep`                | Atoms that always ship, used or not, and the atoms `cx.dynamic()` can take. `[]` adds none, and turns off [the warning that no use was read](#what-it-cannot-see).          |
| `keepFor`             | By package name: the atoms a dependency's own `cx()` calls can produce.                                                                                                     |
| `cxModules`           | Modules that re-export `cx` from `@navecss/core/cx` unchanged, as paths from the directory that holds `next.config`, aliases or package names.                              |
| `extend`              | Your own atoms, for `@nave` only, or the path of a module whose default export is them. They have no class, and `cx()` does not take them.                                  |
| `onUnknown`           | What a problem in a `@nave` directive does: `'error'` (the default) stops `next build`, `'warn'` prints it, `'ignore'` skips it.                                            |
| `uncheckedLayerOrder` | Whether `next build` stops on an App Router route whose [layer order](#layer-order) it could not check: `'warn'` (the default) prints a warning, `'error'` stops the build. |

An `extend` atom named like a built-in one replaces it in `@nave` only: `cx()` with that name and the `nave-*` class of that name still give the built-in atom. How to write your own atoms is in [`@navecss/core`'s CONSUMER-ATOMS.md](https://github.com/navecss/navecss/blob/main/packages/core/CONSUMER-ATOMS.md).

`withNave()` checks its options when it is called, and throws there with a message that opens `withNave(): `. There is no `atomic: 'all'` option: shipping every atom is [a different setup](#shipping-every-atom).

## Migrating from `@navecss/core/postcss`

1. In `postcss.config.mjs`, put `'@navecss/prune/postcss': {}` in place of `'@navecss/core/postcss'`. Listing both is an error.
2. Move any options you gave the PostCSS plugin into `withNave()`.
3. Wrap your Next.js config in `withNave()`.

Run `next build`. It reports every `cx()` call it cannot read, and everything it needs from you is in that report.

This package is not affiliated with, endorsed by or sponsored by Vercel or the Next.js project.

Vercel, the Vercel design, Next.js and related marks, designs and logos are trademarks or registered trademarks of Vercel, Inc. or its affiliates in the US and other countries.
