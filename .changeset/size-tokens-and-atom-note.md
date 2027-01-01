---
'@navecss/tokens': minor
---

Adds size tokens for page layout: `--nave-size-page-prose` (36rem), `--nave-size-page-wide` (72rem)
and `--nave-size-column-card` (16rem), the narrowest column in a grid of cards. They are in every
output that carries the other sizes, `@navecss/tokens/no-colors` included.

The core contract now lists Nave's token atoms apart, in `tokenAtoms`: each atom with the names it
reads. A project needs those names only if it uses the atom. The names every project has to
declare are still in `tokens`, and that list has not changed.

`navecss-tokens validate` and `navecss-tokens build` print a note when a name that only token atoms
read is not declared, with the atoms that read it. That is fine unless the project uses one of
them. `validate` prints the note last, and `build` prints it to stderr. No exit code changes. A
script that collects every `--nave-` line from `validate` has to stop at the line that starts with
`Note:`.

From JavaScript, `build()` returns the same list as `undeclaredAtomTokens`. It is empty when no such
name is missing.

`color.surface.base`, `color.surface.raised`, `color.content.primary` and `color.content.secondary`
now have a description.
