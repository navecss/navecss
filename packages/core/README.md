# @navecss/core

> Layer architecture, reset, atomic utilities, the Vite and PostCSS plugins, a Lightning CSS adapter and the `navecss-core` command for Nave.

## Installation

```bash
pnpm add @navecss/core
```

## Requirements

- **Browsers: Chrome and Edge 125, Firefox 128, Safari 18 (Baseline 2024).**
  Every semantic colour in Nave's token stylesheet is a `light-dark()` pair, and
  most of them are also derived with relative colour syntax. An older browser
  drops whichever of them it does not support, without an error: surfaces and
  text lose their colours. Your CSS build has to target the same floor. On Vite,
  `navePlugin()` sets it when your config sets neither `build.cssTarget` nor
  `build.target`, and [Vite plugin setup](#vite-plugin-setup) says what happens
  when your config sets one.
  [Why this floor](https://github.com/navecss/navecss/blob/main/docs/04-adr/0005-browser-floor.md).
- **A resolver that reads `exports` maps.** Every entry point, the stylesheet
  included, is reachable only through the package's `exports` map: there is no
  `main` field to fall back on.
- **ES modules, with no CommonJS build.** The JavaScript entry points load
  through `import`, and also through `require()`, which Node 22.18 supports for
  ES modules. In TypeScript, set `moduleResolution` to `bundler`, `node16` or
  `nodenext`; under `node10` the types are not found.
  `require('@navecss/core/postcss')` returns the plugin function itself, so a
  CommonJS `postcss.config.js` can use it.
  For TypeScript to check a `require()` of an entry point, use `module`
  `nodenext` (TypeScript 5.8 or later) or `node20` (5.9 or later) with
  `moduleResolution` unset or `nodenext`, or `module` `preserve` with
  `moduleResolution` `bundler`. Under `module` `node16`, or `nodenext` before
  5.8, TypeScript describes a Node that cannot `require()` an ES module. For
  `@navecss/core/postcss` it reports an error in the package's types, which
  `skipLibCheck` turns off; for every other entry point it reports the
  `require()` in your own file, whatever `skipLibCheck` says.
- **Node 22.18 or later.**
- **A build step that resolves `@nave`: the Vite plugin, PostCSS (8.4 or a later
  8.x), the Lightning CSS adapter or the command.** On
  Vite, `@navecss/core/vite` needs nothing installed beside Vite, and
  [Vite plugin setup](#vite-plugin-setup) is its whole setup. On any other
  pipeline that runs PostCSS plugins, use the PostCSS plugin: `postcss` is an
  optional peer dependency, so nothing installs it for you. Add it yourself if
  you use that route; without it, importing `@navecss/core/postcss` fails with
  `Cannot find package 'postcss'`. [PostCSS plugin setup](#postcss-plugin-setup)
  has it. A host that runs Lightning CSS itself uses
  [the Lightning CSS adapter](#lightning-css-adapter-setup), which needs nothing
  installed beside Lightning CSS, and a project with no bundler uses
  [`navecss-core expand`](#navecss-core-expand). The stylesheets and `cx()` need
  none of them.

## Setup

Import once at your app entry point:

```css
/* app.css */
@import url('@navecss/core/layers');
@import url('@navecss/core');
```

This imports the full layer stack in the correct order:
`tokens.defaults → tokens.presets → reset → atomic → components.nave → components.consumer → overrides`

The order holds only if it is the first `@layer` declaration your page sees:
a stylesheet of yours that declares a layer and loads earlier fixes that
layer's position first, and the order inverts. The browser reports nothing. So keep
`@navecss/core/layers`, the order statement alone, as the first line of
`app.css`, and import `app.css` in your entry file before anything that brings
its own stylesheet, components included. On Next.js's App Router that entry file is your root
layout, and an inline `<style>` does not work there; the Pages Router takes another recipe:
[Layer order on Next.js](#layer-order-on-nextjs). The `@navecss/core` import after it
repeats the same statement, which changes nothing
([why, and where your CSS goes](https://github.com/navecss/navecss/blob/main/docs/04-adr/0003-layer-cascade-contract.md)).

Nave's PostCSS plugins, this package's and `@navecss/prune`'s, also write the statement into each
stylesheet that declares one of Nave's layers, so the order holds even where one of those loads
first: [The order statement it writes](#the-order-statement-it-writes). Keep `@navecss/core/layers`
first all the same, because the plugins do not reach every stylesheet.

Keep an `@import` of another site's stylesheet, such as a font provider's, out of
your CSS. Vite and Next.js can move it above the order statement, whatever line you
write it on. On Vite, [Layer order](#layer-order) shows the fix; on Next.js's App Router, load
it with a `<link>` in your root layout.

Two builds check the order and fail on a page that breaks it: `vite build` with
[the Vite plugin](#layer-order), on the pages Vite writes, and `next build` with
[`withNave()`](https://github.com/navecss/navecss/tree/main/packages/prune#layer-order) on the
App Router. Each fails only on a page it can read enough of to tell; on a page it cannot, it
warns, or fails under `uncheckedLayerOrder: 'error'`. Nothing else checks it.

Your component CSS goes in `@layer components.consumer`, and a deliberate
exception goes in `@layer overrides`, which beats every other layer. Left outside
any layer, your CSS would beat all of them, `overrides` included.
That is the order for normal declarations. `!important` reverses it: an `!important` in
`overrides` loses to one in any earlier layer, Nave's reset included, and one outside any
layer loses to every layered one. Do not write
into a bare `@layer components` or `@layer tokens`: a rule written directly into a
layer outranks everything in that layer's sublayers.

### Layer order on Next.js

On the App Router, make Nave's order the first import of your root layout, ahead of any
component and of anything else that brings a stylesheet. Import the `app.css` from
[Setup](#setup) there (a new Next.js app calls it `globals.css`), or `@navecss/core/layers`
itself:

```tsx
// app/layout.tsx
import './app.css'
import { Header } from './header'
```

Next.js links a route's stylesheets in the order they are imported: the root layout's first,
then each nested layout's, then the page's. So on every page whose stylesheets Next.js links, the
first import of the root layout comes first, unless a file above that layout, such as `app/template`
where the root layout is `app/(shop)/layout`, brings a stylesheet of its own.

Load a stylesheet from another site, such as a font provider's, with a `<link>` in your root
layout, never with an `@import` in your CSS:

```tsx
// app/layout.tsx
import './app.css'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="https://fonts.example.com/inter.css" />
      </head>
      <body>{children}</body>
    </html>
  )
}
```

A file that replaces the root layout, such as `global-error`, needs that `<link>` itself.

Next.js renders that `<link>` after its own stylesheets, so no layer it declares can come before
Nave's. An `@import` of the same URL can come before them, and no order inside your CSS prevents
it. Next.js can move such an `@import` above everything it bundles with it, `@navecss/core/layers`
and the order statement included, even when the root layout imports `@navecss/core/layers` first.
Whether it does depends on how Next.js splits the app's CSS into files, which you do not choose.
Writing the order statement above the `@import` does not help either: Turbopack moves the `@import`
back above it, and webpack moves it below your rules, where the browser ignores it and never loads
the stylesheet.

Do not put the order statement in an inline `<style>` on the App Router, nor in a React `<style>`
with `precedence`. Next.js places its stylesheets ahead of everything your layout writes into
`<head>`, so the statement comes after them and the order inverts. The inline statement
[Astro](#astro) uses does not carry over.

On one kind of page, Next.js links no stylesheet. When a page throws or calls `notFound()` on the
server with no Suspense boundary above it (a `loading` file adds one), the browser adds the
stylesheets itself. Since Next.js 16.3.0 it adds them in no fixed order, so one of yours can come
before the root layout's. Nave's PostCSS plugin keeps the order there: it writes the order
statement into each stylesheet that declares one of Nave's layers.
[The order statement it writes](#the-order-statement-it-writes) says where, and what it leaves to
you.

If your PostCSS config lists no Nave plugin, because you use only `cx()` or the tokens, your own
stylesheets need the order from you. Open each one that declares a layer with
`@import url('@navecss/core/layers');`, CSS Modules included:

```css
/* card.module.css */
@import url('@navecss/core/layers');

@layer components.consumer {
  .root {
    display: flex;
  }
}
```

That stylesheet then registers Nave's seven layers before its own on every page whose stylesheets
Next.js links. The page described above has no such links. A CSS Module that opens with the
`@import` still keeps Nave's order there. A plain stylesheet that does can still lose it, so open a
plain one with the order statement itself, as the Pages Router example below writes it. Components
copied from `@navecss/base-ui`'s registry already open with the statement.

On the Pages Router, put the statement in an inline `<style>`, first in the `<Head>` of
`pages/_document`. There it comes before the stylesheets:

```tsx
// pages/_document.tsx
import { Html, Head, Main, NextScript } from 'next/document'

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <style>
          {
            '@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;'
          }
        </style>
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
```

The statement is the one `@navecss/core/layers` holds, and the two must stay identical.

`next build` with
[`withNave()`](https://github.com/navecss/navecss/tree/main/packages/prune#layer-order) checks
the order of each App Router route it can read and stops on a route that breaks it; its README
says what it does not check, `experimental.inlineCss` included. The PostCSS plugin does not check
the order.

This was measured on Next.js 16.2.0 and 16.5.1, on Turbopack and on webpack.

On the page with no stylesheet links, the browser kept the stylesheets in order on 16.2.0 and
16.2.12, and lost it on some loads on 16.3.0, 16.4.0, 16.5.1 and 16.5.3. Nave's order held on
every load measured with the statement the plugin writes, on 16.5.3, and in a CSS Module that opens
with the `@import`, on 16.5.1.

---

## Styling components

Nave gives you three ways to apply atomic utilities. Start with @nave directives.
Every built-in atom, with the declarations it applies, is listed in
[ATOMS.md](./ATOMS.md).

### Primary — @nave directives

Requires the Vite plugin or the PostCSS plugin. Everything stays in CSS files.

```css
/* button.module.css */
@layer components.consumer {
  .root {
    @nave interactive focusRing transition;
    background: var(--nave-color-action-primary);
    color: var(--nave-color-on-action-primary);
    padding: var(--nave-spacing-control-md) var(--nave-spacing-control-lg);
    border-radius: var(--nave-radius-control);
  }
}
```

Declarations are inlined at build time, and nothing of `@nave` is left at run time.
Pseudo-class rules (`:focus-visible` from `focusRing`), `@media` and `@container` blocks are
emitted as native CSS nesting inside your rule, each right after its own atom's declarations, so
they apply to every selector in a selector list. Native nesting is inside the browser floor under
[Requirements](#requirements), and [Order inside a rule](#order-inside-a-rule) says what wins when
your rule sets the same property.

#### Order inside a rule

`@nave a b;` expands where you write it, in the order CSS mixins will apply
`@apply --a; @apply --b;`: the declarations of `a`, then the pseudo-class,
`@media` and `@container` blocks of `a`, then the same for `b`. Whatever your rule
says after the directive comes after all of it. So of two declarations of one
property that both apply, the later one wins, unless the earlier one has the more
specific selector (an atom's pseudo-class block, such as the `:focus-visible` of
`focusRing`, does), as anywhere else in CSS.

```css
.panel {
  @nave flex hideDesktopUp;
  gap: var(--nave-spacing-content-md);
}
```

expands to:

```css
.panel {
  display: flex;
  @media (width >= 75em) {
    & {
      display: none;
    }
  }
  & {
    gap: var(--nave-spacing-content-md);
  }
}
```

A declaration that follows a nested block is written inside `& { }`, the wrapper
Nave already uses for a directive written after a nested rule. Under a selector
list, `&` matches with the specificity of the list's most specific selector, so a
wrapped declaration can win over a rule elsewhere that a bare one would lose to;
write it above the directive if that matters.

The order you write is the order that wins:

| You write                             | From 75em up     |
| ------------------------------------- | ---------------- |
| `@nave flex hideDesktopUp;`           | hidden           |
| `@nave hideDesktopUp flex;`           | shown, as flex   |
| `display: grid; @nave hideDesktopUp;` | hidden           |
| `@nave hideDesktopUp; display: grid;` | shown, as a grid |

Name a responsive or state atom after the atoms it adjusts, and write a declaration
that should give way to an atom's variants above the directive. A declaration or a
nested block below the directive is how you customize an atom inside your own rule.

The same order applies to the focus atoms. After `@nave focusRing;`, a later
`&:focus-visible { outline-color: var(--brand) }` recolours the ring, and a later
`&:focus { outline: none }` or `&:focus-visible { outline: none }` removes it,
which leaves the element with no focus indicator from `focusRing` under keyboard
focus. After `@nave srOnlyFocusable;`, a later `&:focus-visible { position: fixed }`
places the revealed element, and a later `clip-path: inset(50%)` in the same state
hides it again, so a skip link stays hidden when it has focus. To keep the atom's
result, write the block above the directive. The order warning below reports each
of these, and says so when the ring or the reveal is lost.

**The order warning.** Where something later in the rule overrides one of an atom's
pseudo-class, `@media` or `@container` blocks with a different value, the build
prints a warning at the later content. Where moving something lets the atom win
without a new warning, it says what to move, and it always shows how to mark the
directive if the later value is meant to win:

```text
src/panel.css:3:3: @nave: display: grid comes after "hideDesktopUp", so under @media (width >= 75em) display is grid, not none. To let "hideDesktopUp" win, move display: grid above the directive. If it is meant to win, mark the directive that names "hideDesktopUp": `@nave /* nave-allow-override: display */ hideDesktopUp;`
```

Where no move clears the warning, as when the later value comes from another atom's
block and moving either only turns the pair round, it prints only the marker. Write
the atom that should win last, and mark the directive the warning then names.

It never fails the build, and `onUnknown` does not change it. The Vite plugin prints
it through Vite's logger, the PostCSS plugin as a PostCSS warning (and with `console.warn` on
Next.js under Turbopack, which does not print PostCSS warnings), the Lightning CSS
adapter with `console.warn`, and `navecss-core expand` on standard error, without
changing its exit code. No option turns it off for the whole project.

A directive written inside a nested rule that applies to the same element, such as
`.card { & { @nave hideDesktopUp } display: flex; }`, is checked the same way: its atoms' blocks
are compared with what follows the directive inside that nested rule, and with what each
enclosing rule holds after the nested rule.

**Marking an override you mean.** Name the property in a comment inside the
directive:

```css
.panel {
  @nave /* nave-allow-override: display */ hideDesktopUp;
  display: grid;
}
```

The comment says that what comes after this directive's atoms (a later atom in it,
or your rule's own content) is meant to win for the properties it names. It
silences the warning for those properties on this directive and nothing else: an
override of another property, or of another directive's atoms, still warns. A
shorthand covers its longhands (`outline` covers `outline-color`). You can add a
reason after `--`: `/* nave-allow-override: display -- a grid on wide screens */`.
The head `nave-allow-override:` is matched in lower case only, as `eslint-disable`
is, so a comment that writes it in another case is not a marker: it allows nothing,
and the warning it was meant to silence still prints.
The comment never reaches your CSS. Only a comment inside the directive is read,
because some build steps remove the others before Nave sees the stylesheet (Vite
under `css.transformer: 'lightningcss'`, for one). A marker naming a property that
nothing overrides any more is reported, so remove it when you reorder. The Vite plugin under
`css.transformer: 'lightningcss'` does not report one, at any targets, because it cannot tell
whether Lightning CSS has already moved what follows the directive.

#### Output size

`@nave` copies an atom's declarations into every rule that uses it. That is the design: the directive is a build-time stand-in for native CSS mixins, whose `@apply` puts a mixin's declarations into the rule that applies it ([why](https://github.com/navecss/navecss/blob/main/docs/04-adr/0006-nave-directive-stands-in-for-css-mixins.md)). A browser that supports native mixins does that expansion itself, so such a stylesheet carries each mixin's body once, plus a short `@apply` where it is used; a build step has to write the copies out.

What the copies cost, in a model of a large app (10,000 component rules using a 25-atom design system and class names of about 20 characters, minified): about 70 percent of the raw CSS, 40 percent after gzip and 30 percent after brotli at level 11. Your app will differ, so measure your own bundle. What reduces it:

- **Compress CSS ahead of time with brotli at its highest level (11)**, instead of compressing on the fly at a lower one. In the model, level 11 sent 260 KB where level 5 sent 330 KB, which saves more than any way of removing the copies that was tried (below).
- **Split CSS by route**, so a page loads a shared part and its own rules rather than the whole app's. Split into one shared part and 40 routes, a page in the model loaded 65 KB at level 11, about a quarter, though all the parts together came to 348 KB, a third more than the single bundle.

What Nave does not do, and why:

- **It does not merge the copies into shared rules with combined selector lists.** In the model that saved 0.3 percent under brotli at level 11 and made gzip output 19 percent larger, because each selector then repeats once per atom, far apart. With 7-character class names the same merge saved 2 percent under gzip, 4 under brotli at level 11 and 12 under brotli at level 5, still less than level 11 saves over level 5. It also changed the computed style of 4 to 6 percent of the elements sampled: two atoms that set the same property stop resolving in the order you wrote them, and an atom's `@media` blocks move relative to your own declarations.
- **It does not turn your `@nave` atoms into shared classes for your markup to carry** (`cx()` does that for Nave's built-in atoms, where you choose it). That would move them into the `atomic` layer, below your component CSS, so your other rules and Nave's own component styles start beating them, and the class names it would add to your JavaScript and HTML cost about as much as the CSS it would remove under brotli, and about half as much under gzip.

The lasting fix is native CSS mixins. Once they ship in a browser and the specification settles, Nave adds a flag that writes `@mixin` and `@apply`, and once all three engines support them that becomes the default.

### In markup: `cx()`

CSS with `@nave` is what Nave recommends, because it keeps your markup clean. `cx()` is for a
small touch that does not deserve a rule of its own, and it is an easier way in if you are used to
Tailwind. It takes the same atoms, autocompleted and type-checked:

```tsx
import { cx } from '@navecss/core/cx'

;<p className={cx('fontSizeSm', 'colorContentSecondary')}>Updated today</p>
```

**When to move to CSS.** When the list gets long, when a second element needs the same list, or when
you need a hover state or a breakpoint, move the atoms to a CSS rule with `@nave`. The names stay
the same: [before and after](https://github.com/navecss/navecss#small-touches-with-cx).

**How atoms are named.** An atom that sets a token is usually named after the CSS property, then the
token without its family: `paddingContentMd` is `padding` with `--nave-spacing-content-md`, and
`colorContentSecondary` is `color` with `--nave-color-content-secondary`. Corner radius is the
exception: `rounded`, `roundedCard` and `roundedFull`. The rule helps you read a name and does not
create one: [ATOMS.md](./ATOMS.md) lists every atom.

**Two limits.**

- An atom in `cx()` loses to any component rule that sets the same property, yours and
  `@navecss/base-ui`'s included. It sits in the `atomic` layer, below both. To change a styled
  component, write a CSS rule.
- When two atoms set the same property, the order of Nave's stylesheet decides in `cx()`, not the
  order you write them. In `@nave`, the order you write decides. In both, what an atom sets for a
  state such as `:disabled` wins in that state, whatever the order.

The `Layout` steps do not shrink on a narrow screen. Where a large padding has to, write a CSS rule with `@nave` and a media query.

Atoms are visual utilities and carry no semantics of their own: a large, bold line is not a heading until its element is one. Nave [does not promise](https://github.com/navecss/navecss#what-nave-does-not-promise) that applying atoms produces an accessible interface.

**A property with no atom**, such as line height or letter spacing, goes in a CSS rule:
`line-height: var(--nave-line-height-tight)`. To give it a name of your own in `@nave`, register an
atom:

```ts
navePlugin({
  extend: {
    lineHeightTight: { declarations: { 'line-height': 'var(--nave-line-height-tight)' } },
  },
})
```

An atom of your own works in `@nave` only. `cx()` does not take it: see
[CONSUMER-ATOMS.md](./CONSUMER-ATOMS.md).

`cx()` works without a plugin, and the page then loads every atom.
With the Vite plugin, the build reads every `cx()` call to choose which atoms ship, and fails on one
whose atoms it cannot read, so a name chosen at run time goes through `cx.dynamic()`: see
[Which atoms the build ships](#which-atoms-the-build-ships).

Two channels, because they carry different things. `cx()` takes Nave's built-in
atoms and nothing else. Your own classes compose in the template literal, the
way your own declarations sit beside `@nave` in a rule body. `cx.raw()` is for a
class from outside any system Nave can see — a legacy global class, a
third-party widget's class — and it returns what you give it, untouched:

```tsx
;<div className={`${cx('interactive')} ${cx.raw('legacy-card')}`} />
```

**A conditional class goes in a call, not in a slot.** Both channels filter
falsy arguments, so `cx('interactive', isActive && 'focusRing')` and
`cx.raw(isActive && styles.active)` each drop the argument when the condition
is false. A template-literal slot does not: `${isActive && styles.active}`
interpolates the string `false`, and an undefined one interpolates `undefined`.

What that buys you, and what it does not:

- **An unknown name is a compile error**, in your own `tsc`, with nothing
  installed from us. That covers a typo (`cx('interactve')`), a name typed
  from the CSS side (`cx('sr-only')` — the atom is `srOnly`, and the class it
  _emits_ is `nave-sr-only`; neither spelling is the key), and any class that is
  not a Nave atom. **TypeScript only:
  a JavaScript consumer gets none of it.** For a build-level check that does not
  depend on types, use the Vite plugin, which by default fails the build on an
  unknown atom in a `cx()` call, or the `@nave` directive, whose build steps all
  fail on an unknown atom by default.
- **`cx.raw()` cannot shadow one of your classes.** It never consults the atom
  map, so `cx.raw('container')` is the literal `container`. Inside `cx()` an
  atom name still resolves to that atom's global class — `cx('container')` is
  `nave-container` — which is why the ordinary-sounding names (`container`,
  `hidden`, `grid`, `flex`, `block`, `border`, `rounded`, `transition`,
  `relative`, `absolute`, `gap`, `truncate`, `interactive`) belong on the
  `cx.raw()` side when you mean your own.
- **The rest of the `className` attribute is checked by
  [`@navecss/eslint-plugin`](https://github.com/navecss/navecss/tree/main/packages/eslint-plugin#readme).**
  A bare `'legacy-card'` sitting beside these calls is not seen by `tsc` or by
  `@nave`, so `cx.raw()` is a **declared** escape channel — install that plugin
  for an **enforced** one: it reports an undeclared literal class written in
  `className`, and requires a reason on a `cx.raw()` call that carries one, so
  a deliberate step outside the system stays a reasoned, countable call.

### Tokens only

For library authors or teams building on top of Radix UI or another headless library. On Base UI, [`@navecss/base-ui`](https://github.com/navecss/navecss/tree/main/packages/base-ui#readme) styles its components with these same tokens.
CSS custom properties are always available — no atomic layer required.

```css
.root {
  background: var(--nave-color-action-primary);
  border-radius: var(--nave-radius-control);
  transition-duration: var(--nave-motion-duration-base);
}
```

Every custom property Nave declares is in the stylesheet you already installed, at `@navecss/tokens/css`.

---

## Setting up `@nave`

On Vite, use the Vite plugin: it is the one route this package teaches for Vite, and for Astro,
which builds with Vite ([Astro](#astro) has its config). On
Next.js, use [`@navecss/prune`](https://github.com/navecss/navecss/tree/main/packages/prune#readme)
to ship only the atoms the build can read a use for, or the PostCSS plugin to keep every atom. On
webpack, or any other pipeline that runs PostCSS plugins, use the PostCSS plugin. A host
that runs Lightning CSS directly uses [the Lightning CSS adapter](#lightning-css-adapter-setup),
and a project with no bundler uses [`navecss-core expand`](#navecss-core-expand).

### Vite plugin setup

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { navePlugin } from '@navecss/core/vite'

export default defineConfig({
  // your existing options stay as they are; add navePlugin() to your existing plugins
  plugins: [navePlugin()],
})
```

`navePlugin()` takes the same `extend` and `onUnknown` options as the PostCSS plugin
([Options](#options)) and returns two Vite plugins in an array, which `plugins` takes as one entry.
It has no dependency and no peer. It expands `@nave` after Vite's own CSS step has run, so a stylesheet reached only
through `@import`, a Sass file (including a `@mixin` that holds a directive), a CSS Module, an
`?inline` or `?url` import, a Vue or Svelte style block and a `.css` inside `node_modules` are all
read as the CSS they compile to, in `vite build` and in the dev server, under either
`css.transformer`. A `?raw` import returns the file's text as it is. Astro has its own setup and
its own measured list: [Astro](#astro).

**It also chooses which atoms ship.** A `cx()` call in your code whose atoms the build cannot read,
such as `cx(variant)` with a prop, is an error in the dev server and fails `vite build`.
By default only the atoms Nave can read a use for are served, in the dev server as in the build. A `nave-*` class neither can see, such as one in a server template or in CMS text, or one a package listed in `keepFor` applies at run time, has no rule unless its atom is listed in `keep` or in a `keepFor` entry. Run your checks, keyboard, screen-reader and automated accessibility checks included, against a production build as well as in dev, because the two can still differ; [Which atoms the build ships](#which-atoms-the-build-ships) says what the build reads and where dev differs.

`build.cssTarget` is the browser floor, in Vite's terms, and `navePlugin()` sets
it when your config sets neither `build.cssTarget` nor `build.target`. Vite's own
default targets older browsers, and building for them gains you nothing, because
the output still needs the floor. It does cost you something: Vite rewrites
`light-dark()` in Nave's colours into an emulation that a `color-scheme` set from
script, or on part of the page, does not switch. The floor applies to all the CSS
the build writes, yours included: CSS of yours that Vite's default would lower
for older browsers, such as nesting it would flatten, is written for the floor
instead. A `build.cssTarget` or `build.target` you set yourself is used as you
wrote it, and the plugin then sets no `build.cssTarget`. Vite uses `build.target`
for CSS when `build.cssTarget` is unset, and a JavaScript target such as
`'es2020'`, or even `'es2024'`, is below the floor there: if yours is, set
`build.cssTarget` beside it, to the floor or above, `['chrome125', 'edge125', 'firefox128', 'safari18', 'ios18']`.
`vite build` warns when a CSS target is below the floor.

**Migrating from the PostCSS plugin.** Move `navePlugin()` from `css.postcss` or
`postcss.config.js` to `plugins`, importing it from `@navecss/core/vite`. Leaving both is
harmless, because whichever pass runs second finds no directive left. Moving also changes which
atoms ship: the PostCSS plugin ships every atom, and this one chooses them from the uses it can
read, in the dev server too, so after the move a `cx()` call it cannot read fails the build, and a
Nave class it cannot see has no rule unless its atom is listed in `keep`. The PostCSS plugin also
writes [the order statement](#the-order-statement-it-writes) into your stylesheets, and this one
does not, so import `@navecss/core/layers` first: `vite build` [checks the order](#layer-order).

**Under `css.transformer: 'lightningcss'`** the plugin also sets `css.lightningcss.targets` to the
floor when your config sets none, whatever your build target is, because `build.cssTarget` alone
still rewrites `light-dark()` under that transformer. With those targets at the floor or above, the
plugin expands exactly as it does under the default transformer. With a `css.lightningcss.targets`
of your own below the floor, Lightning CSS lowers CSS nesting before any plugin runs, and three
things change.
A directive written after a declaration that follows a nested rule can be moved ahead of that
declaration: in `.a { &:hover { color: red; } display: grid; @nave block; }`, `grid` wins with no
message, where the default transformer makes `block` win.
What a rule says after a directive becomes a rule of its own, after the directive's, so it
already resolves in the order [Order inside a rule](#order-inside-a-rule) describes, but no order
warning is printed for it: a later `&:focus { outline: none }` after `focusRing`, for one, removes
the ring there with no message.
A directive in a group rule nested in a
style rule (`.a { @media (...) { @nave flex; } }`) still fails the build, but the message no longer
names the `& { @nave ...; }` workaround, and its position is in the CSS as Lightning CSS rewrote
it, not in your file. The plugin also drops one message and only that one: Lightning CSS's
`Unknown at rule: @nave` warning, which Vite prints for every directive before any plugin runs.
It does so by wrapping the logger Vite resolved. Stated cost: that is a logger Vite owns, which is
your own object when you pass a `customLogger`. The filter matches case-insensitively, and an
escaped spelling (`@n\61ve`) may still warn. It fails open: if Vite changes its prefix or its
logging path the warnings come back and nothing is lost, and the end-of-build scan below catches
any directive that did survive. A warning about any other unknown at-rule is still printed.

**The end of every build is checked.** The plugin reads the CSS files the build wrote and fails the
build if a `@nave` directive is left in one, with the same lines
[`navecss-core check`](#navecss-core-check) prints, under the plugin name `nave`. There is no
option to turn it off: a directive in shipped CSS is never wanted, and `onUnknown: 'ignore'`
does not change it. Four places are not covered. The dev server serves no bundle, so there is no
scan in dev. CSS that ends inside a JavaScript string (`?inline`) is not a CSS file the build wrote,
so it is not scanned. Files under Vite's `public/` directory are copied as they are and are not
scanned. A CSS file another plugin adds after the scan has run is not scanned either: the scan runs
in a post-ordered `generateBundle`, so it misses a file emitted from a post-ordered
`generateBundle` in a plugin listed after `navePlugin()`, and anything a plugin writes in
`writeBundle`. List `navePlugin()` after plugins that emit CSS files; a file written in
`writeBundle` stays outside the scan wherever the plugin is listed.

**A change to your atoms re-runs the stylesheets that use them.** Pass `extend` as a path to a
module (resolved from Vite's project root, whose default export is the atoms object), and the
plugin declares the file to Vite: edit it, and the dev server serves the new value with no restart,
and `vite build --watch` rebuilds. An object written inline in your config is not a file Vite can
watch.

The supported Vite range is measured, not declared: the fixtures run on Vite 8.2.1 and on the
newest 8.x at the time of each release.

#### Layer order

`vite build` checks [the layer order](#setup) of every HTML page it writes. The plugin reads the
page's inline styles and stylesheets in the order the page loads them, and if one of them
registers a layer of Nave's before Nave's layers are registered, the build fails, naming the page,
the stylesheet and the layer. A layer of your own registered ahead of Nave's is allowed. A `@layer`
inside `@media` or `@supports`, or in a stylesheet linked with a `media` attribute, counts, because
the browser registers it whenever the condition holds. The build cannot know which conditions hold
where the page is viewed, so it counts such a layer even when its condition is false there, and
can fail a page whose order holds in the browser. The fix below clears that failure too.

To fix it, import `@navecss/core/layers` first in the entry the page loads, before anything that
brings a stylesheet. If the page links a stylesheet in its own HTML ahead of that entry, put Nave's
order statement in a `<style>` first in its `<head>` instead. Vite keeps that style ahead of the
stylesheets it links:

```html
<head>
  <style>
    @layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;
  </style>
  <!-- the rest of your head -->
</head>
```

The statement is the one `@navecss/core/layers` holds, and the two must stay identical.

Where a page loads a stylesheet the build cannot read before Nave's layers are registered, the
plugin cannot tell which layers it declares. The build reads the CSS files it writes and the files
in `public/`, and nothing from another site, so a `<link>` or an `@import` of another site's URL is
one such stylesheet, and so is a path at which the build finds no file, such as one your server
answers. It warns, naming the page and the URL, and the build goes on. With the `<style>` above as
the first element of `<head>`, the order holds whatever that stylesheet declares, and the build
checks the page again.

The usual case is an `@import` of another site's stylesheet, such as a font provider's, in CSS
that Vite bundles, and the `<style>` above is what fixes it. Vite moves such an `@import` to the
top of the stylesheet it bundles, above the order statement and above `@navecss/core/layers`.
Writing either of them above the `@import` does not help: Vite moves the `@import` back above
them, or, with Lightning CSS as its CSS transformer, refuses to build. Vite leaves an `@import` in
a file of `public/` or in a `<style>` of the page where it is, so there the order statement written
above it works too.

A page that registers some of Nave's layers and not all seven, such as one whose HTML loads only a
stylesheet of yours in `@layer components.consumer`, gets a warning naming it. If Nave's CSS
reaches that page later, from a script, the layers already registered stay below the ones it
adds, and the order inverts. Vite adds a lazily imported module's CSS after the entry's. Importing `@navecss/core/layers` first in the entry, or
the `<style>` above, makes the order hold and lets the build check the page. A page that registers
none of Nave's layers passes, and so does one that registers only the two token layers.

Three things are not checked: a build whose HTML pages Vite does not write, because the framework
writes them and decides their order ([Astro](#astro) is one, with its own recipe); CSS that a
page's scripts add after it loads, such as a lazily imported module's; and the dev server, which
writes no bundle.

The warnings above are the default, `uncheckedLayerOrder: 'warn'`. With
`navePlugin({ uncheckedLayerOrder: 'error' })`, every HTML page Vite writes is checked, or the
build fails: each page the build would warn about fails the build instead, with the warning's fix.
An inversion fails the build under both values, and a page that passes in silence still passes.
Under `'error'`, a client build that writes no HTML page fails too, since it would leave nothing
checked: a framework that writes its own HTML, such as [Astro](#astro), SvelteKit or Nuxt, and a
library build cannot use `'error'`, and under `'warn'` nothing checks their order. A server build
writes no HTML page by design and is not checked under either value. Neither value checks CSS
that a script adds to a page after it loads, an HTML page another plugin writes after the bundle,
such as a prerender step's, or the dev server. The option applies under `atomic: 'all'` as under
the default.

#### Which atoms the build ships

The Vite plugin also chooses which of Nave's atoms reach your stylesheet. It reads the `cx()` calls
in the code the build compiles, dependencies included, and ships the rules for the atoms those calls
name, for the atom of each Nave class written as text (`nave-grid` in `index.html` or in a string in
your code, say) and each Nave class a CSS Module composes from global (`composes: nave-flex from global`),
and for the atoms you list in `keep` and `keepFor`; `srOnlyFocusable` also ships whenever `srOnly`
does. The dev server serves the same atoms, from the code it has read. This is
what `navePlugin()` does with no options. On the CSS-first path, where `@nave` copies an atom's
declarations into your own rule, a project that never calls `cx()` and writes no Nave class ships no
rule from the atom layer.

In a build, the plugin also turns each `cx()` call it read into the class string the call returns, so
the map from atom names to classes does not ship: `cx('flex', 'grid')` becomes `"nave-flex nave-grid"`,
and `cx('flex', on && 'grid')` becomes `["nave-flex", on && "nave-grid"].filter(Boolean).join(" ")`,
with each argument evaluated once, in the order you wrote it. A direct `cx.raw()` call becomes the
same join, and a direct `cx.dynamic()` call a lookup in a map of the atoms in `keep` and `keepFor`.
The dev server keeps the run-time functions, which return the same strings. A bundle holds neither
the name map nor the atoms' declarations when every use of `cx` in it is one of those direct calls
and no module that imports `cx` calls `eval` directly. Two forms keep the map, since the build
cannot follow the alias: `const r = cx.raw` and `const { raw } = cx`. So does a package listed in
`keepFor` whose calls the build cannot read, because those calls stay calls to the run-time `cx()`.
A module that calls `eval` directly keeps its import of `cx`, and with it the map, whatever text it
runs (`eval('1')` too), because that text can read the module's names and the build cannot read the
text. An indirect call, `(0, eval)(text)` or `globalThis.eval(text)`, runs its text in the global
scope, where `cx` is not visible, and does not keep the import.

So that nothing is dropped on a guess, a `cx()` call whose atoms the build cannot read fails the
build. `vite build` reads every module first and fails once, at the end, with a report that lists
each such use with its file, and its line and column when the source maps lead back to them, then
says how to fix them:

```text
2 problems in 2 files: the build cannot tell which atoms these apply, and it ships only the atoms it can read.
src/Card.tsx:7:26: cx(variant): the argument is not a literal atom name.
src/List.tsx:12:26: cx is passed to map() as a value instead of being called.
Name the atoms at the call: a string literal, a const in the same file, or a condition choosing between them, as in cx(on ? 'flex' : 'grid').
To choose by a value, call cx() once per case and pick between the results: ({ row: cx('flex'), grid: cx('grid') })[variant].
If the name comes from data the build never sees, write cx.dynamic(name) and list every atom it can take in keep in navePlugin().
Call cx() where the classes are applied, with the atom names as its arguments: the build reads calls, not a cx that is assigned, passed or spread.
```

The dev server reports the problems in your own code one module at a time. It reads your
dependencies' `cx()` calls as well, so their atoms are served in dev as in the build, but their
problems show in `vite build` only: in dev, Vite pre-bundles dependencies into files that can mix
several packages, so a problem there cannot be traced to one package. To read those calls, the
plugin keeps `@navecss/core` itself out of Vite's dependency pre-bundling (`optimizeDeps.exclude`),
so in dev the browser loads it as a few separate modules.

A stylesheet you import with `?inline` or `?raw` becomes text in your JavaScript, which the plugin
does not filter: if it holds Nave's atom layer, every atom in that layer ships, and `vite build`
warns, naming the file. Import it without the query to have the layer filtered.

**What the build can read.** An argument whose possible values the build can list: a string
literal; `null`, `undefined`, `false` or `''`; a condition choosing between those
(`on && 'flex'`, `on ? 'flex' : 'grid'`, `a || b`, `a ?? b`); or a variable in the same file
bound to one of them and never assigned again, such as a `const`. A prop, a parameter, a variable
that is assigned again, an import from another file, an array element, an object property and a
spread are not, and `cx` itself must be called, never passed on (`list.map(cx)` fails). Types do
not count: a value typed `AtomName` is still a value the build cannot list, and a cast is gone
before the build reads the call. A string holding two names (`cx('flex gap')`) fails too: pass
each name as its own argument.

To choose by a value, such as a `variant` prop, call `cx()` once per case and pick between the
results:

```tsx
import { cx } from '@navecss/core/cx'

const layouts = { row: cx('flex'), grid: cx('grid') }

export function List({ variant }: { variant: keyof typeof layouts }) {
  return <ul className={layouts[variant]} />
}
```

**Names chosen at run time.** When a name is known only at run time, because it comes from data,
pass it to `cx.dynamic()` and list every atom it can take in `keep`:

```tsx
// vite.config.ts
import { defineConfig } from 'vite'
import { navePlugin } from '@navecss/core/vite'

export default defineConfig({
  plugins: [navePlugin({ keep: ['flex', 'grid'] })],
})

// Block.tsx, whose layout comes from your CMS
import { cx, type AtomName } from '@navecss/core/cx'

export const Block = ({ layout }: { layout: AtomName }) => <div className={cx.dynamic(layout)} />
```

`cx.dynamic()` takes one name. A name listed in `keep` (or in a `keepFor` list) gets its atom's
class, in dev and in the build; any other value gets none (`''`), and in dev the console names any
name it gave no class and says why. Every atom in `keep` ships, used or not. A `cx.dynamic()` call
in your code with `keep` empty is an error, in the dev server as in `vite build`, since every such
call would apply nothing. The plugin hands `cx.dynamic()` the atoms of `keep` and `keepFor` as static data, and
adds `@navecss/core` to every server environment's `resolve.noExternal`, so `cx.dynamic()` in a
server build reads them too.

**Code you import.** A module that re-exports `cx`, such as a design system's `index.ts` holding
`export { cx } from '@navecss/core/cx'`, is a build error until you list it in `cxModules`. The
build then reads a file that imports `cx` from it as if that file imported `cx` from
`@navecss/core/cx`. It follows a listed module one step: the listed module must re-export Nave's
`cx` from `@navecss/core/cx` itself, under the name `cx`. Write an entry as a path from Vite's
`root`, an alias your config defines, or a package name, which is how you list a published package
that re-exports `cx`. An import of a listed module through a spelling the build does not recognise
fails `vite build`, which names the file and says what to write instead.

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { navePlugin } from '@navecss/core/vite'

export default defineConfig({
  plugins: [navePlugin({ cxModules: ['./src/ui/index.ts'] })],
})
```

`@navecss/eslint-plugin` has a `cxModules` setting with the same name and the same entries, so one
list can serve both, with two differences. The lint reads a relative entry from the directory it
runs in, and the build from Vite's `root`: where those differ, as in a monorepo, write the entries
as aliases or package names. And the lint resolves an import as Node's `require()` does, where the
build uses Vite's resolver: the build recognises spellings the lint cannot resolve, such as an alias
set only in your Vite config, and where the lint cannot resolve a `#` import it matches a `#` entry
written the same way, which the build never does.

A dependency whose `cx()` calls the build cannot read fails the build with the package named,
because its code is not yours to change. List the package in `keepFor`, under its name, with the
atoms its calls can produce, which its documentation should give you:

```ts
// vite.config.ts
import { defineConfig } from 'vite'
import { navePlugin } from '@navecss/core/vite'

export default defineConfig({
  plugins: [navePlugin({ keepFor: { '@acme/ui': ['flex', 'inlineFlex', 'itemsCenter'] } })],
})
```

Those atoms ship as if they were in `keep`, beside the atoms of the package's calls the build does
read. The calls it cannot read are not changed: one that produces any other atom still puts that
atom's class on the element, and the class has no rule, in dev as in the build, unless the atom
ships for another reason. An empty list, `keepFor: { '@acme/ui': [] }`, says that the calls the
build cannot read produce no atom. A `cx.dynamic()` call in the package needs its atoms in the
list: with an empty list, or none, it fails the build. Each client build records, in the
`nave-used-atoms.json` file described below, the atoms it read from each listed package's calls,
where the calls it could not read are, and any `keepFor` key that names no package the build read.

`keepFor` stands in for the package's own calls, never for a call your code makes, so six problems
in a listed package still fail the build. A module of the package that re-exports `cx` under the
name `cx` still fails when a file of yours imports `cx` from that module itself, in an `import` or
`export ... from` statement, or a dependency that does more than re-export it imports it from there,
and the report gives the `cxModules` entry that lets the build read those calls. Through a module
that only re-exports it, such as the package's own entry file or another package, a listed module
would be two steps away, so there the report names each file of yours that takes it: import `cx`
from `@navecss/core/cx` there instead. A CommonJS module that forwards it with
`module.exports = require(...)` or `exports.cn = require(...).cn`, or with what TypeScript emits for
`export { cn } from` and `export * from` when it compiles to CommonJS, counts as one that only
re-exports it. A module that gives `cx` out under another name, as a default
or inside a namespace, or by assigning it first (`export const cn = cx`), still fails when your code
takes that export, and the report names each file of yours that does: import `cx` from
`@navecss/core/cx` there instead. A module of the package that uses `cx` where the build cannot
follow it to an export, such as `obj.cn = cx`, `memo(cx)` or `{ cn: cx }`, or that requires
`@navecss/core/cx` (by `require()`, `import x = require()` or `createRequire()`) and uses it other
than as calls, or that takes a module
holding a `cx` export in a way the build reads neither as calls only nor as a forward,
such as the CommonJS that Babel, esbuild or Rollup write for `export * from`, fails whenever it is
part of the build, whatever your code takes from the package, because the build cannot tell whether
a call of yours goes through it. The report names the file and the form. TypeScript's CommonJS
output for `export { cx as cn } from '@navecss/core/cx'` is one such require: it hands `cx` out
through a getter. The fix is the package's,
in a release of it or a patched copy: export `cx` by name from an ES module. Until then, ship every
atom (below). And a module of the package
that you list in `cxModules` but that does not re-export Nave's `cx` under that name still fails:
remove it from `cxModules`.

The other two fail on a take the build does not read through. Each fails whenever it is part of
the build, whatever your code takes from the package, because the build cannot tell whether what
the package hands on is Nave's `cx`, and no `keepFor` or `cxModules` entry clears it. One takes `cx`
through any specifier other than `@navecss/core/cx` that resolves to Nave's file, such as a `#cx`
subpath import or an alias, and hands it on: `export { cx as cn } from '#cx'`,
`export * from '#cx'`, or the `cx` it takes stored, exported or passed on. The fix is to take `cx`
from `@navecss/core/cx` itself, which the build reads, and the rules above then apply. The other
requires a JavaScript file of the package's own through `createRequire()` and hands on what it
returns (exports it, stores it or passes it on), and the build does not read the file
`createRequire()` reaches. The fix is to `import` that file, and the rules above then apply. Where
the package only calls `cx` on what either take returns (`m.cx(...)`), or calls functions it takes
out of it by name (`const { cn } = ...`, then `cn(...)`), those are the package's own calls, which
`keepFor` stands in for, and the build passes. Calling what a take returns itself, even through a
name (`const cn = ...`, then `cn(...)`), or calling a member other than `cx` on it (`m.cn(...)`,
which gets the module as `this`), counts as handing it on. Both fixes are the package's, in a
release of it or a patched copy; until then, ship every atom (below).

A package inside your own workspace is your code, not a dependency: Vite resolves it by its real
path, outside `node_modules`, so its calls are reported as yours, in the dev server too, and
`keepFor` does not cover it.

A module of yours, or of a dependency not listed in `keepFor`, that takes a JavaScript module of
your project or of a package that uses Nave through `createRequire()` fails `vite build`, a server
build included: `createRequire(import.meta.url)('@acme/ui/cn.js')`, say, or
`createRequire(import.meta.url)('./legacy.cjs')`. Vite leaves a module required that way out of
the module graph, so the plugin cannot read the `cx()` calls and Nave classes in it, and their
atoms would not ship. The take is judged by the package the file belongs to, not by what the file
holds, so a module with no `cx()` call fails the same way. A package uses Nave when `keepFor` lists
it, or when its `package.json` lists `@navecss/core`, or another package that uses Nave, in
`dependencies`, `peerDependencies` or `optionalDependencies`; Nave's own `@navecss/` packages do
not count. A file outside `node_modules`, such as one of yours or a workspace package's, belongs to
the nearest `package.json` above it that has a name, or else to your project's own, and your
project's own package always uses Nave. A `package.json` with no name on the way up that lists a
package in one of those three fields is judged the same way, and the take fails when it uses Nave,
whatever the file's package is. A take of a `.json` or `.node` file, of a Node built-in or of a
package that does not use Nave still builds, as does `require.resolve()`. The report names each
module and the specifiers it requires that way, after the build's other problems. Import the
specifier instead, so the build reads what it names; where the requiring module is not yours to
change, or the specifier does not load through `import`, ship every atom (below).

**What the build cannot see.**

A class the build does not read (in a server template or CMS text, assembled where the build cannot see it, or applied at run time by a package listed in `keepFor`) has no rule in the production stylesheet unless its atom is listed in `keep` or in a `keepFor` entry (`nave-sr-only-focusable` also has its rule whenever `nave-sr-only` has one). An element carrying such a class renders as if the class were absent: a `nave-sr-only` or `nave-sr-only-focusable` element is shown, a `nave-hidden` or `nave-hide-*` element is displayed, and a `nave-focus-ring` element falls back to the browser's default focus indicator. A `nave-hidden` or `nave-hide-*` element that other styles also keep out of sight (moved off-screen, made transparent or clipped) stays out of sight but can take keyboard focus and is exposed to screen readers. The dev server serves the atoms the build would ship, chosen from the code it has read, so a class the build does not read has no rule in dev either. The dev server can still keep a rule the build drops, for code it read and the build does not (such as a module the page stopped importing while the dev server ran), and lack one the build keeps, for a class rendered only on a server that runs outside the dev server's process, so a page can still look and behave differently in dev than in the build. Before you ship, run your checks, keyboard, screen-reader and automated accessibility checks included, against the production build: `vite build` then `vite preview` for a client-rendered app, or your production server for a server-rendered one.

A class your code takes at run time from `@navecss/core/atoms` (`atomClassMap[variant]`,
`toClassName('grid')`) is one the build does not read: it neither reads nor refuses it, so list its
atom in `keep`.

A package listed in `keepFor` can give `cx` to your code without the build failing if it redefines
or adds a method on `Function.prototype` or `Object.prototype`, or declares its own function under
one of the names compilers reserve for their interop helpers, such as `__importStar`: the build
cannot see either.

If your pages are rendered outside the build, by a backend that serves its own templates and uses
Vite for its assets only, the build reads none of their classes. While `keep` is empty, the plugin
warns when it has read no HTML page, no server render and no use of Nave at all: no `cx()` call, no
Nave class and no `@nave` directive. A backend whose scripts call `cx()`, or whose CSS uses `@nave`,
gets no warning, and the classes in its templates have no rule all the same. List the atoms your
templates use in `keep`, or, if they are many, ship every atom (below).

The PostCSS plugin and the Lightning CSS adapter read no `cx()` call and leave every atom in the
layer, on Next.js and webpack alike; so does a page with no bundler, which links the standalone
stylesheet. On Next.js,
[`@navecss/prune`](https://github.com/navecss/navecss/tree/main/packages/prune#readme) ships only
the atoms its build can read a use for.

A server build leaves packages in `node_modules` external by default, so it does not read their
code. For such a package that depends on `@navecss/core`, the build warns, naming it, unless it is
listed in `keepFor`. A listed package is still checked where a server file of yours imports from it:
taking a `cx` export the client build found in that module fails the build (with two commands, the
next client build) with the report the client would give, and where the build cannot tell what your
file takes, because no environment read the file the server loads or your file reaches the package
in a way the build cannot read (a `require()`, say, or a `#` import), it warns, naming your file and
the module. On the server, its `cx.dynamic()` calls also map through every atom rather than through
`keep`, so the class such a call renders can be an atom outside the set the build ships, its emitted
set. Where the build ships no rule for that atom, the element renders as if the class were absent;
where another use put that atom in the emitted set, the server-rendered element carries the atom's
styling, and can keep it after the page hydrates: React, for one, does not guarantee to correct an
attribute that differs between the server's markup and the client's render. Add such a package to
`ssr.noExternal` in your Vite config: the build then reads it, and its `cx.dynamic()` calls on the
server read `keep` too. Listing it in `keepFor` instead stops that warning and ships its listed
atoms, but its `cx.dynamic()` calls on the server still map through every atom, and your server
files that import from it are still checked as above.

If you build the client and the server in two commands, build the server first: `vite build --ssr`,
then `vite build`. The two share a file in Vite's cache directory, so the client build also ships
the atoms the server build read. The client build also checks what each server build recorded there
of your server files' imports from packages listed in `keepFor`, so after you change server code,
build the server again before the client. A record whose server file no longer exists is dropped;
one from a server build you no longer run stays until you delete `nave-used-server-takes.json` from
Vite's cache directory and run each server build you do. Built the other way round, a server atom
the client's CSS lacks fails the server build, which records the atom for the next client build, and
the report says how to clear it. A server build that finds the client's list already used cannot
check the CSS, so it warns instead, naming each atom the last client build did not ship, and records
them the same way.

That file is `nave-used-atoms.json` in Vite's cache directory (`node_modules/.vite/` unless you set
`cacheDir`). Each `vite build` writes its atoms there, sorted, as the `emitted` list; after a client
build, that list is the set of atoms its CSS holds, so you can diff it between builds.

**Shipping every atom.** `navePlugin({ atomic: 'all' })` reads no `cx()` call and ships every atom,
as the PostCSS plugin does. It suits a project whose Nave classes are mostly written where no build
reads them, such as a backend's own templates or HTML from a CMS, where listing them in `keep` is
not practical. It gives up what this section describes: no `cx()` call is read, checked or turned
into its class string, so the name map ships, a name that is no atom passes through `cx()` as text,
as it does without the plugin, and `cx.dynamic()` maps through every atom. The dev server serves
every atom too, the plugin sets neither
`optimizeDeps.exclude` nor `resolve.noExternal`, no build writes `nave-used-atoms.json`, and
`keep`, `keepFor` and `cxModules` are still checked for well-formed values and otherwise do nothing.
It is also the way out that the plugin's own check names when a build's atom layer does not hold
exactly the atoms the build chose: removing the others relies on a part of Vite's CSS step that is
not a public Vite API, measured on Vite 8.2.1 and the newest 8.x at the time of each release, and on
a Vite where it does not take, every build fails that check until the plugin supports that version.

**If you publish components that call `cx()`.** Your users' builds read your published code. Write
every name your components choose at run time through `cx.dynamic()`, and every other call so the
build can read it. Then export the atoms those calls can take, so a user lists them in one line that
moves with your version:

```ts
// in your package, published as @acme/ui/nave-atoms
import type { AtomName } from '@navecss/core/cx'

export const naveAtoms = ['flex', 'grid', 'itemsCenter'] as const satisfies readonly AtomName[]

// in your user's vite.config.ts
// import { naveAtoms } from '@acme/ui/nave-atoms'
// navePlugin({ keepFor: { '@acme/ui': naveAtoms } })
```

A user whose app sits in the same repository as your package, as a workspace package, passes the
list to `keep` instead (`navePlugin({ keep: naveAtoms })`): the build reads a workspace package as
their own code, and `keepFor` does not reach it.

List every atom your components can apply at run time, `focusRing`, `srOnly`, `srOnlyFocusable`, `hidden` and the `hide*` atoms included where you use them: a consumer passes them to `keepFor` under your package's name, and one left out renders as if the class were absent in their production build.

#### Astro

Astro builds with Vite, so the Vite plugin is the route there too. Add it under `vite` in your
Astro config, which is where Astro takes Vite plugins. Astro sets Vite's `build.target` itself
(`'esnext'`, which keeps Nave's colours), so the plugin sets no `build.cssTarget` there. A CSS
target of your own goes under `vite` as well, as `vite.build.cssTarget`: Astro's own `build` has no
`cssTarget`, and drops one written there without an error.

```js
// astro.config.mjs
import { defineConfig } from 'astro/config'
import { navePlugin } from '@navecss/core/vite'

export default defineConfig({
  vite: {
    plugins: [navePlugin()],
  },
})
```

The build chooses which atoms ship, so run your checks, keyboard, screen-reader and automated
accessibility checks included, against a production build as well as in dev: `astro build`, then
`astro preview` or however you serve production.

Put Nave's order statement first in the `<head>` of every layout, as an inline style, ahead of
anything that can bring a style, `<ClientRouter />` included:

```astro
---
// src/layouts/Layout.astro
import '../styles/app.css'
---
<html lang="en">
  <head>
    <style is:inline>@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;</style>
    <meta charset="utf-8" />
    <!-- the rest of your head, <ClientRouter /> included -->
  </head>
  <body><slot /></body>
</html>
```

Astro can place a page's or a component's own style ahead of your layout's stylesheet, and with
`<ClientRouter />` it does so whatever the page imports first. A `@layer` in that style then fixes
its layer's place before Nave's order statement does, and the order inverts with no error. Astro
leaves an `is:inline` style where you write it, so this one is the first `@layer` the page sees.
`astro dev` does not show the inversion a build makes, so check the order in a build. The plugin's
layer order check does not read Astro's pages, because Vite's bundle holds none of them, so a build
with an inverted page still passes. The statement
is the one `@navecss/core/layers` holds, and the two must stay identical. Write the rules of a
`<style>` block inside `@layer components.consumer`, as for any CSS of yours: Astro leaves them
outside every layer otherwise, where they beat all of them.

The build chooses atoms as [Which atoms the build ships](#which-atoms-the-build-ships) says, with
three things particular to Astro. Astro writes its CSS in its server build, before the browser's
build runs, so an atom named only by code the browser runs, such as a `client:only` component or a
`<script>` in an `.astro` file, fails the build: list it in `keep`. A dependency the server build
leaves external is read just as late: add it to `resolve.noExternal` under `vite`, which reaches
every environment Astro builds, where `ssr.noExternal` does not. And in `output: 'server'` with
prerendered pages, the stylesheet the on-demand pages share ships every atom.

Both end-of-build checks, the `@nave` scan and the check that the atom layer holds exactly the atoms
the build chose, also read the stylesheets Astro writes into the page instead of as files (those
under 4 kB, by default). The file a message names for one of those is the name the stylesheet had
before Astro inlined it, so no file of that name is in `dist`. In an `.astro` file, the line of a
`@nave` error counts from the start of the `<style>` block that holds it, not from the top of the
file, and its column can differ from your file's, because Astro rewrites the block's whitespace.

In `astro dev`, the first paint holds the stylesheet with every atom in it and `@nave` already
expanded, until the page's scripts load; after that the dev server serves what the build would, as
far as it has read. The build is unaffected. As on any Vite project, run your checks, keyboard,
screen-reader and automated accessibility checks included, against a production build as well as in
dev: `astro build`, then `astro preview` or however you serve production.

A fixture measures this on Astro 7.5.3, with Vite 8.4.6 underneath: `@nave` expanded in `.css`
files and in `<style>` and `<style is:global>` blocks, and `cx()` read in frontmatter, in templates
and in React islands, in `astro build` for a static site and for `output: 'server'`, and in
`astro dev`. Islands in Vue, Svelte or Solid were not measured.

### PostCSS plugin setup

For Next.js, webpack under `postcss-loader`, and any other pipeline that runs PostCSS plugins.

Add it to your PostCSS config:

```js
// postcss.config.js
import { navePlugin } from '@navecss/core/postcss'

export default {
  plugins: [navePlugin()],
}
```

A CommonJS config works too. Name it `postcss.config.cjs`, or keep `.js` in a project
without `"type": "module"`:

```js
// postcss.config.cjs
module.exports = {
  plugins: [require('@navecss/core/postcss')()],
}
```

`postcss` is an optional peer dependency.
If you are using only `cx()` or tokens, you do not need to install it.

#### Next.js

To ship only the atoms the build can read a use for, use
[`@navecss/prune`](https://github.com/navecss/navecss/tree/main/packages/prune#readme) in place of
this plugin. The setup below keeps every atom.

Keep Nave's layer order as [Layer order on Next.js](#layer-order-on-nextjs) says. This plugin does
not check it; `withNave()` from `@navecss/prune` does.

Next.js reads a PostCSS plugin by its package name, so give it the name as a key and do not
call `navePlugin()`:

```js
// postcss.config.mjs
export default {
  plugins: { '@navecss/core/postcss': {} },
}
```

If the file already lists `'@tailwindcss/postcss'`, put Nave's plugin above it:
[Tailwind CSS 4](#tailwind-css-4).

The `navePlugin()` form above fails on Next.js's webpack pipeline with
`An unknown PostCSS plugin was provided`: that is Next 15's default and `next build --webpack`
on Next 16. Next 16's default, Turbopack, accepts either form.

Next.js also needs your browser floor, in `package.json`:

```json
{
  "browserslist": ["chrome 125", "edge 125", "firefox 128", "safari 18", "ios_saf 18"]
}
```

Without it, Turbopack compiles for older browsers and rewrites every `light-dark()` in your CSS,
Nave's colours included, into `--lightningcss-light` and `--lightningcss-dark` variables. Spell
the floor out as above: Next 15 rejects the shorter `baseline 2024` with `Unknown browser baseline`.

**Where Nave's warnings show.** With webpack (`next build --webpack`), `next build` prints them under `Compiled with warnings`, once for each compilation that reads the stylesheet, so a CSS Module imported from a Server Component can show the same warning twice; `next dev --webpack` may not print a global stylesheet's, so read them from `next build`. Turbopack does not print PostCSS warnings, so under Turbopack the plugin prints them itself on standard error, with the file, line and column, in `next build` and `next dev` alike. Neither bundler shows them in the browser console or Next's error overlay.
A problem that [`onUnknown`](#options) covers is a warning only under `'warn'`; under the
default, `'error'`, it fails the build on either bundler. Where the warnings show was measured
on Next 16.4.1, not on Next 15.

**If your Vite config sets `css.transformer: 'lightningcss'`, this plugin never
runs.** That option replaces Vite's CSS pipeline with Lightning CSS, which does
not run PostCSS plugins at all: the build stays green, `@nave` reaches the
browser as an unknown at-rule, and the browser drops it, so the rule renders
with none of the declarations its atoms were going to give it. On Vite, use
[the Vite plugin](#vite-plugin-setup), which runs under that option; to stay on this plugin,
leave the default transformer in place. A host that runs Lightning CSS directly, not through
Vite, uses [the Lightning CSS adapter](#lightning-css-adapter-setup). Add
[`navecss-core check`](#navecss-core-check) to your build script as well, and a
build that skips the plugin this way fails instead of shipping.

#### The order statement it writes

The plugin also writes Nave's order statement, the one `@navecss/core/layers` holds, into each
stylesheet that declares one of Nave's layers. The browser fixes a layer's place the first time the
page names it ([Setup](#setup)), so with the statement in each of them, Nave's order holds
whichever loads first. The plugin changes nothing else there, prints nothing about it, and has no
option for it.

- **Which stylesheets.** One with an `@layer` rule that names one of the seven layers, the bare
  `tokens` or `components`, or a layer inside one of these, such as `components.consumer.card`. The
  rule counts inside `@media`, `@supports`, `@container` or a style rule too, and not inside a
  layer of another name. In a style rule it needs a block: browsers drop `@layer overrides;` there.
  Every other stylesheet gets none.
- **Where.** Just before the first such rule, or before the outermost rule around it. Your
  `@import`s stay first, and a layer of your own declared above the statement stays ahead of
  Nave's. One first named inside that outermost rule comes after Nave's, in a list too: with
  `@media print { @layer vendor, components.consumer; }`, `vendor` comes after `overrides`. Declare
  it above the outermost rule, or write the whole order as shown below.
- **If that rule is a list with no rule around it,** your own top-level layers in it keep their
  place among Nave's. Ahead of `@layer reset, vendor, atomic;` it writes
  `@layer tokens.defaults, tokens.presets, reset, vendor, atomic, components.nave, components.consumer, overrides;`.
  A layer of yours directly inside `tokens` or `components`, such as `components.card`, comes after
  Nave's own there. A list that by itself puts all seven in Nave's order gets nothing, whatever else
  it names. Nave's own stylesheets, and the components copied from `@navecss/base-ui`'s registry,
  open with one.

To put a layer of your own between Nave's, write that whole list yourself, in a stylesheet that
holds nothing else, and import it before everything, `@navecss/core/layers` included:

```css
/* order.css */
@layer tokens.defaults, tokens.presets, reset, vendor, atomic, components.nave, components.consumer, overrides;
```

A `vendor` the page names only after Nave's order, in a later rule or a later stylesheet, comes
after `overrides`. On a Next.js page [with no stylesheet links](#layer-order-on-nextjs), where any
stylesheet can load first, Nave's order holds and the place of `vendor` can change.

Four things are left to you:

- **`@import './x.css' layer(overrides);`** does not count as declaring the layer, because a
  bundler can move the imported rules ahead of a statement written above it. Import the file without
  `layer()`, and put its rules in an `@layer overrides { … }` block in the file itself. On Next.js
  16.5.1, webpack loses the rules of an `@import` written with `layer()`, with this plugin or
  without it.
- **An `@import` of another site's stylesheet** can bring layers in ahead of the statement. Keep it
  out of your CSS, as [Setup](#setup) says.
- **Layers another PostCSS plugin writes** count only if that plugin runs first: see
  [Plugin order](#plugin-order).
- **A stylesheet this plugin does not process** gets no statement: a file in `public/`, for one,
  and all your CSS under the Vite plugin, the Lightning CSS adapter or `navecss-core expand`. For
  those, keep `@navecss/core/layers` first, as [Setup](#setup) says.

#### Plugin order

Put `navePlugin()` after a plugin that writes `@layer` rules, so that it can read them, and before
Tailwind CSS 4's `@tailwindcss/postcss`: see [Tailwind CSS 4](#tailwind-css-4).

Put it before any autoprefixing or syntax-down-levelling plugin (`autoprefixer`,
`postcss-preset-env`, and the like). `navePlugin()` resolves `@nave` directives into literal
declarations; a prefixer ordered before it only ever sees the unexpanded directive, so it has
nothing of Nave's to add a prefix to. Nave's own atoms already ship the vendor-prefixed
properties their declarations need (`interactive`'s `-webkit-user-select` alongside
`user-select`, for one), so this is only a concern for your own CSS sharing the same pipeline.

#### Tailwind CSS 4

List Nave's plugin before Tailwind's:

```js
// postcss.config.mjs
export default {
  plugins: {
    '@navecss/core/postcss': {},
    '@tailwindcss/postcss': {},
  },
}
```

Open the stylesheet that imports Tailwind with the whole layer order:

```css
/* app/globals.css */
@layer theme, base, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, utilities, overrides;
@import 'tailwindcss';
```

Import it first in your root layout, ahead of every other stylesheet, and `@navecss/core` after it:

```tsx
// app/layout.tsx
import './globals.css'
import '@navecss/core'
```

Import `@navecss/core` from your code, as here, and not from Tailwind's stylesheet, where Nave's
tokens, reset and atoms can be lost.

`@nave` then also works in the stylesheets Tailwind compiles: `globals.css`, and any that uses
`@apply` or `@reference`. There are three exceptions:

- **A file that Tailwind's stylesheet `@import`s.** Tailwind reads the file itself and removes each
  `@nave` in it, and neither the build nor [`navecss-core check`](#navecss-core-check) says so.
  Import the file from your code instead.
- **A rule that also holds another PostCSS plugin's at-rule,** such as a mixin, or a `@nave`
  directly inside such an at-rule. In a stylesheet Tailwind compiles, give the `@nave` a rule of its
  own.
- **An atom name that another PostCSS plugin fills in,** such as `@nave $name`. In a stylesheet
  Tailwind compiles, write the atom's name itself.

If Tailwind is listed first, or in the second or third case above, Tailwind removes a `@nave` before
Nave can expand it. That is a problem under [`onUnknown`](#options): by default the build stops, and
the message gives the line and what to change. If you set `'warn'` and build with webpack, delete the
`.next` folder after you correct the order. Otherwise webpack can reuse an old stylesheet: its styles
stay missing, and the warning is gone.

Tailwind's `theme`, `base` and `utilities` stay before `overrides` only when `globals.css` loads
first. If a stylesheet that names a Nave layer loads before it, all three come after `overrides`,
and Tailwind's base styles and utilities then beat Nave's styles and yours. On a Next.js page
[with no stylesheet links](#layer-order-on-nextjs) the order of loading is not fixed, so this can
happen there.

The setup was built with Tailwind CSS 4.3.5 on Next.js 16.5.3's App Router, with Turbopack and with
webpack. `@tailwindcss/vite` beside Nave's Vite plugin was not tried.

### Lightning CSS adapter setup

For a host that runs Lightning CSS directly: your own script, or a tool that calls its
`transform()` or `bundleAsync()`. It is not the route for Vite: on Vite, use
[the Vite plugin](#vite-plugin-setup), which also runs under `css.transformer: 'lightningcss'`.

```js
import { readFile } from 'node:fs/promises'
import { bundleAsync, transform } from 'lightningcss'
import { navePlugin } from '@navecss/core/lightningcss'

const nave = navePlugin()

// One file, through transform(): expand it first, then pass the code and the map on.
const { code, map } = nave.expand(await readFile('src/app.css'), 'src/app.css')
const result = transform({ filename: 'src/app.css', code, inputSourceMap: map, sourceMap: true })

// An entry file and everything it @imports, through bundleAsync().
const bundled = await bundleAsync({ filename: 'src/app.css', resolver: nave.resolver })
```

The adapter expands the text before Lightning CSS reads it, so Lightning CSS never sees a
directive: no `Unknown at rule` warning, no Lightning CSS parse error on a malformed directive, and
Nave's own messages, with the file's path and the line and column of each problem.
`expand(code, filename)` takes the text or its bytes and returns `{ code, map }`, the code as bytes
and the map as a string, ready for `transform()`'s `code` and `inputSourceMap`. `resolver.read` reads each file
`bundleAsync()` asks for and returns its expanded text, so a file reached through `@import` is
covered too. It takes `extend` (an object of your own atoms) and `onUnknown` as the other plugins
do ([Options](#options)); under `'warn'` it prints each problem with `console.warn`, and prints
the [order warning](#order-inside-a-rule) the same way under every `onUnknown`.

The adapter imports nothing from `lightningcss`, types included, and declares no peer: you bring
your own copy. The supported range is documented, not declared: `lightningcss` 1.24.1 and later.
Earlier releases can drop the message of an error a resolver throws during `bundleAsync()`, so a
malformed directive can fail a build with an empty error instead of Nave's message. The nested rules
the adapter writes also need CSS nesting, on by default only from 1.22 (1.20 and 1.21 cannot parse
them). The fixtures run on 1.24.1 and on the newest release at the time of each release of this
package. One cost, on the `bundleAsync()` path: `read` returns a string and no source
map, so Nave's insertions are not in the output map there. The inserted text adds no line breaks,
so line numbers hold. On the `transform()` path the map is chained through `inputSourceMap`.

### Options

```ts
navePlugin({
  // 'error' (default) — throw, failing the build
  // 'warn'            — log and skip
  // 'ignore'          — silently skip
  onUnknown: 'error',
})
```

Under `'error'`, every problem this option covers in one stylesheet is reported
in one error, positioned at the first: its message, then
`N more in this stylesheet:` and one `line:column:` line for each of the
others. When the others do not all sit where the first does (in its file,
located the same way), each of them names its file as well
(`file:line:column:`), and a line whose position is in the CSS as Nave received
it is followed by one that says so and why. That happens when an earlier tool's
source map puts the problems in more than one file or does not map them all the
same way. Under PostCSS it also happens with no source map when the problems
were not all read from one file, as when `postcss-import` inlines an imported
file. A problem PostCSS has no position for, as in a rule some plugins add,
prints only `<css input>:` and its text, whether or not the others name their
file. The report covers one stylesheet, so a bundler that stops at the first
failing file reports one file per build. Under `'warn'`, each problem is a
warning of its own. With the PostCSS plugin, a `@nave` that Tailwind CSS removed
before Nave could expand it is one of these problems too
([Tailwind CSS 4](#tailwind-css-4)).
The [order warning](#order-inside-a-rule) is not one of these problems: it is printed as a
warning whatever `onUnknown` says. On Turbopack, Next 16's default bundler, which shows no
PostCSS warning, the PostCSS plugin prints each problem under `'warn'` and each order warning
to the terminal instead, as `file:line:column:` and the message
([where Next.js shows them](#nextjs)). It knows Turbopack by the `TURBOPACK` environment
variable, which Next.js sets for it, so wherever that variable is set and not empty, under Vite
or the PostCSS CLI as well, it does the same and raises no PostCSS warning. The Vite plugin and
the Lightning CSS adapter do not read the variable. The PostCSS plugin also takes
`printWarnings` (default `true`): with `printWarnings: false` it raises each problem under
`'warn'` and each order warning as a PostCSS warning and prints none of them, whatever
`TURBOPACK` holds, for a tool that runs the plugin itself and reports the warnings it raises.
Such a tool can import `isOrderWarning(warning)` from `@navecss/core/postcss` to tell them
apart: it is `true` for an order warning and `false` for each of these problems, so the tool
can report an order warning as the plugin does, whatever `onUnknown` says, and never fail a
build on one.

The Vite plugin also takes `uncheckedLayerOrder`, `'warn'` (the default) or `'error'`, which
decides whether a page whose [layer order](#layer-order) `vite build` could not check prints a
warning or fails the build. It changes nothing `onUnknown` decides, and the
[order warning](#order-inside-a-rule) stays a warning under both values. `withNave()` from
[`@navecss/prune`](https://github.com/navecss/navecss/tree/main/packages/prune#layer-order) takes
the same option for `next build`. The PostCSS plugin and the Lightning CSS adapter check no layer
order and have no such option.

To add atoms of your own to `@nave`, pass them as `extend`: see
[CONSUMER-ATOMS.md](./CONSUMER-ATOMS.md). An `extend` object written inline in
a cached host's config, or imported into it, does not invalidate that host's
cache; pass `extend` as a path to the module instead when that matters. Only
the named file is re-read and declared to the host as a dependency; a module
it imports is neither (same doc).

### Where `@nave` is valid

`@nave` must be the direct child of a CSS rule selector block. Any rule will
do and the nesting depth does not matter, so `.card { @nave flex; }`,
`.card { &:hover { @nave flex; } }`, `.card { .badge { @nave flex; } }` and
`@supports (display: grid) { .card { @nave flex; } }` are all valid. Two
shapes that parse without error are still rejected, through the same
`onUnknown` option as an unknown atom name (so the default is a build
failure, not a silently incomplete build):

- **Nested inside `@media` or `@container` with no rule in between** —
  `.card { @media (width >= 37.5em) { @nave flex; } }`. Write the directive
  inside a rule instead: `.card { @media (width >= 37.5em) { & { @nave flex; } } }`.
- **Inside `@keyframes`** — a keyframe step (`to`, `from`, `50%`) parses as a
  rule, but `&` has no meaning there and a browser drops the nesting with no
  other symptom, so it is rejected the same way.

---

## `navecss-core check`

A survival check: it reads built CSS and reports every `@nave` directive that
reached it, so a missing PostCSS pipeline or a bypassed one (Vite's
`css.transformer: 'lightningcss'`, for one) fails the build instead of
shipping a page with none of the declarations its atoms were going to give
it.

```json
{
  "scripts": {
    "build": "vite build && navecss-core check --source=dist"
  }
}
```

For Next.js, point it at the build's static output:

```json
{
  "scripts": {
    "build": "next build && navecss-core check --source=.next/static"
  }
}
```

`--source=` is repeatable, and each value is a file or a directory read
recursively for `.css`. Exit codes:

- `0` — at least one stylesheet was read, and none held `@nave`.
- `1` — at least one stylesheet held `@nave`; the findings are printed, one
  line each (file, line, column, the directive as written, and its enclosing
  selector when known).
- `2` — a usage error, an unreadable `--source` path, or no stylesheet found
  at all. An unreadable path gives `2` even when a stylesheet that was read
  held `@nave`; those findings are still printed.

Run it from a `package.json` script, chained with `&&` after the build that
should have resolved every directive, so it reads that build's output. The
command comes with `@navecss/core`; it is not a package of its own.

---

## `navecss-core expand`

For a project with no bundler. It reads each stylesheet, expands every `@nave`, and writes the
result:

```json
{
  "scripts": {
    "build": "navecss-core expand --source=src/app.css --out=app.css",
    "watch": "navecss-core expand --source=src/app.css --out=app.css --watch"
  }
}
```

`--source=` and `--out=` are repeated as pairs, matched by order, one pair per file; unequal
counts are a usage error. `--extend=<module>` is the path to a module whose default export is
your own atoms, read the way the PostCSS plugin reads one. `--watch` rewrites each `--out` when
its source, or the `--extend` module, changes, and keeps running after a problem. Every problem
across every file is printed in one run, one report per stylesheet. Exit codes:

- `0` — every file was expanded and written.
- `1` — at least one stylesheet held a problem; the problems are printed and `--out` is not
  written, for any of the pairs.
- `2` — the run could not be done as asked: a usage error (such as a missing or unmatched `--out`,
  an unknown flag, or an `--out` that is also a `--source`), an `--extend` module that could not be
  used, a `--source` that could not be read, an `--out` that could not be written, or, under
  `--watch`, a directory that could not be watched. Nothing is written, except that files written
  before an `--out` that failed stay written.

An order warning is printed and is not a problem here: it changes neither the exit code nor what is
written.

It does not resolve or inline `@import`; that would make it a CSS bundler. It
expands only the files you name with `--source`, so a stylesheet you import that
holds `@nave` needs a pair of its own. An `@import` of a relative or absolute URL
is kept as written and the file it names is not read, so its path has to work
from where the output is served, not from the source's directory. A bare import,
such as one of a package (`@import url('@navecss/core')`, which is how the
bundler route's `app.css` starts), is reported as a `bare-import` problem,
because a browser cannot load it. For Nave's stylesheets, link
`@navecss/core/standalone` instead, which has no `@import` in it, by path
(`node_modules/@navecss/core/dist/standalone.css`) or from a CDN
(`https://cdn.jsdelivr.net/npm/@navecss/core@<version>/dist/standalone.css`, with
`<version>` the version you installed), before your expanded stylesheet. For
`@navecss/core/no-tokens`, link that entry's own file, `dist/no-tokens.css`, the
same way: the standalone stylesheet holds Nave's token layer, which that entry
leaves out. For `@navecss/tokens/no-colors`, link
`node_modules/@navecss/tokens/dist/no-colors.css`.
[Without a bundler](https://github.com/navecss/navecss#without-a-bundler) has the
whole setup.

---

## Editor, linter and coding agent

`@nave` is new to these tools, so each one needs a step, and this package ships what each of
them reads.

**VS Code.** This package ships a data file that declares `@nave` to the CSS language service:

```json
{ "css.customData": ["./node_modules/@navecss/core/nave.css-data.json"] }
```

In a monorepo, the path is relative to the folder you open, so it goes through the
`node_modules` of the package that depends on `@navecss/core`. VS Code reads the file at
startup, so reload the window once it is installed.

**Stylelint.** To have `@nave` accepted without disabling `at-rule-no-unknown` for anything
else, declare it under `languageOptions.syntax.atRules`:

```json
{ "languageOptions": { "syntax": { "atRules": { "nave": { "prelude": "<custom-ident>+" } } } } }
```

This needs stylelint 16.17.0 or later. `@navecss/stylelint-config`'s own peer range is
`^17.0.0`; the two are stated separately because the config does more than this one line, and
this line works on its own, with no config installed, from 16.17.0 on. For a check that values
on a list of properties (colour, spacing and others) use a `var()` or an admitted keyword, extend
[`@navecss/stylelint-config`](https://github.com/navecss/navecss/tree/main/packages/stylelint-config#readme)
beside this line; it never replaces it.

**ESLint®.** For the JSX side of the same idea — a literal class in `className`, or a literal
value on a tokenized `style` property — install
[`@navecss/eslint-plugin`](https://github.com/navecss/navecss/tree/main/packages/eslint-plugin#readme):

```js
// eslint.config.js
import nave from '@navecss/eslint-plugin'

export default [
  // ...your existing config
  nave.configs.recommended,
]
```

**Coding agents.** This package ships a guide for coding agents at `skills/navecss/SKILL.md`:
the built-in atoms, the custom properties this build emits, the layer order, and where consumer
CSS goes, for the version you have installed. No agent looks inside `node_modules` on its own,
so add a pointer to your own `AGENTS.md` (and to `CLAUDE.md` too if you have one, since Claude
Code reads `AGENTS.md` only where there is no `CLAUDE.md`):

```md
## Styling: NaveCSS

Before writing or changing CSS or a `className`, read
`node_modules/@navecss/core/skills/navecss/SKILL.md`, resolved from the
package that depends on `@navecss/core`. The Nave custom properties and
built-in atoms it lists are the only ones there are. Atoms this project
registers through `navePlugin({ extend })` are valid too, in `@nave` only,
never in `cx()`. If a name you need is in neither place, say so rather
than invent one.
```

Consumers of `@navecss/tokens` alone get no guide: it ships only in this package.

---

## Exports

| Export                       | Description                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `@navecss/core`              | CSS entry point — `@import url('@navecss/core')`                                                                  |
| `@navecss/core/layers`       | The `@layer` order statement alone. Import it first, before any other stylesheet                                  |
| `@navecss/core/no-tokens`    | Entry point with no token values, for projects with their own; see the header comment in the file                 |
| `@navecss/core/reset`        | Reset stylesheet only. It reads Nave's custom properties, so it needs a token layer beside it                     |
| `@navecss/core/atomic`       | Generated atomic CSS (global `nave-` classes)                                                                     |
| `@navecss/core/cx`           | `cx()` / `cx.raw()` utilities + `AtomName` type                                                                   |
| `@navecss/core/atoms`        | Atom definitions + `atomClassMap`                                                                                 |
| `@navecss/core/vite`         | Vite plugin — `navePlugin()`                                                                                      |
| `@navecss/core/lightningcss` | Lightning CSS adapter — `navePlugin()`, returning `expand` and `resolver`                                         |
| `@navecss/core/standalone`   | The whole stylesheet in one file, with no `@import`, for projects with no bundler                                 |
| `@navecss/core/postcss`      | PostCSS plugin — `navePlugin()`                                                                                   |
| `@navecss/core/check`        | The survival check as a function — `check({ source })`                                                            |
| `@navecss/core/collect`      | Reads atom uses and the layer order of a page and trims the atom layer, for build tools; not for application code |

`@navecss/core/no-tokens` sets no `color-scheme`. A layer written by `navecss-tokens build` sets it for you. If you write the layer yourself, set it on the root element in that layer, to the schemes your values support: `light dark` if they carry light and dark values, `light` if they are light only, and `dark` if they are dark only. Until something on the page sets it, `light-dark()` resolves to its light value whatever the browser prefers. [The header of the file](https://github.com/navecss/navecss/blob/main/packages/core/src/no-tokens.css) says what else your layer has to supply.

## Trademark

This package is not affiliated with, endorsed by or sponsored by Vercel or the Next.js project.

Vercel, the Vercel design, Next.js and related marks, designs and logos are trademarks or registered trademarks of Vercel, Inc. or its affiliates in the US and other countries.
