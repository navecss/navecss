# @navecss/prune

## 0.9.0

### Minor Changes

- 9e19c26: The `next build` layer order check now judges App Router routes that have a stylesheet in a
  `template`, a `loading`, `error` or `not-found` boundary or a parallel-route slot. Before, one such
  stylesheet at the app's root put every route under a "not checked" warning, whether the order was
  right or not. Now it is ignored when it registers none of Nave's layers, or when the layouts above
  it register all seven first. Otherwise the warning names the entry and the fix:
  `@navecss/core/layers` as the first import of the root layout, and, for a file above the root
  layout, that stylesheet opened with `@import url('@navecss/core/layers');` too.

  A build that passed with that warning can now stop, but only when a layout or the page registers one
  of Nave's layers before Nave's order. It is the inversion that already stopped other routes, with
  the same fix, and a `@layer` under a condition that is false in the browser still counts. A
  `template`, `loading` or slot stylesheet that registers one of Nave's layers and may come first
  keeps it a warning.

  A stylesheet that a `template`, boundary or slot shares with a nested layout or the page is no
  longer skipped. So a route that passed in silence can now be warned about, or stop under
  `uncheckedLayerOrder: 'error'`, and a route that stopped can now be warned about instead.

  A parallel-route slot's page is now judged together with the page it is shown beside, when both have
  the same URL. Before, it was also judged on its own, without that page, so a build whose order was
  right could stop, and one route could be named in two warnings. When the slot's own stylesheet is
  what is out of order, a build that stopped now warns and names the slot, even where that order is
  wrong. Under `uncheckedLayerOrder: 'error'` it still stops.

  Two other false results are gone. With Turbopack, when a root `template` and a nested layout import
  the same stylesheet and it registers all seven first, the nested layout's own order no longer stops
  the build: the route is warned about. With webpack, a Server Component `template` that imports the
  root layout's `globals.css` no longer brings the warning that no App Router route registers all
  seven.

- 6e22f91: `withNave()` now warns in three cases where the `next build` layer order check read nothing and said
  nothing: your App Router has pages and the build wrote none of the files in which Next.js lists
  their stylesheets, one of those files names no page, or its list has a shape this package does not
  know. Each can be a sign that a Next.js release changed those files, and the warning asks you to
  report it. The first also happens when `--debug-build-paths` limits a build to paths with no App
  Router page; the warning says so, and there is nothing to report.

  An app whose App Router holds only route handlers is no longer warned that its layer order could not
  be read: it has no page to check.

  By default none of this stops a build. Under `uncheckedLayerOrder: 'error'`, a build that passed can
  now stop on a list whose shape this package does not know. The other two cases already stopped it.

- 1460863: `@navecss/prune/postcss` now writes Nave's layer order statement into each stylesheet that declares
  one of Nave's layers, as `@navecss/core/postcss` does from this release. Nave's order then holds
  whichever of those stylesheets loads first, also when a page fails on the server and Next.js 16.3.0
  or later leaves the browser to add the stylesheets in no fixed order. `@navecss/core`'s release
  notes say what changes in your CSS.

  The `next build` layer order check has the same rules and less to report. A build that stopped
  because a stylesheet of yours came before `@navecss/core/layers` now passes when the plugin wrote
  the statement into that stylesheet, because its layers are now in order. The warnings about a route
  that registers only some of Nave's layers, and about a stylesheet in a `template`, a boundary or a
  parallel-route slot, go away for such a stylesheet too, and so do their stops under
  `uncheckedLayerOrder: 'error'`.

  Keep `@navecss/core/layers` the first import of your root layout: the plugin does not cover a
  stylesheet brought in with `@import './x.css' layer(overrides)`, or another site's. Upgrade
  `@navecss/core` with this package: beside an older one, no statement is written and nothing says
  so.

- 1f4095c: When Tailwind CSS 4's `@tailwindcss/postcss` is listed before `@navecss/prune/postcss`, Tailwind
  removes each `@nave` from the stylesheets it compiles, and nothing said so. Now `next build` stops
  and lists each one, and `next dev` lists them in its terminal.

  **A build that passed can now stop.** It stops only where a `@nave` was not being expanded. To fix
  it, list `@navecss/prune/postcss` first. If your PostCSS config takes its plugin list from another
  file and you build with webpack, delete the `.next` folder too. `onUnknown` in `withNave()` decides,
  as for any other problem in a `@nave`: `'error'`, the default, stops the build, and `'warn'` prints
  it.

  One case is still not reported: a `@nave` in a file that Tailwind's stylesheet `@import`s. Import
  that file from your code. The README's new section, "Tailwind CSS 4", has the setup. The README also
  says now that this plugin does not expand a `@nave` that a mixin holds or one whose atom name is a
  variable.

- 986707a: The `postcss` peer is now `^8.4.0`. It was `^8`. Next.js 16.2.0, the oldest version this package
  supports, depends on PostCSS 8.4.31. If your project installs an older PostCSS of its own, update it
  to 8.4.0 or later.

  - On PostCSS 8.0.x, a Turbopack `next build` failed with
    `withNave(): no record from @navecss/prune/postcss in this build`, even for a correct `@nave`. A
    webpack build worked, because there Next.js runs the plugin on its own PostCSS.
  - PostCSS 8.1 to 8.3 worked with 0.8.0 and are no longer accepted. The code that expands `@nave` now
    calls `rangeBy`, a PostCSS method added in 8.4.0, to find the line and column of every problem it
    reports.

- 45a4c48: `withNave()` now reads a page, layout or other entry file that is a symbolic link to a file the way
  Next.js does: its imports resolve from the folder that holds the real file. They still resolve from
  the link's folder too, so no atom that shipped before goes missing. Before, only the link's folder
  was used: a build could stop on an import it could not resolve, or miss the atoms of a file Next.js
  bundles. A build can now ship more atoms, or stop on a `cx()` call in a file it now reads.

  With Turbopack, the `next build` layer order check now judges the stylesheets of such a file in the
  App Router. Before, it warned that it could read no route, or warned naming another file, or said
  nothing; under `uncheckedLayerOrder: 'error'` a warning stopped the build. A build that passed can
  now stop, by default too, if a linked file's layers are out of order. The message names the import
  that fixes it.

  This change does not affect a project with no linked entry file.

- 2653a29: `withNave()` now reads the pages, layouts and other entry files in a folder of `app/` or `pages/`
  that is a symbolic link to a folder, as `next build` does. The atoms they use ship, so you no longer
  need to list them in `keep` for that reason. Before, those files were not read, and an atom only
  they used had no rule.

  A build can now ship more atoms, or stop on a `cx()` call or an import in a file it now reads.
  With Turbopack, the `next build` layer order check now judges the stylesheets of these files in the
  App Router. Before, it warned that it could read no route, or said nothing. A build that passed can
  now stop, by default too, if their layers are out of order. The message names the import that fixes
  it.

  The same applies to a folder of `src/app/` or `src/pages/`, and when `app/`, `pages/`, `src/app/`,
  `src/pages/` or `src/` is itself the link: its files were already read, but their imports now
  resolve from the real folder too. Otherwise, with this change alone, a project with no linked folder
  in `app/` or `pages/` builds as before.

- 212d99b: `withNave()` now reads the pages, layouts, route handlers and other entry files in every folder of
  `app/` or `pages/` that Next.js routes, including one whose name starts with a dot, such as
  `app/.well-known`, and one named `node_modules`. The same goes for `src/app/` and `src/pages/`.
  Before, the build skipped the files in those two kinds of folder without saying so, and an atom only
  they used had no rule. If you listed an atom in `keep` only for this, you can take it out.

  A build can now ship more atoms, or stop on a `cx()` call or an import in a file it now reads.

  With webpack, adding a page file whose own name starts with a dot, such as `pages/.status.jsx`, no
  longer makes the next build stop and ask you to delete `.next/cache`. After you edit a file the
  build reads in a folder of `node_modules` that has no `package.json` with a `name`, the next build
  now ships the atoms the file uses. Before, if one of your pages imported that file, that build
  stopped with the same request.

  In `next dev` on Turbopack, from Next.js 16.4 on, a page you add while the server runs can be
  missing a rule at first when its own name, or the name of its new folder, starts with a dot. A new
  `.well-known` folder is not affected. The README's "In next dev" says what brings the rule.

### Patch Changes

- 7ddd256: The layer order check `withNave()` runs on `next build` now recognises your layouts and pages when
  `pageExtensions` holds an extension with a dot of its own, such as `page.jsx`, with files named
  `layout.page.jsx` and `page.page.jsx`. It took them for files that are neither, so it could warn
  about an app whose order holds, and only warned about one whose layers are out of order.

  A build of such an app can now stop where it was warned about before, by default too, if its layers
  are out of order. The message names the layout and the import that fixes it. An app that sets no such
  extension builds as before.

- 5496ab7: Fix a `next build --webpack` that stopped with "app/ changed after @navecss/prune/postcss read it"
  when no file had changed. It happened when `.next/cache` was written on a machine, or in a terminal,
  set to one language and used in another: Czech puts `chip` after `hover` and English before it, so
  an `app` directory with folders of those names looked like it had changed. Turbopack, the default, is
  not affected.

  The package now lists files and folders in the same order in every language. You do not have to
  delete the cache when you upgrade.

- 7a10403: Turbopack and webpack can take one import to two different files, because they read the same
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

- 82e537e: Fix a page that still showed the old component, and could lose its styles, after an edit to `paths`
  or `baseUrl` in `tsconfig.json`, a config it extends, or `jsconfig.json`. It happened with
  `next build --webpack`, and with `next dev --webpack` started again after the edit. Turbopack, the
  default, is not affected.

  Next.js does not tell webpack's saved cache about that config, so webpack kept the component that an
  import led to before the edit, while the stylesheet held the rules of the one it leads to now. The
  build passed. `withNave()` now adds a digest of `paths` and `baseUrl` to webpack's cache version.
  When `next.config` sets `typescript.tsconfigPath`, it takes them from the config that option names,
  not from `tsconfig.json`. So after a change to either one, the first build and the first `next dev`
  start without the saved cache, and you do not have to delete it yourself, except in the case below.
  In a project that sets one of them, an edit to `extends` has the same effect, even when every import
  still leads to the same file. An edit to a setting such as `strict` or `include` keeps the cache.

  A webpack dev server that was running when you made the edit can still show the old component. Stop
  it and start it again to see the new one. If you made the edit while it was running and then put the
  old value back, the next `next dev` can still show the component from the edit, without its styles.
  Stop it, delete the `.next` folder (or the one your `distDir` names) and start it again.

- 4f16a5d: The plugin now finds the file Next.js bundles in more projects whose `tsconfig.json` uses
  `${configDir}`, or extends a config from a package.

  In these cases the stylesheet could miss the rules of a file on the page, with no message:

  - `${configDir}` in a `paths` target. Neither bundler finds the file it names, so both go on to the
    next target, or to the package of that name. With `${configDir}` in `baseUrl` too, webpack looks
    for the next target under the replaced `baseUrl`.
  - `${configDir}` in `baseUrl`, on Turbopack. Turbopack does not replace it, and goes on to the
    package. Webpack does replace it in a `tsconfig.json`, and finds the file.
  - `paths` in a package's config that TypeScript finds and Node does not, on webpack with Next.js 16.3
    or later. Webpack starts them from your project directory, and the plugin started them from the
    package. Three examples: a `next.js` beside `next.json` in a package with no `exports`, a config
    the `exports` give only under `types`, and a config that another one in the package extends by the
    package's own name (`"extends": "cfg/base"` inside `cfg`), in a monorepo that links `cfg` only into
    the app.

  In these cases the plugin stopped a correct build:

  - a config from a package that is installed twice, when the `exports` of the nearer copy do not offer
    it. Both bundlers go on to the copy further up.
  - a config from a package whose `exports` name a script with the JSON config beside it, such as
    `next.js` with `next.json`, on webpack.

  The plugin now reads the file each bundler takes. Adding or removing a script beside such a config
  also makes webpack drop its saved cache, so a later build does not show the component from before.

  A build that passed can now stop, because a `cx()` call the build cannot read, or an import it cannot
  resolve, is reported in the files it now reads as well, also in one your bundler leaves out.

- 3c5df8b: Turbopack and webpack can still take one import to two different files when their config is the same,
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

- 73d9111: Fix stale webpack builds in a project that holds a symbolic link to a file, such as a `CLAUDE.md`
  that links to `AGENTS.md`. This affects 0.6.0, 0.7.0 and 0.8.0 with `next build --webpack` and
  `next dev --webpack`. Turbopack, the default, is not affected. Once `.next/cache` held an earlier
  build, every build after an edit failed with "changed after @navecss/prune/postcss read it" until you
  deleted that folder. A dev server started again after an edit made while it was stopped could serve
  the atoms from before the edit, with no message. The link can be anywhere in the project or in a
  workspace package the app imports, unless its name begins with a dot or it is inside a folder there
  whose name does, such as `.claude`. A page that is itself a link, or a file that cannot be read, has
  the same effect.

  When a directory webpack watches holds such a link, webpack keeps no record of what the stylesheet
  depends on, and so never built it again. In such a project, `withNave()` now has webpack build the
  stylesheet that holds Nave's atoms on every build and every start of `next dev`, even when nothing
  changed.

  `withNave()` also adds this package's version to webpack's cache version. In every project that
  builds with webpack, the first build and the first `next dev` after you upgrade this package, now or
  later, start without webpack's saved cache. That drops a stale stylesheet an earlier version left
  there, so you do not have to delete `.next/cache` yourself. Apart from that first run, a project with
  no such link builds as before.

- 8a5f9f3: The plugin now reads the file Next.js bundles in four cases where it read another file or none. With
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

- 43a5aa0: `next build --webpack` and `next dev --webpack` now notice a symbolic link that you point at another
  file or folder. Before, webpack could keep what it had built from the old file when both files had
  the same modification date, as after a `git clone`, or, in a build, the same text. In 0.8.0, the
  next build then passed with the old component when the link was a component's. When it was a page's,
  the build stopped and asked you to delete `.next/cache`.

  The first build and the first `next dev` after such a move now start without webpack's saved cache,
  so you do not have to delete it yourself. While `next dev` runs, a moved link still needs a restart.
  Turbopack, the default, is not affected.

- 5584afe: The plugin now follows imports by each config file Turbopack and webpack take them from. Turbopack
  and webpack disagree when your app has no `tsconfig.json`: webpack reads your app's `jsconfig.json`
  alone, and Turbopack reads the `tsconfig.json` or `jsconfig.json` nearest to the file that imports.
  The plugin reads both, so CSS that one of them needs is no longer missing with nothing said:

  - on Turbopack, when a workspace package, or a directory of your app, has a config of its own that
    sends an alias to another file.
  - on webpack, when your `jsconfig.json` extends another config. webpack does not follow `extends`
    there.

  A build that passed can now stop, because a `cx()` call the build cannot read, or an import it
  cannot resolve, is reported in the file each bundler takes, whichever one you run. Fix what the
  report names, or send the alias to the same file in both configs.

  When `next.config` sets `typescript.tsconfigPath`, the config it names counts as the
  `tsconfig.json`, and every file follows it. If that config is not there, Turbopack stops and webpack
  reads your `jsconfig.json` alone, so the plugin does too.

  A build that was right no longer stops in these cases:

  - on webpack, a `jsconfig.json` with keys without quotes or another JSON5 form, or one that extends
    a config that is missing or cannot be read.
  - on Turbopack, an app with no config of its own below a directory that has one.

  A `jsconfig.json` that webpack cannot read either is still reported.

  `next dev` on Turbopack, and the check `next build` makes, also notice more of what decides where an
  import leads:

  - the package your config `extends`: its link in `node_modules` moving to another version, as an
    upgrade with pnpm does, and an edit to its `package.json`. `next dev` on Turbopack kept the old
    CSS under the new page.
  - for a stylesheet's `@import`, a file added at an earlier target of its alias.

  On webpack, restart `next dev` after either change to the package your config extends, as webpack
  reads the config only when it starts.

- 84b8d54: Fix CSS that other PostCSS plugins left unprocessed in some webpack builds. In 0.6.0, 0.7.0 and
  0.8.0, `@navecss/prune/postcss` could keep those plugins from working on a stylesheet that holds
  `@nave`, and nothing said so. Turbopack, the default in Next.js 16, gave the right CSS in every
  install tested.

  You can only have been affected if all of these are true:

  - You build with webpack: `next build --webpack` or `next dev --webpack`.
  - Your PostCSS config also lists a plugin that works on one rule or declaration at a time, such as
    `postcss-nested`, `postcss-simple-vars` or `postcss-mixins`, before this plugin or after it.
  - One stylesheet holds both `@nave` and something that plugin changes, counting any file that
    `postcss-import` adds to it.
  - Next.js and `@navecss/prune` load the same copy of PostCSS.

  To check the last point, run `npm ls postcss` or `pnpm ls postcss --depth 1` in your app's folder
  before you upgrade. Compare the `postcss` version under `next` with the one under `@navecss/prune`.
  If they differ, you were not affected. If they match, or you do not see both, assume one copy.

  If all four are true, the CSS of those stylesheets can change with this release: the other plugins
  now process the nested rules, `$variables` and `@mixin` in them. Check the pages that use them.

- 0dc0cac: `oxc-parser`, which reads the modules your entry files import, moves from 0.158.0 to 0.163.0. The
  new version reads a few TypeScript forms the old one refused, such as type arguments written on a new
  line in an `implements` clause, and changes nothing in how the plugin finds `cx()` calls and `nave-*`
  classes.
- 4dfafa9: `oxc-resolver`, which finds the file an import names, moves from 11.24.2 to 11.25.0. The new version
  applies `customConditions` and `moduleSuffixes` from your `tsconfig.json`, which Next.js does not
  read, so the plugin no longer hands it your config. It applies `paths` and `baseUrl` itself.

  Turbopack and webpack do not read every config the same way. Where a package your config `extends`
  gives each of them a different file, the plugin reads both.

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

- Updated dependencies [9e19c26]
- Updated dependencies [1460863]
- Updated dependencies [dc054b0]
- Updated dependencies [1f4095c]
- Updated dependencies [a1d3912]
- Updated dependencies [986707a]
- Updated dependencies [79588a2]
- Updated dependencies [8bf104e]
  - @navecss/core@0.9.0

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
