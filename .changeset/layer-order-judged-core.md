---
'@navecss/core': patch
---

The README's "Layer order on Next.js" no longer says that its recipe holds wherever Next.js puts a
stylesheet. It holds on every page whose stylesheets Next.js links. On Next.js 16.5.1, a page that
throws or calls `notFound()` on the server with no Suspense boundary above it has no such links, and
there a plain stylesheet that declares a layer needs the order statement itself, which the PostCSS
plugin now writes for you; a CSS Module can keep the `@import`. The README also says that a file
above the root layout, such as `app/template` where the root layout is `app/(shop)/layout`, can
bring a stylesheet ahead of the root layout's first import. No code changed.
