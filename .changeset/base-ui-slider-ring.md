---
'@navecss/base-ui': patch
---

The focus ring around a Slider's thumb no longer has a gap on each side, where it crosses the track.

The gap came from the small bar that hides the track between the thumb and its ring. The bar is now under the ring, and 7px thick where it was 4px, with a 16px root font size.

The bar has the page's colour, `--nave-color-surface-base`. On a surface of another colour, such as a dialog in dark, it can show as a faint patch between the thumb and its ring. It did before, and it is now 3px thicker.

If you hide the disc Nave draws for the thumb (its `::after`) and give `Slider.Thumb` a background of your own, the bar crosses that background while the thumb has keyboard focus. It did before, and it is now 3px thicker there too. For a thumb in one plain colour, keep Nave's disc and set `color` on `Slider.Thumb` instead: the bar stays behind the disc.

Components you copied from the registry stay as they are until you run `add` again. If you lint your copies with `@navecss/stylelint-config`, update it to the release that comes with this one before you copy the Slider again. Older releases report the `z-index: -1` in the new copy as an error.
