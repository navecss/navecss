---
'@navecss/prune': minor
---

Knows the spacing, color and type atoms that `@navecss/core` adds in this version, and ships each
one only where the build reads a use for it. `cx()` with one of the new names failed `next build`
and now gives Nave's atom. Upgrade the two packages together.

The report on an unknown atom no longer prints every name. For a name with no close match, it says
how atoms are named and points to `ATOMS.md` in the installed `@navecss/core`.
