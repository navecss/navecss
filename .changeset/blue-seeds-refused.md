---
'@navecss/tokens': patch
---

The build no longer refuses some valid saturated blue seeds, such as `#002dff` and `#0030ff`, with "Step 700 of the scale … is out of sRGB gamut". They now build like the blues around them.

A blue seed that is slightly outside sRGB, such as `oklch(0.29 0.172 264.065)`, is now always moved inside it. Before, some of these seeds, at hues close to 264, were reported as "chroma reduced to fit sRGB" but kept their chroma and stayed outside. If you use one of them, its colour scale changes a little. The output of every other seed that built before is the same, including every hex seed.
