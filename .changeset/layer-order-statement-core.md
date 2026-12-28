---
'@navecss/core': minor
---

The PostCSS plugin, `@navecss/core/postcss`, now writes Nave's layer order statement into each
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
