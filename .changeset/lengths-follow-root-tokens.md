---
'@navecss/tokens': minor
---

Spacing, radius and border widths now follow the page's root font size, as Nave's font sizes and control sizes already did. With a 16px root, the browsers' default, each token keeps the size it had. No token name changes.

- Spacing and radius are in `rem`: `--nave-spacing-content-md` is `1rem` where it was `16px`. `--nave-radius-full` stays `9999px`.
- Border widths grow in whole pixels and never go below their old size: `--nave-border-width-focus` is `round(down, max(2px, 0.125rem), 1px)`, which is 2px at a 16px root and 3px at a 24px root.

**Upgrade `@navecss/base-ui` with this release.** Version 0.4.1 and earlier accept these tokens, but on a page with a root under 16px their gaps become smaller than the focus ring needs, so the ring is cut off or overlaps its neighbour. At some larger roots, 24px for one, the thumb of a Switch shifts by 1px when it turns invalid. The same goes for components you copied from the registry: run `add` again.

**Who sees a difference.** Any page whose root font size is not 16px, either because its CSS sets one or because the reader changed the browser's default font size. At a 20px root, `--nave-spacing-content-md` is 20px where it was 16px, so layouts take more room, and a row that does not wrap overflows sooner.

**With `html { font-size: 62.5% }`, spacing and corners shrink**, because `1rem` is 10px there: a 16px gap becomes 10px. To get the old sizes back, add:

```css
@layer overrides {
  :root {
    --nave-spacing-content-xs: 0.4rem;
    --nave-spacing-content-sm: 0.8rem;
    --nave-spacing-content-md: 1.6rem;
    --nave-spacing-content-lg: 2.4rem;
    --nave-spacing-content-xl: 3.2rem;
    --nave-spacing-layout-xs: 4.8rem;
    --nave-spacing-layout-sm: 6.4rem;
    --nave-spacing-layout-md: 9.6rem;
    --nave-spacing-layout-lg: 12.8rem;
    --nave-spacing-control-xs: 0.4rem;
    --nave-spacing-control-sm: 0.6rem;
    --nave-spacing-control-md: 0.8rem;
    --nave-spacing-control-lg: 1.2rem;
    --nave-radius-sm: 0.4rem;
    --nave-radius-control: 0.6rem;
    --nave-radius-card: 1.2rem;
    --nave-radius-overlay: 1.2rem;
  }
}
```

For another root size, divide the old pixel size by the root size in pixels.

**If you read these tokens in JavaScript**, from the package or with `getPropertyValue`, you now get `1rem` or a `round()` expression instead of `16px` or `1px`. Both work as CSS values. Neither parses to a pixel count, and nothing throws: `parseFloat` gives 1 and `NaN`. For pixels, read a computed property that uses the token, such as `getComputedStyle(element).rowGap`.

**If you override one of these tokens**, a size in pixels still works and stays fixed. Three things change at any root size, because these tokens are no longer registered with `@property`:

- Write a unit, on zero too. `20` used to be ignored; now the declaration that reads the token is dropped: `--nave-border-width-sm: 2` removes every border that reads it. `0` now drops any `calc()`, `min()` or `max()` that reads it, so write `0px`.
- An `em` value resolves on each element that uses the token, not where you set it.
- A `transition` on the token itself no longer animates. Transition the property that uses it.

**If you build your own token file**, it keeps its pixel sizes until you run `navecss-tokens build` again. A source of your own is emitted as you wrote it: write a length in `rem` to make it follow the root font size, and see the README for giving it a smallest size.
