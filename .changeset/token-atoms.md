---
'@navecss/core': minor
---

Adds atoms that set a CSS property to one of Nave's tokens: gap, padding, text color, surface
backgrounds, font size, font weight, the raised shadow and page width. With them come
`borderBlockStart`, `borderBlockEnd`, `marginInlineAuto` and `gridAutoFill`. Each works in `@nave`
and in `cx()`, and [ATOMS.md](https://github.com/navecss/navecss/blob/main/packages/core/ATOMS.md)
lists them all.

An atom that sets a token is usually named after the CSS property, then the token:
`paddingContentMd` is `padding` with `--nave-spacing-content-md`.

```tsx
<p className={cx('fontSizeSm', 'colorContentSecondary')}>Updated today</p>
```

CSS with `@nave` stays what Nave recommends. `cx()` is for a small touch that does not deserve a
rule of its own. When the list gets long, move it to a CSS rule with the same names.

What to check when you upgrade:

- `cx()` with one of the new names now gives Nave's atom, also where your project has an `extend`
  atom with that name: `@nave` still applies yours, and `cx()` gives Nave's. Before, TypeScript or
  the build refused the name. Where neither checked it, as in JavaScript with no plugin, `cx()`
  returned it as written: if it is a class of your own, use `cx.raw()`.
- An object typed `Record<AtomName, ...>` has to list the new names, or it stops compiling.
- A project that supplies its own tokens has no new name to declare. It needs the tokens an atom
  reads only if it uses that atom.

If you use none of the new atoms, the CSS that the Vite plugin or `@navecss/prune` ships changes
only by the three new size properties of `@navecss/tokens`. A page that loads the full stylesheet
gets the new rules too.

The error for an unknown atom no longer prints every name, and neither does the editor hover for
`@nave`. Both say how atoms are named and where `ATOMS.md` is, the error only for a name with no
close match. For `@nave`, that error still lists the atoms you registered through `extend`.
