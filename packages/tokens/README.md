# @navecss/tokens

> DTCG 2025.10 design tokens for Nave, built by a first-party DTCG 2025.10 reader.

## Installation

```bash
pnpm add @navecss/tokens
```

## Requirements

- **Browsers: Chrome and Edge 125, Firefox 128, Safari 18 (Baseline 2024).** Every semantic colour in the stylesheet is a `light-dark()` pair, and most of them are also derived with relative colour syntax. An older browser drops whichever of them it does not support, without an error: surfaces and text lose their colours. Your CSS build has to target the same floor, or it rewrites `light-dark()` into an emulation that a `color-scheme` set from script, or on part of the page, does not switch. [Why this floor, and how to set your build's target](https://github.com/navecss/navecss/blob/main/docs/04-adr/0005-browser-floor.md).
- **A resolver that reads `exports` maps.** Every entry point, `@navecss/tokens/css` included, is reachable only through the package's `exports` map: there is no `main` field to fall back on.
- **ES modules, with no CommonJS build.** The JavaScript entry points load through `import`, and also through `require()`, which Node 22.18 supports for ES modules. In TypeScript, set `moduleResolution` to `bundler`, `node16` or `nodenext`; under `node10` the types are not found.
- **Node 22.18 or later.**

## Setup

```css
/* app.css */
@import url('@navecss/tokens/css');
```

This emits the token layer's custom properties (`--nave-*`) inside `@layer tokens.defaults`. Keep the `/css`: unlike `@navecss/core`, whose bare package name is its stylesheet, the bare `@navecss/tokens` is the JavaScript entry point. `@navecss/core` imports this automatically; install `@navecss/tokens` on its own only if you are building without `@navecss/core` (for example, with Radix UI, or with [`@navecss/base-ui`](https://github.com/navecss/navecss/tree/main/packages/base-ui#readme), which styles Base UI's components from these tokens and does not need core).

## What ships

- **Colour** — the semantic colours consumers use (`action`, `content`, `surface`, `border`, `feedback`, a scrim for behind a modal panel (`backdrop`), and foregrounds for the primary action and the feedback roles), each with a light and a dark value through `light-dark()`. The `neutral`, `primary` and `danger` scales they are derived from stay inside the build: no step of them is emitted as a custom property. The neutral colours re-hue live from one custom property, under Theming below.
- **Typography, spacing, size, shape, shadow, motion, z-index, opacity** — the rest of the token taxonomy, authored once in `tokens.json` and compiled by the first-party DTCG 2025.10 reader.
- **Breakpoints** — a JS-only export (`@navecss/tokens/breakpoints`): custom properties cannot hold media-query ranges, so these ship as typed constants and prebuilt Level 4 media-query strings instead.

Every custom property the stylesheet declares is listed in [TOKENS.md](./TOKENS.md).

### Sizes follow the root font size

Font sizes, control and icon sizes, spacing, radii (except the fully round one) and shadows are in `rem`, so they follow the page's root font size. Border widths, the focus ring's included, follow it in whole pixels and never go below their size at a 16px root: `--nave-border-width-focus` is `round(down, max(2px, 0.125rem), 1px)`.

If your page sets `html { font-size: 62.5% }`, `1rem` is 10px, so `--nave-spacing-content-md` is 10px rather than 16px. On such a page, set the `rem` tokens you use in `@layer overrides` to their pixel size divided by 10, as in `--nave-spacing-content-md: 1.6rem`.

An override of one of these sizes needs a unit, on zero too: write `0px`, not `0`.

## The format this reads

`tokens.json` is written to the Design Tokens Format Module 2025.10, a Final Community Group Report published on 28 October 2025. It is a community specification rather than a standards-track one, and this package implements it without claiming conformance, certification or endorsement.

**The reader reads that one revision.** The format had a pre-stable draft for years, which wrote a dimension as `"16px"`, a font weight as `"400"` and a shadow layer's offsets as CSS strings, and that is still what most token tooling exports. A file in the draft shape is refused rather than guessed at: the refusal names every node in one run, says what the file is, and gives the edit each node needs for its own type. There is no second accepted shape, because a value that could be read either way is a value that can be read wrongly in silence.

**One stated deviation, and it is in the source too.** 90 of this package's 93 tokens conform to that revision. `letterSpacing.tight`, `.normal` and `.wide` carry the unit `em`, which the format's `dimension` unit set (`px` and `rem`) does not include. `em` is lawful CSS and is the right unit for tracking, since it resolves against the element's own font size; converting the three would change what renders, so the deviation is stated rather than the value changed. The cost is real: a strict third-party reader will reject those three.

**A smallest size is not in the value.** The format's `dimension` holds one number and one unit, so a border width carries its `rem` size in `$value` and a pixel step under `$extensions`:

```json
{
  "$type": "dimension",
  "$value": { "value": 0.125, "unit": "rem" },
  "$extensions": { "dev.navecss.pixelStep": 1 }
}
```

The build writes that as `round(down, max(2px, 0.125rem), 1px)`: whole pixels, never below the size at a 16px root. The key works in a source of your own, on a positive `rem` dimension whose size at a 16px root is a multiple of the step. A tool that does not know the key reads `0.125rem`, the same size at a 16px root, with no smallest size.

## Exports

| Export                          | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@navecss/tokens`               | JS entry point — the typed constants described under `@navecss/tokens/js` below. Not a CSS entry: `@import url('@navecss/tokens/css')` is the stylesheet                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `@navecss/tokens/css`           | The generated stylesheet — `@import url('@navecss/tokens/css')`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `@navecss/tokens/no-colors`     | The same stylesheet without the colours, for a project with its own palette: see [Your own colours](#your-own-colours)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `@navecss/tokens/js`            | Typed ESM token constants — the DTCG 2025.10 token set; every `--nave-color-*` custom property (the `--nave-color-tint` seed included) ships as a value in the stylesheet above and not through this export, but its NAME is typed here as `ColorPropertyName`, exported alongside `TokenName`/`TokenValue` and disjoint from them. Each value is the string or number the stylesheet declares, not a size in pixels                                                                                                                                                                                                                                                                                                                                                                        |
| `@navecss/tokens/breakpoints`   | Breakpoint values, em conversions, media strings                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `@navecss/tokens/core-contract` | The shipped core-contract manifest, as JSON, for a token layer you generate yourself and load through `@navecss/core/no-tokens`: `tokens` lists the `--nave-*` names it must declare, and `tokenAtoms` the names each token atom reads, which it needs only if you use that atom. Both are generated from `@navecss/core`'s own source rather than listed by hand, and not for the color namespace alone. Import it with `with { type: 'json' }`. A clean check against it means those names are present rather than that your token set is complete; for what else it does and does not establish, read the header comment in `@navecss/core/no-tokens`. A validator reading the manifest directly should refuse a `formatVersion` higher than it understands, rather than mis-reading it. |
| `@navecss/tokens/build`         | The token build as a JavaScript API: `build` and `validate`, the two operations the `navecss-tokens` binary wraps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@navecss/tokens/tokens.json`   | The DTCG 2025.10 token source this package ships, the one `build` reads when given no `--source` — a starting point for writing your own (`--source`, below)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## Theming

Re-hue the neutral colours with one custom property, no build step required:

```css
@layer overrides {
  :root {
    --nave-color-tint: oklch(0.6 0.2 250);
  }
}
```

Changing this changes everything Nave derives from it. The contrast of the resulting palette follows from what you set, and checking it is yours.

The neutral surface re-hues live, and so does the text set on the primary action and on danger (`--nave-color-on-action-primary` and `--nave-color-on-feedback-danger`), which is neutral too. The accent does not move: the primary action, links, the focus ring and the danger colours stay exactly as shipped. [TOKENS.md](./TOKENS.md) marks every colour that follows the tint. Moving the accent is a re-seed, which runs through the build below.

Re-seeding, per-step overrides and bringing your own token source all run through the build below.

## Your own colours

If your project has its own palette, `@navecss/tokens/no-colors` gives it every other Nave token: type, spacing, sizes, borders, radii, shadows, opacity, z-index and motion. You write the colours. The rest keeps following Nave when you upgrade.

```css
/* app.css */
@import url('@navecss/core/no-tokens');
@import url('@navecss/tokens/no-colors');
@import url('./styles/colors.css');
```

```css
/* styles/colors.css */
@layer tokens.presets {
  :root {
    color-scheme: light dark;
    --nave-color-surface-base: light-dark(#ffffff, #16181d);
    --nave-color-content-primary: light-dark(#16181d, #f2f3f5);
    /* ...and the rest of your colours */
  }
}
```

Changing this changes everything Nave derives from it. The contrast of the resulting palette follows from what you set, and checking it is yours.

Keep the imports in that order. Nave's `@layer` order has to be the first your page sees, and both Nave files start with it. If your file comes first, Nave's values can win over yours. Without `@navecss/core`, leave its line out.

Your file supplies:

- **The colours.** [TOKENS.md](./TOKENS.md#colour) lists the names. Skip `--nave-color-tint`: only Nave's own colours read it.
- **`color-scheme`.** This stylesheet sets no `color-scheme`. Set it on the root element in your own layer, to the schemes your values support: `light dark` if they carry light and dark values, `light` if they are light only, and `dark` if they are dark only. Until something on the page sets it, `light-dark()` resolves to its light value whatever the browser prefers. [The header of `@navecss/core/no-tokens`](https://github.com/navecss/navecss/blob/main/packages/core/src/no-tokens.css) says more.
- **Any other token you want different**, such as the fonts. The three shadows are black with an alpha, whatever your palette: to change one, override its whole value. They barely show on a dark surface, so give raised surfaces a lighter colour there, as Nave's palette does.

Under `prefers-reduced-motion: reduce`, this stylesheet sets the `fast`, `base` and `slow` durations to `0.01ms`. A duration you set in `tokens.presets` replaces that value too, so set yours to `0.01ms` inside the same media query.

A colour you leave out has no value, and your build does not report it. This lists the missing ones that core needs:

```bash
navecss-tokens validate --source=node_modules/@navecss/tokens/dist/no-colors.css --source=src/styles/colors.css
```

`validate` checks the names `@navecss/core` reads. `@navecss/base-ui` reads more colours, and `validate` does not report the ones you have not declared. With that package, write the whole list.

For the names your own CSS reads, [`@navecss/stylelint-config`](https://github.com/navecss/navecss/tree/main/packages/stylelint-config#declared-custom-properties) reports the ones neither file declares, once its rule names both:

```json
{
  "rules": {
    "@navecss/declared-custom-properties": [
      true,
      { "stylesheet": ["@navecss/tokens/no-colors", "./src/styles/colors.css"] }
    ]
  }
}
```

Left at its default, the rule reads `@navecss/tokens/css`, which declares every colour, so it misses the ones you forgot.

## Building your own tokens

This package ships a build you run yourself. Give it a seed colour and it
regenerates the whole token layer from that colour, into a directory you commit.

```json
{
  "scripts": {
    "tokens": "navecss-tokens build --seed=#2f6feb --out=src/styles/nave"
  }
}
```

Changing this changes everything Nave derives from it. The contrast of the resulting palette follows from what you set, and checking it is yours.

The seed sets the hue, and how strong the colour is. Each step's lightness is fixed, the same for every seed, so do not expect to find the exact colour you pass at any step of the scale. The build does write a coloured seed down, as `--nave-color-tint`, which is where the greys take their hue from.

Two subcommands, four flags, and no configuration file: the build discovers no
configuration — it searches no directory and reads no config file.

| flag          | subcommand          | what it takes                                                                                                                                                                                                               |
| ------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--seed`      | `build`             | **Required.** The colour everything is derived from, as `#rrggbb`, `rgb()`, `hsl()`, `oklch()`, `lab()`, `lch()` or `color()` (`srgb` or `display-p3`)                                                                      |
| `--out`       | `build`             | **Required.** The directory the generated files are written to                                                                                                                                                              |
| `--source`    | `build`, `validate` | A DTCG 2025.10 `.json` token source. `build` defaults to the one this package ships; `validate` requires it, also accepts a stylesheet you already built, and takes it more than once to check several stylesheets together |
| `--overrides` | `build`             | A JSON file pinning individual ramp steps, keyed by scale (`primary`, `danger` or `neutral`) then step number, to a chroma: `{ "primary": { "500": 0.11 } }`                                                                |

Write `--flag=value` and not `--flag value`. A `#rrggbb` seed passed as a
separate word begins a shell comment, so the rest of the command is discarded
and you get a usage error rather than a wrong colour.

0.1.0 ships no consumer contrast-threshold input. No flag of this entry point sets one, and the build reads none. This is the absence of an input, not a limit on the consumer: a consumer may hold whatever contrast target they choose and check their palette against it with their own tooling. No contrast check this entry point runs over a consumer's values can fail the build, and none prints or returns a result. A consumer-settable target is deliberately out of 0.1.0 rather than overlooked.

```bash
navecss-tokens validate --source=src/styles/nave/tokens.css
```

`validate` checks a token source, or a stylesheet you built yourself, against
the core contract: the `--nave-*` custom-property names `@navecss/core` requires,
not the color ones alone. It reports the names in that contract your source
does not declare, and it checks nothing else, so a clean run means those names
are present rather than that your token set is complete.

Some names are read only by token atoms: `--nave-spacing-content-lg` is one, and
`paddingContentLg` reads it. When your source lacks such a name, `validate` and `build`
print a note with the name and the atoms that read it. That is fine unless the
project uses one of those atoms, and it does not change the exit code. From
JavaScript, `build()` returns the same list as `undeclaredAtomTokens`.

Both operations are also a JavaScript API, exported as `@navecss/tokens/build`,
for a build system that would rather call a function than spawn a process.

The exit code is `0` when the run succeeded and `1` when the work failed on its
merits. `2` is not a verdict on your tokens at all: a run that exits `2`
reports none, so read `2` as no answer rather than as a bad one. `1` is also
where a failure the tool has no more specific code for ends up, so a `1` always
means the run failed and does not always mean your tokens did. Either way the
message says what happened, and the code is what a script branches on.
