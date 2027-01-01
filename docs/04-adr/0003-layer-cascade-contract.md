---
supersedes: '-'
superseded-by: '-'
---

# 0003 — The `@layer` cascade contract: seven names, one precondition, and where consumer CSS goes

- **Status:** accepted
- **Date:** 2026-09-23
- **Deciders:** Cédric (ruling, by accepting this record), following a
  pre-launch architecture review that measured the contract in a real browser
  engine.
- **Tracking:** the 0.1.0 launch batch; supersedes nothing.

## Context

Nave replaces specificity management with cascade layers. Every stylesheet Nave
ships sits in a named layer, a consumer's stylesheets are meant to sit in named
layers too, and layer order settles a conflict before specificity is consulted.
The order is one statement:

```css
@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;
```

It is the first rule of `@navecss/core`'s entry, and every CSS artifact Nave
ships restates it before its own layer block (`reset.css`, `atomic.css`,
`no-tokens.css`, the tokens package's `tokens.css`). Restating is harmless,
because a layer's position is fixed the first time its name is seen and a later
identical statement changes nothing. It is also what makes Nave's own artifacts
independent of the order a consumer imports them in: import `atomic` before
`reset` before the tokens and the canonical order still holds.

Until now the contract was stated in one sentence, unconditionally, in several
places: consumer overrides always win, no specificity conflicts, ever. Three
things about it were never written down, and a review measured all three in
Chromium against the shipped bytes.

1. **It has a precondition.** CSS fixes a layer's position at its first
   declaration anywhere in the document. Self-layering solves order _within_
   Nave's artifacts; it cannot solve order _between_ Nave and the consumer. A
   consumer stylesheet containing `@layer overrides { … }` that reaches the
   document before Nave's statement registers `overrides` first, which makes it
   the weakest layer. Measured: `@layer overrides { #probe { display: block } }`
   placed before `atomic.css` loses to `.nave-hidden`, and `display` computes to
   `none`. The consumer's rule had the higher specificity and still lost, which
   is exactly the promise failing. A bundler entry that imports the consumer's
   own stylesheet before `@navecss/core` produces this byte order, and nothing
   errors.
2. **It asks something of the consumer, and nothing said what.** Following the
   quick start, a CSS Module compiles to unlayered CSS. Unlayered author styles
   beat every layer, so the consumer's component CSS silently outranks
   `overrides`, the one layer the contract says always wins.
3. **The statement has seven names and the documentation named six.**
   `tokens.defaults` and `tokens.presets` are separate layers with a defined
   order between them, and a consumer could not learn that.

## Decision

**1. The contract is the seven names, in this order, and each has one owner.**

| Layer                 | Holds                                                                                | Written by                             |
| --------------------- | ------------------------------------------------------------------------------------ | -------------------------------------- |
| `tokens.defaults`     | Nave's shipped token values (CSS custom properties)                                  | `@navecss/tokens`                      |
| `tokens.presets`      | Token values generated for a project (`navecss-tokens build`), and any future preset | the token build                        |
| `reset`               | Cross-browser normalisation                                                          | `@navecss/core`                        |
| `atomic`              | The global atom classes (`.nave-flex`, …) that `cx()` names                          | `@navecss/core`                        |
| `components.nave`     | Components Nave publishes                                                            | `@navecss/base-ui`                     |
| `components.consumer` | The consumer's own component CSS                                                     | the consumer, registry copies included |
| `overrides`           | The consumer's deliberate exceptions to everything above                             | the consumer                           |

`tokens.defaults` has one writer, `@navecss/tokens`, which writes the `--nave-*`
properties. `components.nave` has one writer, `@navecss/base-ui`, whose single
stylesheet carries only rules inside that layer, restates the order statement,
declares no custom property and sets no `z-index`.

- **Correction (2026-10-14):** the stylesheet sets one `z-index`,
  `z-index: var(--nave-layer-toast)` in `nave-base-ui-toast-placement`, the toast area. No layer
  is renamed, reordered, removed or inserted: the order is as before. The declaration is admitted
  on one criterion, a portalled container that exists before the overlays it must sit above, and
  nothing else in the stylesheet may set a `z-index`.

- **Correction (2026-12-23):** the stylesheet also registers one private custom property,
  `--_nave-ring-width`, with an `@property` rule after its layer block, and sets it on the
  elements that draw the active option's ring and the Slider's. It keeps those rings drawn when
  `--nave-border-width-focus` holds a value that is not a length. `@property` belongs to no
  layer, so the order is as before, and nothing else in the stylesheet may declare a custom
  property.

- **Correction (2026-12-27):** `@navecss/tokens` ships a second stylesheet, `no-colors.css`, with the
  same token values and no colours. It opens with the order statement and writes
  `tokens.defaults`, which still has one writer. `tokens.presets` also holds values a project
  writes by hand, such as its own colours beside that stylesheet. The names and their order are
  as before. If a project's file names only `tokens.presets` and reaches the page before any order
  statement, that layer is registered first and the new stylesheet's values win over it
  (measured in Chromium, Firefox and WebKit).

- **Correction (2027-01-01):** the stylesheet sets a second `z-index`, `z-index: -1`, on the bar
  behind a focused Slider thumb (`nave-base-ui-slider-thumb`, `&:has(:focus-visible)::before`).
  Its criterion is its own: it lies under the outline of its own element, inside a stacking context
  Base UI already makes there, so nothing outside the thumb is reordered. No layer moves, and nothing
  else in the stylesheet may set a `z-index`.

The top-level order is `tokens`, `reset`, `atomic`, `components`, `overrides`;
the sublayers order within their parent as listed. Renaming, reordering,
removing or inserting a layer is a breaking change to a published contract.

**2. The contract holds under one precondition, and the precondition is part of
the contract.** Nave's order statement must be the first `@layer` declaration
the document sees. Every guarantee in this ADR is conditional on it. Nave cannot
enforce it from inside its own stylesheets, because the failure is decided by
bytes Nave does not write, so the obligation is stated to the consumer (below)
and the means to meet it is shipped (decision 5). A component copied from the
`@navecss/base-ui` registry carries the statement with it: the first statement of
each of its CSS Modules, after the two-line header, is Nave's order statement, so
a copy whose CSS reaches the page first registers the seven names in order. A
consumer stylesheet that names one of the seven layers before any of Nave's CSS,
a copy's included, still inverts the order.

**3. The consumer's obligation: author into a named sublayer, with the standard
`@layer` block.**

```css
/* button.module.css */
@layer components.consumer {
  .root {
    @nave interactive focusRing;
    background: var(--nave-color-action-primary);
  }
}
```

- Component CSS goes in `components.consumer`; deliberate exceptions go in
  `overrides`. Both are ordinary CSS and need no Nave tooling. CSS Modules
  hashes class names inside a layer block as it does outside one, and `@nave`
  resolves inside one as it does outside one (both measured).
- **Author into a sublayer, never into its parent.** Styles declared directly in
  a layer outrank that layer's sublayers. A rule in a bare `@layer components`
  beats both `components.nave` and `components.consumer`, and a rule in a bare
  `@layer tokens` beats `tokens.presets` (both measured). The same rule binds
  every artifact Nave ships: each names a sublayer, never a parent.
- **Do not add top-level layers expecting a fixed position.** A new top-level
  name lands wherever it is first declared: before Nave's statement, it sits
  below every Nave layer (measured); after it, above `overrides`. Either may be
  what a consumer wants, but neither is covered by this contract.
- **Unlayered CSS is lawful and outside the contract.** It beats every layer,
  `overrides` included. That is the platform's rule, not a defect, and it is
  the one way to outrank the contract on purpose.
- **All of the above is about normal declarations.** For `!important` ones the
  platform reverses layer order: an important declaration in an earlier layer
  beats an important one in a later layer, and unlayered important
  declarations rank below every layered one. Nave's reset uses this on
  purpose, for `[hidden]` and for its `prefers-reduced-motion` rule (the
  reasons are in `reset.css`), so a consumer's own `!important` in `overrides`
  or in unlayered CSS does not beat those declarations.

**4. The two ways of using an atom sit at two different cascade positions, by
design.**

- A `cx()` class is a global atom class and lives in `atomic`, below component
  CSS. A component rule wins over it (measured: `.nave-hidden` loses to a
  `components.consumer` rule setting `display`). An atom class on an element is
  a default for that element, not an override of its component's styles. A
  consumer who wants the Tailwind habit of "the utility wins" is asking for the
  opposite of this ordering.
- `@nave` inlines the atom's declarations into the rule that contains the
  directive, so they sit in whatever layer that rule sits in, `components.consumer`
  when the consumer follows decision 3.

**5. The order statement is published on its own, as a statement-only entry
the consumer imports first:** `@navecss/core/layers`, a stylesheet containing
the statement and nothing else. It gives the consumer one line that satisfies
the precondition wherever the rest of Nave is imported, and one canonical copy
of the statement, so a consumer never types the seven names and never holds a
copy that drifts. Importing it first and `@navecss/core` later is correct,
because the second statement is identical and changes nothing. With it, the
contract gets a browser test written from the failing side: a fixture that
registers a consumer layer before the statement and asserts the documented
inversion, so the precondition cannot silently stop being true.

This decision was taken before the entry was built. Until it ships, the same
effect is reached by importing `@navecss/core` before any stylesheet of the
consumer's that declares a layer.

- **Correction (2026-09-23):** the entry shipped: `@navecss/core/layers`, a
  copy of `packages/core/src/layers.css` containing only the order statement
  above, built to `dist/layers.css` and listed in
  `packages/core/README.md`'s exports table. The failing-side browser test
  described above is `packages/core/test/browser/layer-order.browser.test.ts`
  (a consumer `overrides` block declared before Nave inverts the order; the
  same bytes with `@navecss/core/layers` mounted first do not). Decision 3's
  "author into a sublayer, never a parent" rule also applied to
  `packages/bridge`'s `base-ui.css` and `radix.css`, which declared a bare
  `@layer tokens`; both now declare `@layer tokens.defaults` and restate the
  order statement, guarded by `packages/bridge/test/layer-naming.test.ts`.
  Decision 1's table named `@navecss/tokens` as the only writer of
  `tokens.defaults` and did not mention the bridge; it now names the bridge as
  that layer's second writer, with the reason beneath the table.
- **Correction (2026-10-06):** the bridge was retired before it published, and
  decision 1's table no longer names it. Base UI reads no custom property a
  consumer sets (every variable it documents is one it writes), so a map of
  Nave's tokens onto Base UI's names had nothing to land on. The table now
  names `@navecss/base-ui` as `components.nave`'s writer, and `tokens.defaults`
  has `@navecss/tokens` alone; the paragraph beneath the table says so. The
  reasoning about two writers over disjoint names, and the third alternative
  below, record the plan as it stood and are kept as history. This is a change
  to who writes a layer and to nothing else: no layer is renamed, reordered,
  removed or inserted, and the seven names and their order are as before.
  [ADR 0010](0010-wrapper-package-per-headless-library.md) records the package.

## Consequences

- The headline sentence changes from an unconditional promise to a conditional
  one that is true. Every surface that states the contract states the
  precondition with it or links here.
- The consumer writes one wrapper per stylesheet. That is the price of an
  explicit contract in plain CSS, and it is paid in the standard's own syntax,
  which every CSS tool already understands.
- `tokens.presets` beating `tokens.defaults` is now a documented guarantee: a
  generated palette wins over Nave's shipped values regardless of import order,
  and a consumer's `overrides` wins over both.
- Nothing in the browser checks the precondition. A runtime check would violate
  the zero-runtime invariant, and no build tool sees the final document order
  of every bundler's output. The failing-side browser test is the guard for the
  mechanism; the consumer's own order is guarded by documentation only.
- **Correction (2026-12-19):** "guarded by documentation only" is no longer true on two hosts, where
  the build now checks the precondition and fails on a page that breaks it: `navePlugin()` from
  `@navecss/core/vite`, for each HTML page Vite writes, and `withNave()` from `@navecss/prune`, for
  each Next.js App Router route. Both replay the layers a page's stylesheets register, in the order
  the page loads them, and neither looks for the statement's bytes, because Lightning CSS, inside
  Turbopack and inside Vite, rewrites the statement into other forms while keeping the order it
  registers. A `@layer` inside `@media` or `@supports`, or under a `media` attribute, counts as
  registering, because the browser registers it whenever the condition holds; the build cannot know
  which conditions hold where a page is viewed, so it counts one whose condition is false too, and
  putting the order statement first clears that false failure. A consumer's own name registered
  ahead of Nave's passes, as decision 3 allows. `withNave()` reads a route's stylesheets from files
  Next.js writes for its own use, which are not public API, so it fails only on a list it read
  whole, warns about the routes it could not read whole, in one warning per reason listing them, and
  passes a route that uses no Nave CSS. Still guarded by documentation only: the Pages Router, whose
  working recipe is an inline statement in `pages/_document` that the build cannot see; a build
  whose HTML pages Vite does not write, Astro's included, where the framework writes the pages and
  decides their order; CSS that arrives after a page loads (client-side navigation, `next/dynamic`,
  a lazily imported module); Next.js's `experimental.inlineCss`, with which the check does not run;
  the dev servers; and every build that uses neither plugin. The order-proof form for a consumer is
  to restate: a stylesheet that opens with `@import url('@navecss/core/layers');`, or with the
  statement itself, registers the seven names before its own layers wherever it loads. That held on
  Next.js, on Turbopack and on webpack, CSS Modules included, and it is the form decision 2 already
  gives every registry copy. An `@import` of another site's stylesheet defeats every form written
  inside the CSS: Vite and Turbopack move it above the statement, webpack moves it below the rules
  where the browser ignores it, and Next.js can move it above a layers entry the root layout imports
  first (measured on Vite 8 and on Next.js 16.2.0 and 16.5.1). Such a stylesheet is loaded instead
  by a `<link>` that comes after Nave's stylesheets on Next.js's App Router, or behind an inline
  statement on Vite, and both builds warn on it rather than fail, because they cannot read which
  layers it declares. On Next.js's App Router an inline statement does not work: Next.js places its
  stylesheets ahead of everything a layout writes into `<head>`, so an inline `<style>`, React's
  `precedence` style included, comes after them. Injecting the statement was considered and refused.
  `withNave()` cannot place an inline statement ahead of Next.js's stylesheets, and an insertion
  made in the browser would break the zero-runtime invariant ([ADR
  0004](0004-zero-runtime-scope.md)). Prepending the statement to every consumer stylesheet would
  work, but it rewrites the consumer's bytes, close to the ground on which the first alternative
  below was rejected, and it would silently move a name the consumer placed ahead of Nave's on
  purpose, which decision 3 calls lawful. The first two sentences of the bullet above stay true.
- **Correction (2026-12-23):** the order-proof form above has one exception on Next.js. On
  16.5.1, when a page throws or calls `notFound()` on the server with no Suspense boundary above it,
  Next.js serves no stylesheet links and the browser adds the stylesheets in no fixed order. A plain
  stylesheet that opens with the `@import` can then register its own layers ahead of the seven names
  (25 of 1,008 loads measured). One that opens with the statement itself, or a CSS Module that opens
  with the `@import`, kept the order in all 1,008. On every page whose stylesheets Next.js links,
  the correction above stands.
- **Correction (2026-12-27):** the refusal to prepend the statement, in the correction of
  2026-12-19, is reversed. Nave's two PostCSS plugins, `@navecss/core/postcss` and
  `@navecss/prune/postcss`, now write the order statement into each stylesheet with an `@layer` rule
  that registers one of the seven names, one of their parents (`tokens`, `components`) or a name
  under one of them. The reason is an inversion no build check can see. When a Next.js App Router
  page throws or calls `notFound()` on the server with no Suspense boundary above it, Next.js serves
  no stylesheet links and the browser adds the stylesheets itself. On 16.2.0 and 16.2.12 it kept
  their order: 0 inversions in 96 loads of each. On 16.3.0, 16.4.0, 16.5.3 and 16.6.0-canary.31 it
  did not: 9 to 15 in 96, in an app that imported `@navecss/core/layers` first in its root layout.
  So "registers the seven names before its own layers wherever it loads", in the correction of
  2026-12-19, is false on such a page for a plain stylesheet that opens with the `@import`: 21 of
  384 loads were inverted on 16.5.1. With a prototype that writes the statement into each
  stylesheet, 0 of 1,152 loads on 16.5.3 were inverted, against 58 of 576 with nothing added, on
  Turbopack and webpack, in Chromium and Firefox. The refusal had two grounds. The first, that it
  would move a name the consumer placed ahead of Nave's, is met by where the statement goes: not at
  the top, but immediately before the first top-level rule that registers such a name or holds one
  that does. A name registered above that rule stays ahead. When that rule is a list, the consumer's
  own top-level names in it are written into the statement, each in its place among Nave's, and a list
  that by itself puts all seven in order gets nothing. Three arrangements do move. A consumer's
  layer placed between two of Nave's by separate rules, or by a list that is not that first rule,
  now comes after `overrides`. So does one first named inside an outer rule, such as an `@media`,
  that also holds the first of Nave's names, in a list or in blocks, because the statement goes
  ahead of the outer rule. A consumer's name directly under a parent, such as `components.card`, now
  comes after Nave's own names there, even where a list puts it first. The
  second ground, that it rewrites the consumer's bytes, is still true, and is accepted: it adds one
  statement, and wraps, moves and removes nothing. The first alternative below, a wrapper, stays
  rejected, because it changes which layer a rule is in. An inline statement from `withNave()` and
  an insertion made in the browser stay refused, for the reasons given on 2026-12-19, and the
  zero-runtime invariant ([ADR 0004](0004-zero-runtime-scope.md)) is untouched: the statement is
  written at build time. The Vite plugin, the Lightning CSS adapter and `navecss-core expand` write
  no statement. Vite links each page's stylesheets itself, in an order `vite build` checks, so this
  failure does not occur there; the other two leave the page to whoever writes it. Decision 2
  stands. Its last sentence, that a consumer stylesheet naming one of the seven before any of Nave's
  CSS inverts the order, now holds only for what the plugins do not cover: a stylesheet neither of
  them processes, a layer entered through `@import … layer()`, layers in another site's stylesheet,
  and layers a PostCSS plugin listed after Nave's writes. That is why importing
  `@navecss/core/layers` first remains what the consumer is asked to do. The seven names and their
  order are as before.

## Alternatives considered

- **A plugin option that wraps each processed stylesheet in
  `@layer components.consumer`.** Rejected, though it was the first remedy
  proposed. Three grounds. (a) It is a hidden rewrite of cascade semantics: a
  stylesheet that already declares a layer would be re-nested under the wrapper,
  so a consumer's `@layer overrides` block would silently become
  `components.consumer.overrides`, and the stylesheet that imports Nave would
  push Nave's own layers under the consumer's. Avoiding that needs a filter
  deciding which files are "component CSS", which is a guess. (b) It would exist
  in exactly one build host, while the directive is moving to a host-independent
  core with several adapters, each of which would have to reproduce it. (c) The
  platform already expresses the intent in one standard line that works with
  CSS Modules and with `@nave` today. A mechanism that duplicates a standard
  one, less transparently, is the thing this project does not build.
- **Tell the consumer to type the order statement themselves.** Rejected as the
  primary path: seven names to copy, and any future change to the contract
  becomes a silent mismatch in every consumer's copy. It remains a lawful thing
  to do, and it is what the statement-only entry replaces.
- **Put the bridge's mappings in `tokens.presets`, or in a new sublayer of
  their own.** Rejected. `tokens.presets` belongs to the project: it is the
  layer defined as outranking Nave's shipped values, and a Nave package writing
  into it would put shipped defaults in the one slot meant to beat them. On any
  name the bridge and a preset both set, the two would share a layer, so the
  file imported later would win, which is import order deciding what this
  contract decides by layer. A new sublayer is an inserted layer, a breaking
  change, and the bridge's names never overlap Nave's own, so they need no
  layer to themselves.
- **Let unlayered consumer CSS be the default and drop `components.consumer`.**
  Rejected. It would make `overrides` meaningless for the consumer's own
  components and give up the ordering that is the point of the architecture.
