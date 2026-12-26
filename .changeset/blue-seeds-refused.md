---
'@navecss/tokens': patch
---

The build no longer refuses some valid saturated blue seeds, such as `#002dff` and `#0030ff`, with "Step 700 of the scale … is out of sRGB gamut". They now build like the blues around them.

A blue seed that is slightly outside sRGB, such as `oklch(0.29 0.172 264.065)`, is now always moved inside it. Before, some of these seeds, at hues close to 264, were reported as "chroma reduced to fit sRGB" but kept their chroma and stayed outside. If you use one of them, its colour scale changes a little. Every other seed that built before gives the same colours, including every hex seed.

`navecss-tokens build` now prints the seed it used without rounding it, and `resolvedSeed` from `@navecss/tokens/build` returns the same value. The rounded seed could land just outside sRGB, so building from it reported "chroma reduced to fit sRGB" again and could give slightly different colours. The printed seed now has more digits, and no colour changes because of this.
