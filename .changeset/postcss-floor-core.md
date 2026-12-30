---
'@navecss/core': minor
---

The optional `postcss` peer is now `^8.4.0`. It was `^8`. If your project has an
older PostCSS, update `postcss` to 8.4.0 or later.

- On PostCSS 8.0.x the plugin only partly ran: an unknown atom in `@nave` was dropped from the CSS
  with no error, because that version has no `Once` or `OnceExit` hook.
- PostCSS 8.1 to 8.3 worked with 0.8.0 and are no longer accepted. The plugin now calls a PostCSS
  method, `rangeBy`, that was added in 8.4.0 to place a problem in your CSS.
