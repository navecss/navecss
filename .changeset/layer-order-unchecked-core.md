---
'@navecss/core': minor
---

`navePlugin()` takes a new option, `uncheckedLayerOrder`. With `uncheckedLayerOrder: 'error'`,
`vite build` fails on every HTML page whose layer order it could not check, where by default it
warns and goes on: a page that loads a stylesheet the build cannot read before Nave's layers are
registered, a page whose HTML the build cannot read well enough to tell, and a page that registers
some of Nave's seven layers and not all. Each failure keeps the warning's fix. A client build that
writes no HTML page fails too under `'error'`, so a framework that writes its own HTML, such as
Astro, and a library build cannot use it. The default, `'warn'`, changes nothing: under it, as
under `'error'`, an inversion fails the build and a page that passes in silence still passes, and a
server build is not checked under either. Any other value is refused when `navePlugin()` is called.
`withNave()` from `@navecss/prune` takes the same option at the same version: upgrade the two
together.
