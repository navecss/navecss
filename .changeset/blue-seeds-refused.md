---
'@navecss/tokens': patch
---

The build no longer refuses some valid saturated blue seeds, such as `#002dff` and `#0030ff`, with "Step 700 of the scale … is out of sRGB gamut". They now build like the blues around them.

A seed outside sRGB is now always moved inside it. Before, some of these seeds were reported as "chroma reduced to fit sRGB" but stayed outside: some blues close to hue 264, such as `oklch(0.29 0.172 264.065)`, and some near-black colours at other hues, such as `oklch(0.0175 0.02 230.1)`. The same colours written in another form, such as `color(display-p3 …)`, were affected too.

If you use one of these seeds, your colours change: the scale built from it has less chroma. For a near-black seed the drop can be large. With `oklch(0.0175 0.02 230.1)`, step 600 goes from a chroma of 0.0446 to 0.0252, and the largest drop found was 55%. You do not have to change anything, but if your build prints "chroma reduced to fit sRGB", check your colours after you update. Every other seed that built before gives the same colours, including every hex seed.

`navecss-tokens build` now prints the seed it used without rounding it, and `resolvedSeed` from `@navecss/tokens/build` returns the same value. The rounded seed could land just outside sRGB, so building from it reported "chroma reduced to fit sRGB" again and could give slightly different colours. The printed seed now has more digits, and no colour changes because of this.
