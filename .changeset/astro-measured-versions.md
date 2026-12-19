---
'@navecss/core': patch
---

The README's Astro section now names the versions its fixture measures: Astro 7.5.2, with Vite
8.4.4 underneath, where it named Astro 7.4.0 and Vite 8.3.5.

- In `astro dev`, the dev server serves the build's atoms once the page's scripts have loaded.
  Until then the first paint holds the stylesheet with every atom and `@nave` already expanded.
