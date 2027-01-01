---
'@navecss/base-ui': patch
---

The focus ring around a Slider's thumb no longer has a gap on each side, where it crosses the track.

The gap came from the small bar that hides the track between the thumb and its ring. The bar is now under the ring, and 7px thick where it was 4px, with a 16px root font size.

The bar has the page's colour, `--nave-color-surface-base`. On a surface of another colour, such as a dialog in dark, it can show as a faint patch between the thumb and its ring. It did before, and it is now 3px thicker.

Components you copied from the registry stay as they are until you run `add` again.
