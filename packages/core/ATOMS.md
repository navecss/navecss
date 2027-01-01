# ATOMS.md

Generated from `src/atoms.ts` and `src/token-atoms.ts`; do not edit by hand.

Every built-in atom Nave ships: the name as written in `@nave` and `cx()`, the global class
it emits, the declarations it applies, and its pseudo-class, `@media` or `@container`
variants, if any.

## Display

| Atom          | Class               | Declarations             | Variants |
| ------------- | ------------------- | ------------------------ | -------- |
| `flex`        | `nave-flex`         | `display: flex;`         | —        |
| `inlineFlex`  | `nave-inline-flex`  | `display: inline-flex;`  | —        |
| `grid`        | `nave-grid`         | `display: grid;`         | —        |
| `block`       | `nave-block`        | `display: block;`        | —        |
| `inlineBlock` | `nave-inline-block` | `display: inline-block;` | —        |
| `hidden`      | `nave-hidden`       | `display: none;`         | —        |

## Flex

| Atom             | Class                  | Declarations                           | Variants |
| ---------------- | ---------------------- | -------------------------------------- | -------- |
| `flexCol`        | `nave-flex-col`        | `flex-direction: column;`              | —        |
| `flexWrap`       | `nave-flex-wrap`       | `flex-wrap: wrap;`                     | —        |
| `itemsCenter`    | `nave-items-center`    | `align-items: center;`                 | —        |
| `itemsStart`     | `nave-items-start`     | `align-items: flex-start;`             | —        |
| `itemsEnd`       | `nave-items-end`       | `align-items: flex-end;`               | —        |
| `justifyCenter`  | `nave-justify-center`  | `justify-content: center;`             | —        |
| `justifyBetween` | `nave-justify-between` | `justify-content: space-between;`      | —        |
| `justifyEnd`     | `nave-justify-end`     | `justify-content: flex-end;`           | —        |
| `flexGrow`       | `nave-flex-grow`       | `flex-grow: 1;`                        | —        |
| `flexShrink0`    | `nave-flex-shrink0`    | `flex-shrink: 0;`                      | —        |
| `gap`            | `nave-gap`             | `gap: var(--nave-spacing-content-md);` | —        |

## Position

| Atom        | Class             | Declarations          | Variants |
| ----------- | ----------------- | --------------------- | -------- |
| `relative`  | `nave-relative`   | `position: relative;` | —        |
| `absolute`  | `nave-absolute`   | `position: absolute;` | —        |
| `insetFull` | `nave-inset-full` | `inset: 0;`           | —        |

## Sizing

| Atom    | Class         | Declarations    | Variants |
| ------- | ------------- | --------------- | -------- |
| `wFull` | `nave-w-full` | `width: 100%;`  | —        |
| `hFull` | `nave-h-full` | `height: 100%;` | —        |
| `minW0` | `nave-min-w0` | `min-width: 0;` | —        |

## Typography

| Atom              | Class                    | Declarations                                                                                                                                                                                    | Variants                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `truncate`        | `nave-truncate`          | `overflow: hidden;`<br>`text-overflow: ellipsis;`<br>`white-space: nowrap;`                                                                                                                     | —                                                                                                                                                                                                                                                                                                                                         |
| `srOnly`          | `nave-sr-only`           | `position: absolute;`<br>`width: 1px;`<br>`height: 1px;`<br>`padding: 0;`<br>`margin: -1px;`<br>`overflow: hidden;`<br>`clip-path: inset(50%);`<br>`white-space: nowrap;`<br>`border-width: 0;` | —                                                                                                                                                                                                                                                                                                                                         |
| `srOnlyFocusable` | `nave-sr-only-focusable` | `position: absolute;`<br>`width: 1px;`<br>`height: 1px;`<br>`padding: 0;`<br>`margin: -1px;`<br>`overflow: hidden;`<br>`clip-path: inset(50%);`<br>`white-space: nowrap;`<br>`border-width: 0;` | `:focus-visible` — `position: static;`<br>`width: auto;`<br>`height: auto;`<br>`margin: 0;`<br>`overflow: visible;`<br>`clip-path: none;`<br>`white-space: normal;`<br>`:focus-within` — `position: static;`<br>`width: auto;`<br>`height: auto;`<br>`margin: 0;`<br>`overflow: visible;`<br>`clip-path: none;`<br>`white-space: normal;` |
| `noWrap`          | `nave-no-wrap`           | `white-space: nowrap;`                                                                                                                                                                          | —                                                                                                                                                                                                                                                                                                                                         |
| `breakWord`       | `nave-break-word`        | `overflow-wrap: break-word;`                                                                                                                                                                    | —                                                                                                                                                                                                                                                                                                                                         |
| `textLeft`        | `nave-text-left`         | `text-align: left;`                                                                                                                                                                             | —                                                                                                                                                                                                                                                                                                                                         |
| `textCenter`      | `nave-text-center`       | `text-align: center;`                                                                                                                                                                           | —                                                                                                                                                                                                                                                                                                                                         |
| `textRight`       | `nave-text-right`        | `text-align: right;`                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                         |

## Interaction

| Atom            | Class                 | Declarations                                                                                                              | Variants                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `interactive`   | `nave-interactive`    | `cursor: pointer;`<br>`-webkit-user-select: none;`<br>`user-select: none;`<br>`-webkit-tap-highlight-color: transparent;` | —                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `focusRing`     | `nave-focus-ring`     | `outline: none;`                                                                                                          | `:focus-visible` — `outline-style: solid;`<br>`outline-width: var(--nave-border-width-focus, round(down, max(2px, 0.125rem), 1px));`<br>`outline-color: var(--nave-color-border-focus, currentColor);`<br>`outline-offset: round(down, max(2px, 0.125rem), 1px);`                                                                                                                                                                                              |
| `disabledState` | `nave-disabled-state` | —                                                                                                                         | `:disabled, [aria-disabled="true"]` — `color: var(--nave-color-content-disabled);`<br>`border-color: var(--nave-color-border-disabled);`<br>`pointer-events: none;`<br>On the aria-disabled branch the element stays focusable by design: this atom only blocks pointer activation (pointer-events: none), so the component's own activation handler must also check the attribute and no-op on Enter and Space, since CSS cannot prevent keyboard activation. |

## Visual

| Atom             | Class                  | Declarations                                                                  | Variants |
| ---------------- | ---------------------- | ----------------------------------------------------------------------------- | -------- |
| `rounded`        | `nave-rounded`         | `border-radius: var(--nave-radius-control);`                                  | —        |
| `roundedCard`    | `nave-rounded-card`    | `border-radius: var(--nave-radius-card);`                                     | —        |
| `roundedFull`    | `nave-rounded-full`    | `border-radius: var(--nave-radius-full);`                                     | —        |
| `border`         | `nave-border`          | `border: var(--nave-border-width-sm) solid var(--nave-color-border-default);` | —        |
| `overflowHidden` | `nave-overflow-hidden` | `overflow: hidden;`                                                           | —        |
| `overflowAuto`   | `nave-overflow-auto`   | `overflow: auto;`                                                             | —        |

## Transition

| Atom         | Class             | Declarations                                                                                                                                                                                                        | Variants |
| ------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `transition` | `nave-transition` | `transition-property: color, background-color, border-color, opacity, box-shadow;`<br>`transition-duration: var(--nave-motion-duration-base);`<br>`transition-timing-function: var(--nave-motion-easing-standard);` | —        |

## Containment

| Atom        | Class            | Declarations                   | Variants |
| ----------- | ---------------- | ------------------------------ | -------- |
| `container` | `nave-container` | `container-type: inline-size;` | —        |

## Responsive

| Atom                    | Class                           | Declarations | Variants                                              |
| ----------------------- | ------------------------------- | ------------ | ----------------------------------------------------- |
| `hidePhoneOnly`         | `nave-hide-phone-only`          | —            | `@media (width < 37.5em)` — `display: none;`          |
| `hideTabletPortraitUp`  | `nave-hide-tablet-portrait-up`  | —            | `@media (width >= 37.5em)` — `display: none;`         |
| `hideTabletLandscapeUp` | `nave-hide-tablet-landscape-up` | —            | `@media (width >= 56.25em)` — `display: none;`        |
| `hideDesktopUp`         | `nave-hide-desktop-up`          | —            | `@media (width >= 75em)` — `display: none;`           |
| `stackPhoneOnly`        | `nave-stack-phone-only`         | —            | `@media (width < 37.5em)` — `flex-direction: column;` |
| `wFullPhoneOnly`        | `nave-w-full-phone-only`        | —            | `@media (width < 37.5em)` — `width: 100%;`            |

## Gap

| Atom           | Class                 | Declarations                           | Variants |
| -------------- | --------------------- | -------------------------------------- | -------- |
| `gapContentXs` | `nave-gap-content-xs` | `gap: var(--nave-spacing-content-xs);` | —        |
| `gapContentSm` | `nave-gap-content-sm` | `gap: var(--nave-spacing-content-sm);` | —        |
| `gapContentMd` | `nave-gap-content-md` | `gap: var(--nave-spacing-content-md);` | —        |
| `gapContentLg` | `nave-gap-content-lg` | `gap: var(--nave-spacing-content-lg);` | —        |
| `gapContentXl` | `nave-gap-content-xl` | `gap: var(--nave-spacing-content-xl);` | —        |
| `gapLayoutXs`  | `nave-gap-layout-xs`  | `gap: var(--nave-spacing-layout-xs);`  | —        |
| `gapLayoutSm`  | `nave-gap-layout-sm`  | `gap: var(--nave-spacing-layout-sm);`  | —        |
| `gapLayoutMd`  | `nave-gap-layout-md`  | `gap: var(--nave-spacing-layout-md);`  | —        |
| `gapLayoutLg`  | `nave-gap-layout-lg`  | `gap: var(--nave-spacing-layout-lg);`  | —        |

## Padding

| Atom                     | Class                            | Declarations                                      | Variants |
| ------------------------ | -------------------------------- | ------------------------------------------------- | -------- |
| `paddingContentXs`       | `nave-padding-content-xs`        | `padding: var(--nave-spacing-content-xs);`        | —        |
| `paddingContentSm`       | `nave-padding-content-sm`        | `padding: var(--nave-spacing-content-sm);`        | —        |
| `paddingContentMd`       | `nave-padding-content-md`        | `padding: var(--nave-spacing-content-md);`        | —        |
| `paddingContentLg`       | `nave-padding-content-lg`        | `padding: var(--nave-spacing-content-lg);`        | —        |
| `paddingContentXl`       | `nave-padding-content-xl`        | `padding: var(--nave-spacing-content-xl);`        | —        |
| `paddingLayoutXs`        | `nave-padding-layout-xs`         | `padding: var(--nave-spacing-layout-xs);`         | —        |
| `paddingLayoutSm`        | `nave-padding-layout-sm`         | `padding: var(--nave-spacing-layout-sm);`         | —        |
| `paddingLayoutMd`        | `nave-padding-layout-md`         | `padding: var(--nave-spacing-layout-md);`         | —        |
| `paddingLayoutLg`        | `nave-padding-layout-lg`         | `padding: var(--nave-spacing-layout-lg);`         | —        |
| `paddingInlineContentXs` | `nave-padding-inline-content-xs` | `padding-inline: var(--nave-spacing-content-xs);` | —        |
| `paddingInlineContentSm` | `nave-padding-inline-content-sm` | `padding-inline: var(--nave-spacing-content-sm);` | —        |
| `paddingInlineContentMd` | `nave-padding-inline-content-md` | `padding-inline: var(--nave-spacing-content-md);` | —        |
| `paddingInlineContentLg` | `nave-padding-inline-content-lg` | `padding-inline: var(--nave-spacing-content-lg);` | —        |
| `paddingInlineContentXl` | `nave-padding-inline-content-xl` | `padding-inline: var(--nave-spacing-content-xl);` | —        |
| `paddingInlineLayoutXs`  | `nave-padding-inline-layout-xs`  | `padding-inline: var(--nave-spacing-layout-xs);`  | —        |
| `paddingInlineLayoutSm`  | `nave-padding-inline-layout-sm`  | `padding-inline: var(--nave-spacing-layout-sm);`  | —        |
| `paddingInlineLayoutMd`  | `nave-padding-inline-layout-md`  | `padding-inline: var(--nave-spacing-layout-md);`  | —        |
| `paddingInlineLayoutLg`  | `nave-padding-inline-layout-lg`  | `padding-inline: var(--nave-spacing-layout-lg);`  | —        |
| `paddingBlockContentXs`  | `nave-padding-block-content-xs`  | `padding-block: var(--nave-spacing-content-xs);`  | —        |
| `paddingBlockContentSm`  | `nave-padding-block-content-sm`  | `padding-block: var(--nave-spacing-content-sm);`  | —        |
| `paddingBlockContentMd`  | `nave-padding-block-content-md`  | `padding-block: var(--nave-spacing-content-md);`  | —        |
| `paddingBlockContentLg`  | `nave-padding-block-content-lg`  | `padding-block: var(--nave-spacing-content-lg);`  | —        |
| `paddingBlockContentXl`  | `nave-padding-block-content-xl`  | `padding-block: var(--nave-spacing-content-xl);`  | —        |
| `paddingBlockLayoutXs`   | `nave-padding-block-layout-xs`   | `padding-block: var(--nave-spacing-layout-xs);`   | —        |
| `paddingBlockLayoutSm`   | `nave-padding-block-layout-sm`   | `padding-block: var(--nave-spacing-layout-sm);`   | —        |
| `paddingBlockLayoutMd`   | `nave-padding-block-layout-md`   | `padding-block: var(--nave-spacing-layout-md);`   | —        |
| `paddingBlockLayoutLg`   | `nave-padding-block-layout-lg`   | `padding-block: var(--nave-spacing-layout-lg);`   | —        |

## Background color

| Atom                           | Class                                  | Declarations                                          | Variants |
| ------------------------------ | -------------------------------------- | ----------------------------------------------------- | -------- |
| `backgroundColorSurfaceBase`   | `nave-background-color-surface-base`   | `background-color: var(--nave-color-surface-base);`   | —        |
| `backgroundColorSurfaceRaised` | `nave-background-color-surface-raised` | `background-color: var(--nave-color-surface-raised);` | —        |

## Text color

| Atom                    | Class                          | Declarations                                  | Variants |
| ----------------------- | ------------------------------ | --------------------------------------------- | -------- |
| `colorContentPrimary`   | `nave-color-content-primary`   | `color: var(--nave-color-content-primary);`   | —        |
| `colorContentSecondary` | `nave-color-content-secondary` | `color: var(--nave-color-content-secondary);` | —        |
| `colorContentLink`      | `nave-color-content-link`      | `color: var(--nave-color-content-link);`      | —        |

## Font size

| Atom          | Class                | Declarations                            | Variants |
| ------------- | -------------------- | --------------------------------------- | -------- |
| `fontSizeXs`  | `nave-font-size-xs`  | `font-size: var(--nave-font-size-xs);`  | —        |
| `fontSizeSm`  | `nave-font-size-sm`  | `font-size: var(--nave-font-size-sm);`  | —        |
| `fontSizeMd`  | `nave-font-size-md`  | `font-size: var(--nave-font-size-md);`  | —        |
| `fontSizeLg`  | `nave-font-size-lg`  | `font-size: var(--nave-font-size-lg);`  | —        |
| `fontSizeXl`  | `nave-font-size-xl`  | `font-size: var(--nave-font-size-xl);`  | —        |
| `fontSize2xl` | `nave-font-size-2xl` | `font-size: var(--nave-font-size-2xl);` | —        |
| `fontSize3xl` | `nave-font-size-3xl` | `font-size: var(--nave-font-size-3xl);` | —        |
| `fontSize4xl` | `nave-font-size-4xl` | `font-size: var(--nave-font-size-4xl);` | —        |

## Font weight

| Atom                 | Class                       | Declarations                                     | Variants |
| -------------------- | --------------------------- | ------------------------------------------------ | -------- |
| `fontWeightRegular`  | `nave-font-weight-regular`  | `font-weight: var(--nave-font-weight-regular);`  | —        |
| `fontWeightMedium`   | `nave-font-weight-medium`   | `font-weight: var(--nave-font-weight-medium);`   | —        |
| `fontWeightSemibold` | `nave-font-weight-semibold` | `font-weight: var(--nave-font-weight-semibold);` | —        |
| `fontWeightBold`     | `nave-font-weight-bold`     | `font-weight: var(--nave-font-weight-bold);`     | —        |

## Shadow

| Atom              | Class                    | Declarations                             | Variants |
| ----------------- | ------------------------ | ---------------------------------------- | -------- |
| `boxShadowRaised` | `nave-box-shadow-raised` | `box-shadow: var(--nave-shadow-raised);` | —        |

## Border side

| Atom               | Class                     | Declarations                                                                              | Variants |
| ------------------ | ------------------------- | ----------------------------------------------------------------------------------------- | -------- |
| `borderBlockStart` | `nave-border-block-start` | `border-block-start: var(--nave-border-width-sm) solid var(--nave-color-border-default);` | —        |
| `borderBlockEnd`   | `nave-border-block-end`   | `border-block-end: var(--nave-border-width-sm) solid var(--nave-color-border-default);`   | —        |

## Page layout

| Atom                | Class                       | Declarations                                                                                      | Variants |
| ------------------- | --------------------------- | ------------------------------------------------------------------------------------------------- | -------- |
| `marginInlineAuto`  | `nave-margin-inline-auto`   | `margin-inline: auto;`                                                                            | —        |
| `maxWidthPageProse` | `nave-max-width-page-prose` | `max-width: var(--nave-size-page-prose);`                                                         | —        |
| `maxWidthPageWide`  | `nave-max-width-page-wide`  | `max-width: var(--nave-size-page-wide);`                                                          | —        |
| `gridAutoFill`      | `nave-grid-auto-fill`       | `grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--nave-size-column-card)), 1fr));` | —        |

## What each color is for

"Declared with" lists the color pairs `@navecss/tokens` declares for text. Nave's build measures the declared pairs on the values Nave ships, and stops if one falls below Nave's own floor. A combination that is not declared is not measured. If you change a token's value or the seed, the contrast of the result is yours to check.

No text atom is declared on `surface.inverse`, the background of a `@navecss/base-ui` tooltip.

| Atom                           | What the color is for                                                                                                      | Declared with                                                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `border`                       | Decorative dividers and card edges. Not a control boundary: use `--nave-color-border-control` for that.                    | —                                                                                                        |
| `backgroundColorSurfaceBase`   | Page background.                                                                                                           | `content.primary`, `content.secondary`, `content.tertiary`, `content.link`, `feedback.danger.foreground` |
| `backgroundColorSurfaceRaised` | Background of cards and panels that sit above the page.                                                                    | `content.primary`, `content.secondary`, `content.tertiary`, `content.link`, `feedback.danger.foreground` |
| `colorContentPrimary`          | Default text color.                                                                                                        | `surface.base`, `surface.raised`, `surface.sunken`, `surface.overlay`, `action.highlight`                |
| `colorContentSecondary`        | Supporting text, such as captions and notes.                                                                               | `surface.base`, `surface.raised`, `surface.overlay`, `action.highlight`                                  |
| `colorContentLink`             | Do not distinguish a link by colour alone. Nave's own examples keep a non-colour distinction wherever this token is shown. | `surface.base`, `surface.raised`, `surface.overlay`                                                      |
| `borderBlockStart`             | Decorative dividers and card edges. Not a control boundary: use `--nave-color-border-control` for that.                    | —                                                                                                        |
| `borderBlockEnd`               | Decorative dividers and card edges. Not a control boundary: use `--nave-color-border-control` for that.                    | —                                                                                                        |

## Pairing notes

- `truncate`: pairs with `minW0` on a flex or grid child, or the text never has a width to truncate against
