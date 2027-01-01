# @navecss/tokens

## 0.9.0

### Minor Changes

- dc054b0: Spacing, radius and border widths now follow the page's root font size, as Nave's font sizes and control sizes already did. With a 16px root, the browsers' default, each token keeps the size it had. No token name changes.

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

- a1d3912: Add `@navecss/tokens/no-colors`, a stylesheet with every Nave token except the colours, for a project with its own palette. You write the colours and `color-scheme`; type, spacing, sizes, borders, radii, shadows, opacity, z-index and motion keep following Nave when you upgrade.

  ```css
  @import url('@navecss/core/no-tokens');
  @import url('@navecss/tokens/no-colors');
  @import url('./styles/colors.css');
  ```

  Keep that order: if your file comes first, Nave's values can win over yours. A colour you leave out has no value, and your build does not report it. The three shadows are black with an alpha; to change one, override its whole value. With no bundler, link `dist/no-colors.css`.

  `navecss-tokens validate` takes `--source` more than once and checks the files together, so a file that holds only your colours can pass:

  ```bash
  navecss-tokens validate --source=node_modules/@navecss/tokens/dist/no-colors.css --source=src/styles/colors.css
  ```

  `validate` from `@navecss/tokens/build` takes a list of paths as `source` for the same check.

  If you copied Nave's values into your own token file, you can delete the copies and import this stylesheet instead. Nave's spacing, sizes, corners and borders follow the root font size, so a copy in pixels and the token it came from differ on a page whose root is not 16px. "Your own colours" in the README has the whole setup.

### Patch Changes

- d53ebef: The build no longer refuses some valid saturated blue seeds, such as `#002dff` and `#0030ff`, with "Step 700 of the scale … is out of sRGB gamut". They now build like the blues around them.

  A seed outside sRGB is now always moved inside it. Before, some of these seeds were reported as "chroma reduced to fit sRGB" but stayed outside: some blues close to hue 264, such as `oklch(0.29 0.172 264.065)`, and some near-black colours at other hues, such as `oklch(0.0175 0.02 230.1)`. The same colours written in another form, such as `color(display-p3 …)`, were affected too.

  If you use one of these seeds, your colours change: the scale built from it has less chroma. For a near-black seed the drop can be large. With `oklch(0.0175 0.02 230.1)`, step 600 goes from a chroma of 0.0446 to 0.0252, and the largest drop found was 55%. You do not have to change anything, but if your build prints "chroma reduced to fit sRGB", check your colours after you update. Every other seed that built before gives the same colours, including every hex seed.

  `navecss-tokens build` now prints the seed it used without rounding it, and `resolvedSeed` from `@navecss/tokens/build` returns the same value. The rounded seed could land just outside sRGB, so building from it reported "chroma reduced to fit sRGB" again and could give slightly different colours. The printed seed now has more digits, and no colour changes because of this.

- 4232eff: The README now says what the build takes from `--seed`: the hue, and how strong the colour is. Each step's lightness is fixed, so do not expect the exact colour you pass at any step of the scale. A coloured seed is written out as `--nave-color-tint`.

## 0.8.0

No changes in this release.

## 0.7.0

No changes in this release.

## 0.6.0

No changes in this release.

## 0.5.0

### Minor Changes

- 9e4f9bc: The secondary action fill gains a hover and an active colour, so a secondary button can answer the
  pointer and a press the way a primary one does.

  `--nave-color-action-secondary-hover` is neutral 150 in light and 700 in dark, and
  `--nave-color-action-secondary-active` is neutral 200 in light and 850 in dark. A press is darker
  than rest in both schemes, and in dark the hover is the same step as the highlight fill
  (`action.highlight`). They change the fill only: the text on them stays `content.primary` and the
  identifying border stays `border.control`, as on the resting fill. Both follow the tint, and the
  achromatic branch leaves them as they are. Their text pairs (`content.primary` on each) are
  declared and checked by the build.

  `ColorPropertyName` gains both names. Nothing that shipped changes.

### Patch Changes

- f32850c: A side-effect import of a CSS entry point, such as `import '@navecss/tokens/css'` or `import '@navecss/core'`, now type-checks under TypeScript's default side-effect import check. TypeScript 6 refused it with error 2882 because the entry point named a stylesheet and no declaration file. Each CSS-only export now names a declaration file that exports nothing, next to the stylesheet it opens.

## 0.4.0

### Minor Changes

- 2b2399c: Two new semantic colours: a fill for a control under the pointer, the keyboard or a press, and a
  scrim for behind a modal panel.

  `--nave-color-action-highlight` is a neutral fill for a control under the pointer, the keyboard or a
  press: a highlighted list or menu item, or a ghost button. It is never the only cue for focus or for
  a state such as selected, checked, open or current, and it is not for disabled controls. Its text
  pairs (`content.primary` and `content.secondary` on it) are declared and checked by the build.

  `--nave-color-backdrop-modal` is the scrim behind a fully modal panel: neutral 950 at an alpha of
  0.3 in light and 0.6 in dark. It is the one colour in the set that is translucent, so the build
  refuses to declare it in any contrast pair. Use it only behind a fully modal panel, over a page the
  reader cannot reach, and never under text, a control or a focus indicator the reader can reach.

  `ColorPropertyName` gains both names. Nothing that shipped changes.

## 0.3.0

### Minor Changes

- 7eb53f5: Adds `--nave-border-width-mark` (2px), a stroke width for glyphs drawn in CSS such as check
  marks and indeterminate bars, so they can use their own width rather than the focus ring's. Nothing
  in Nave draws such a glyph yet, so no existing output changes. The documented colour pairs also
  grow to cover text and controls on the raised and overlay surfaces: `content.primary`,
  `content.secondary`, `content.tertiary` and `content.link` as text, the
  `feedback.danger.foreground` text pair on the base, raised and overlay surfaces, and
  `action.primary` and `feedback.danger` as non-text against the raised and overlay surfaces.

  Nave's own build, the one that produces the stylesheet this package ships, now checks a contrast
  floor for each of those pairs on Nave's default colours. The build you run yourself
  (`navecss-tokens build`, and `build()` from `@navecss/tokens/build`) is unchanged: it checks no
  contrast for a palette built from your own seed, and checking that palette is still yours.

  `--nave-radius-control`'s description now says it also covers popovers, menus and select lists
  anchored to a control.

### Patch Changes

- 5f01e71: The README no longer says a check run in a consumer's build "reports" its findings. The consumer build
  runs one contrast check and discards its result. The sentence now says that no contrast check this
  entry point runs over a consumer's values can fail the build, and that none prints or returns a
  result. No behaviour changes.
- fef6ecf: The comment at the head of the generated theming block now names the package whose README it points
  at: `See the @navecss/tokens README ("Theming").` It used to say "this package's README", which was
  true in `@navecss/tokens/css` and wrong where the same text now ships, inside `@navecss/core`'s
  single-file stylesheet. No rule, property or value changes.

## 0.2.0

### Minor Changes

- 314680e: `@navecss/tokens` (and `@navecss/tokens/js`) now exports a type, `ColorPropertyName`: the union of every `--nave-color-*` custom-property name the stylesheet defines, the `--nave-color-tint` seed included. Use it to type-check a colour property name you pass to `element.style.setProperty()`, `getPropertyValue()` or your own override tooling, so a typo or a name the stylesheet no longer defines fails at compile time instead of silently doing nothing. It is a type only: nothing is added to `tokens` or to any runtime export, and colour values stay in `@navecss/tokens/css`, where the browser resolves them for the active colour scheme. `TokenName` and `TokenValue` are unchanged, and no name belongs to both `TokenName` and `ColorPropertyName`; write `TokenName | ColorPropertyName` for every typed Nave name.
- d88fc5c: This release refuses some input that 0.1.1 accepted, so an `extend` map or a DTCG source that built on 0.1.1 can now fail the build. Before upgrading, check yours for the shapes listed below.

  `@navecss/core`: `navePlugin({ extend })` now validates your atoms when the plugin is created; 0.1.1 did not check their CSS strings at all and emitted them as written. Every declaration, pseudo selector key and `media`/`container` condition in an `extend` atom must parse as exactly that one CSS construct, or the build fails with an error naming the atom, even if no `@nave` directive uses it. Newly refused: a value that ends its declaration or rule and starts another (`red; background: blue`), a value ending in `;`, and a value carrying a CSS comment, even a closed one (`red /* note */`). Still accepted: a `;`, `{` or `/*` inside a string or a `url()`, leading or trailing whitespace, and `!important`. A comment in a pseudo selector key is accepted and now read as a comment: 0.1.1 took an `&` inside one (`/* note & */:hover`) as the key's anchor, so it matched a descendant instead of the same element, and split the key at a comma inside a comment.

  `@navecss/tokens`: the DTCG reader (`navecss-tokens build`, and `build()` from `@navecss/tokens/build`) now refuses these source shapes, all accepted by 0.1.1, with an error naming the token:

  - A key starting with `$` other than the metadata keys (`$value`, `$type`, `$description`, `$extensions`, `$deprecated`, `$ref`). 0.1.1 skipped it along with everything under it. `$root` and `$extends` (DTCG 2025.10 §6.2, §6.4) are named as not supported yet, with how to convert them.
  - A key containing a `.`, which a DTCG 2025.10 name may not contain (§5.1.1). A lone one used to build; one that coincides with a nested path (`"b.c"` in `a`, and `c` in `a.b`) could not be told apart from it.
  - A token that also has child tokens. 0.1.1 dropped the children.
  - A raw string value containing `;` or `/*`. 0.1.1 wrote it into the generated CSS as is.
  - An alias chain longer than 1000 links. 0.1.1 overflowed the call stack.

  Also in `@navecss/tokens`:

  - `build --out` pointing at an existing file (or a similar path conflict), and a broken install (the package's own built manifest missing), now exit 2 with a message naming the problem instead of 1 with a raw filesystem error; `build()` and `validate()` reject with the exported `UsageError`. Other write failures still surface as themselves.
  - A CLI flag given twice is now refused instead of silently using the last value.
  - In the generated CSS, the `layer` (stacking-order) tokens register as `<integer>` instead of `<number>`, so a fractional override can no longer produce an invalid `z-index`, and the neutral ramp pins its alpha to `1`, so a semi-transparent `--nave-color-tint` no longer makes every neutral surface semi-transparent.

### Patch Changes

- 9695371: Parsing a theming seed and scanning a `validate --source` stylesheet no longer slow down sharply on unusual input. A `--seed` colour whose channel list held a very long run of spaces or tabs between two values took time growing with the square of that run, and so did a stylesheet passed to `navecss-tokens validate --source` (or to `validate()` from `@navecss/tokens/build`) containing a very long run of dashes or many unclosed `/*` comments. All three now take time in proportion to the input. `validate` also no longer counts a name that only appears inside a longer one, such as `--primary` in `.btn--primary:hover`, as a declared custom property; a real declaration such as `--nave-color-surface-base: white` is read exactly as before.

## 0.1.1

### Patch Changes

- 180a423: `navecss-tokens build` now warns when the installed `@navecss/core` is not the version this package's core contract was recorded against, the same check `navecss-tokens validate` already made. Until now `build` finished normally in that case and said nothing about the mismatch, although the `tokens.css` it wrote could be missing custom-property names the installed `@navecss/core` reads. The warning goes to stderr, alongside the usual `Built from seed` summary on stdout, and names both versions. It is advisory only: `build`'s exit code never changes because of it, and no warning is printed when no `@navecss/core` is installed or its version cannot be read. Called through the JavaScript API, `build()` prints nothing and returns the same fact as `versionSkew` (`recorded`, `installed` and `producerName`), which is `undefined` when the versions match or cannot be compared. `@navecss/tokens/build` also exports `formatVersionSkewFact(producerName, versionSkew)`, which turns that field into the same description of the mismatch the command prints; its wording may change in any release, so decide what to do from the field, not from the text. `validate`'s version-skew message now names the core contract this package ships instead of "this manifest"; what it reports is unchanged.
