---
'@navecss/prune': minor
---

The `next build` warning that the build read no use of an atom is shorter, and an app that uses no
atom yet can turn it off with `keep: []` in `withNave()`. As before, an empty `keep` adds no atom.
`keep: undefined`, or `keepFor` alone, does not turn the warning off.

If your config already gives `keep` an empty list, the warning is gone when you upgrade. If your
Nave classes come from a CMS or another place the build cannot read, list their atoms in `keep`, or
ship every atom: the README's "Shipping every atom" says how, and the warning no longer does.

When the layer order check prints a warning, `next build` now adds one line after it. The line says
that a layer order warning does not stop the build on its own, and that
`uncheckedLayerOrder: 'error'` makes the build stop on one instead. The default is still `'warn'`.
The README now says when to choose `'error'`, and what a Next.js upgrade can then cost.

No build that passed stops because of these changes.
