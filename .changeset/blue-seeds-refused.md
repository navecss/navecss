---
'@navecss/tokens': patch
---

The build no longer refuses some valid saturated blue seeds, such as `#002dff` and `#0030ff`, with "Step 700 of the scale … is out of sRGB gamut". They now build like the blues around them. The output of every seed that built before is the same.
