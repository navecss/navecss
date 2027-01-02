---
name: navecss
description: 'Reference for Nave — the @nave at-rule, cx()/cx.raw(), --nave-* custom
  properties and the @layer order — so an agent applies existing atoms and tokens instead
  of inventing new CSS.'
---

# navecss

An index of Nave’s vocabulary for a coding agent: every built-in atom, every `--nave-*`
custom property, the layer order, and the idiom that applies them. See
[ATOMS.md](../../ATOMS.md) for the same atom table alone, and
[Theming](https://github.com/navecss/navecss/blob/main/README.md#theming) for how a project
changes the seed colour and everything derived from it.

## Using `@nave` and `var(--nave-*)`

Apply built-in atoms with the `@nave` at-rule inside a CSS rule; read values through
`var(--nave-*)`. Use a token atom such as `paddingContentMd` in `@nave` only to move a `cx()`
list there as it is. Both vocabularies are closed sets: the built-in atom names and the
`--nave-*` names are exactly the ones on this page.
An atom name that is neither on this page nor in the project’s own `navePlugin({ extend })`
configuration is not used, and a `--nave-*` name not on this page is not used either:
when the name you need does not exist, say so rather than invent one.
An undeclared `--nave-*` name renders nothing; `@navecss/stylelint-config` reports it.

Atoms a project registers through `navePlugin({ extend })` are not listed on this page.
They are valid in `@nave` only, never in `cx()`, and they live in that project’s own
`navePlugin({ extend })` configuration, so look for them there
(their shape is in [CONSUMER-ATOMS.md](../../CONSUMER-ATOMS.md)).
Where one shares a built-in atom’s name,
`@nave` applies the project’s atom and `cx()` still returns the built-in,
so the declarations this page shows for that name are not what `@nave` applies there.

```css
/* button.module.css */
@layer components.consumer {
  .root {
    @nave interactive focusRing transition;
    background: var(--nave-color-action-primary);
    color: var(--nave-color-on-action-primary);
    padding: var(--nave-spacing-control-md) var(--nave-spacing-control-lg);
    border-radius: var(--nave-radius-control);
  }
}
```

Consumer rules go in `@layer components.consumer`, and a deliberate exception in
`@layer overrides`; never write an unlayered rule. Atom names are the camelCase keys listed
under Atoms below (`focusRing`, `justifyBetween`), never the `nave-` class they emit.

`@nave a b;` expands in place, atom by atom, each atom's pseudo-class, `@media` and `@container`
blocks right after its declarations, and what the rule says after the directive comes after all of
it. A later declaration overrides an atom's declarations and its `@media` and `@container` blocks.
Over a pseudo-class block, such as the `:focus-visible` of `focusRing`, a later nested block such
as `&:focus { ... }` wins too, but a plain declaration does not, because the block's selector is
more specific. Name responsive and state atoms (`hide*`, `*PhoneOnly`, `focusRing`) after the atoms
they adjust, and write a declaration that should give way to them above the directive. When the
build warns that something later in the rule overrides an atom's block, make the move or
reorder the warning names. Where it names neither, write the atom the task wants to win
last and add the marker the warning then prints; otherwise add a `nave-allow-override`
marker only when the override is what the task asks for.

See where `@nave` is valid (nesting depth, `@media`/`@container`, `@keyframes`) in
[the package README](../../README.md#where-nave-is-valid).

## `cx()`

Write CSS first. `cx()` is for a small touch that does not deserve a rule of its own:
`cx('fontSizeSm', 'colorContentSecondary')` returns the class of each built-in atom it names,
and `cx()` takes built-in atoms and nothing else. When the list gets long, or needs a hover
state or a breakpoint, move it to a CSS rule with `@nave`, same names.
An atom in `cx()` loses to any component rule that sets the same property,
`@navecss/base-ui`'s included. Do not name atoms that set the same property in one `cx()` call:
the order of Nave's stylesheet decides there, not the order you write. In `@nave`, the order you
write decides.
Its type check is TypeScript only: a JavaScript consumer gets none of it. A type error from
`cx()` means the name is wrong: it is never a reason to reach for `cx.raw()` or a cast.

In a project whose Vite config uses `navePlugin()` from `@navecss/core/vite`, or whose Next.js config is wrapped in `withNave()` from `@navecss/prune`, the build reads every `cx()` call and fails on one whose atoms it cannot list. On Next.js that means the calls in the JavaScript and TypeScript modules your entry files import: a module that reaches the page another way, such as one that only Markdown or MDX files import or one loaded through `import()` or `require()` with a specifier built at run time, is not read, and `@navecss/prune`'s README lists what else the build cannot see. Pass names it can read (a literal, a condition between literals, a `const` in the same file); to choose by a value, call `cx()` once per case and pick between the results; pass a name known only at run time to `cx.dynamic()`, with its atoms in `keep`, an option of `navePlugin()` on Vite and of `withNave()` on Next.js. The build's report names its remedies, most preferred first: take the first one that fits; on Next.js, `next dev` prints it in its terminal, not in the browser. Never set `atomic: 'all'`, never move a Next.js project back to `@navecss/core/postcss` or remove `withNave()`, never build a `nave-` class from pieces, and never apply a class taken from `@navecss/core/atoms`, to make a report go away. The dev server serves the atoms the build would ship, chosen from the code it has read, so a `nave-*` class with no rule in dev is written where the build cannot see it: move it into code the build reads, or list its atom in `keep`.

## `cx.raw()`

`cx.raw()` is for a class from outside any system Nave sees, the project’s own classes
included. Where a project class shares an atom’s name, `cx('container')` is Nave’s atom and
`cx.raw('container')` is the project’s class.

`cx.raw()` is also for a CSS Module class behind a condition, shown by the code span
`cx.raw(isActive && styles.active)`, because a template-literal slot interpolates a falsy
condition’s own value — naming `false`, `undefined` and `0` — as a class.

If the project runs `@navecss/eslint-plugin`, its reports name their remedies, most preferred first: take the first one that fits. Never answer a report with a disable comment, and never write a `cx.raw()` reason to make a report go away.

## Atoms

Every built-in atom: the name as written in `@nave` and `cx()`, the declarations it
applies, and its pseudo-class, `@media` or `@container` variants. The token atoms come last,
one line per CSS property.
A name not on this list is not a built-in atom.
A project’s own `navePlugin({ extend })` atoms are not listed here (see Using `@nave` above);
a name that is in neither is not used, so do not invent one.

### Display

| Atom          | Declarations             | Variants |
| ------------- | ------------------------ | -------- |
| `flex`        | `display: flex;`         | —        |
| `inlineFlex`  | `display: inline-flex;`  | —        |
| `grid`        | `display: grid;`         | —        |
| `block`       | `display: block;`        | —        |
| `inlineBlock` | `display: inline-block;` | —        |
| `hidden`      | `display: none;`         | —        |

### Flex

| Atom             | Declarations                           | Variants |
| ---------------- | -------------------------------------- | -------- |
| `flexCol`        | `flex-direction: column;`              | —        |
| `flexWrap`       | `flex-wrap: wrap;`                     | —        |
| `itemsCenter`    | `align-items: center;`                 | —        |
| `itemsStart`     | `align-items: flex-start;`             | —        |
| `itemsEnd`       | `align-items: flex-end;`               | —        |
| `justifyCenter`  | `justify-content: center;`             | —        |
| `justifyBetween` | `justify-content: space-between;`      | —        |
| `justifyEnd`     | `justify-content: flex-end;`           | —        |
| `flexGrow`       | `flex-grow: 1;`                        | —        |
| `flexShrink0`    | `flex-shrink: 0;`                      | —        |
| `gap`            | `gap: var(--nave-spacing-content-md);` | —        |

### Position

| Atom        | Declarations          | Variants |
| ----------- | --------------------- | -------- |
| `relative`  | `position: relative;` | —        |
| `absolute`  | `position: absolute;` | —        |
| `insetFull` | `inset: 0;`           | —        |

### Sizing

| Atom    | Declarations    | Variants |
| ------- | --------------- | -------- |
| `wFull` | `width: 100%;`  | —        |
| `hFull` | `height: 100%;` | —        |
| `minW0` | `min-width: 0;` | —        |

### Typography

| Atom              | Declarations                                                                                                                                                                                    | Variants                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `truncate`        | `overflow: hidden;`<br>`text-overflow: ellipsis;`<br>`white-space: nowrap;`                                                                                                                     | —                                                                                                                                                                                                                                                                                                                                         |
| `srOnly`          | `position: absolute;`<br>`width: 1px;`<br>`height: 1px;`<br>`padding: 0;`<br>`margin: -1px;`<br>`overflow: hidden;`<br>`clip-path: inset(50%);`<br>`white-space: nowrap;`<br>`border-width: 0;` | —                                                                                                                                                                                                                                                                                                                                         |
| `srOnlyFocusable` | `position: absolute;`<br>`width: 1px;`<br>`height: 1px;`<br>`padding: 0;`<br>`margin: -1px;`<br>`overflow: hidden;`<br>`clip-path: inset(50%);`<br>`white-space: nowrap;`<br>`border-width: 0;` | `:focus-visible` — `position: static;`<br>`width: auto;`<br>`height: auto;`<br>`margin: 0;`<br>`overflow: visible;`<br>`clip-path: none;`<br>`white-space: normal;`<br>`:focus-within` — `position: static;`<br>`width: auto;`<br>`height: auto;`<br>`margin: 0;`<br>`overflow: visible;`<br>`clip-path: none;`<br>`white-space: normal;` |
| `noWrap`          | `white-space: nowrap;`                                                                                                                                                                          | —                                                                                                                                                                                                                                                                                                                                         |
| `breakWord`       | `overflow-wrap: break-word;`                                                                                                                                                                    | —                                                                                                                                                                                                                                                                                                                                         |
| `textLeft`        | `text-align: left;`                                                                                                                                                                             | —                                                                                                                                                                                                                                                                                                                                         |
| `textCenter`      | `text-align: center;`                                                                                                                                                                           | —                                                                                                                                                                                                                                                                                                                                         |
| `textRight`       | `text-align: right;`                                                                                                                                                                            | —                                                                                                                                                                                                                                                                                                                                         |

### Interaction

| Atom            | Declarations                                                                                                              | Variants                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `interactive`   | `cursor: pointer;`<br>`-webkit-user-select: none;`<br>`user-select: none;`<br>`-webkit-tap-highlight-color: transparent;` | —                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `focusRing`     | `outline: none;`                                                                                                          | `:focus-visible` — `outline-style: solid;`<br>`outline-width: var(--nave-border-width-focus, round(down, max(2px, 0.125rem), 1px));`<br>`outline-color: var(--nave-color-border-focus, currentColor);`<br>`outline-offset: round(down, max(2px, 0.125rem), 1px);`                                                                                                                                                                                              |
| `disabledState` | —                                                                                                                         | `:disabled, [aria-disabled="true"]` — `color: var(--nave-color-content-disabled);`<br>`border-color: var(--nave-color-border-disabled);`<br>`pointer-events: none;`<br>On the aria-disabled branch the element stays focusable by design: this atom only blocks pointer activation (pointer-events: none), so the component's own activation handler must also check the attribute and no-op on Enter and Space, since CSS cannot prevent keyboard activation. |

### Visual

| Atom             | Declarations                                                                  | Variants |
| ---------------- | ----------------------------------------------------------------------------- | -------- |
| `rounded`        | `border-radius: var(--nave-radius-control);`                                  | —        |
| `roundedCard`    | `border-radius: var(--nave-radius-card);`                                     | —        |
| `roundedFull`    | `border-radius: var(--nave-radius-full);`                                     | —        |
| `border`         | `border: var(--nave-border-width-sm) solid var(--nave-color-border-default);` | —        |
| `overflowHidden` | `overflow: hidden;`                                                           | —        |
| `overflowAuto`   | `overflow: auto;`                                                             | —        |

### Transition

| Atom         | Declarations                                                                                                                                                                                                        | Variants |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `transition` | `transition-property: color, background-color, border-color, opacity, box-shadow;`<br>`transition-duration: var(--nave-motion-duration-base);`<br>`transition-timing-function: var(--nave-motion-easing-standard);` | —        |

### Containment

| Atom        | Declarations                   | Variants |
| ----------- | ------------------------------ | -------- |
| `container` | `container-type: inline-size;` | —        |

### Responsive

| Atom                    | Declarations | Variants                                              |
| ----------------------- | ------------ | ----------------------------------------------------- |
| `hidePhoneOnly`         | —            | `@media (width < 37.5em)` — `display: none;`          |
| `hideTabletPortraitUp`  | —            | `@media (width >= 37.5em)` — `display: none;`         |
| `hideTabletLandscapeUp` | —            | `@media (width >= 56.25em)` — `display: none;`        |
| `hideDesktopUp`         | —            | `@media (width >= 75em)` — `display: none;`           |
| `stackPhoneOnly`        | —            | `@media (width < 37.5em)` — `flex-direction: column;` |
| `wFullPhoneOnly`        | —            | `@media (width < 37.5em)` — `width: 100%;`            |

### Token atoms

Where a line names a token family, each atom is named after the CSS property, then the token
without its family: `paddingContentMd` is `padding: var(--nave-spacing-content-md)`. The rule
explains the names listed here and does not create others: `paddingControlMd` does not exist,
though `--nave-spacing-control-md` does.

- `gap`, from `--nave-spacing-*`: `gapContentXs`, `gapContentSm`, `gapContentMd`, `gapContentLg`, `gapContentXl`, `gapLayoutXs`, `gapLayoutSm`, `gapLayoutMd`, `gapLayoutLg`
- `padding`, from `--nave-spacing-*`: `paddingContentXs`, `paddingContentSm`, `paddingContentMd`, `paddingContentLg`, `paddingContentXl`, `paddingLayoutXs`, `paddingLayoutSm`, `paddingLayoutMd`, `paddingLayoutLg`
- `padding-inline`, from `--nave-spacing-*`: `paddingInlineContentXs`, `paddingInlineContentSm`, `paddingInlineContentMd`, `paddingInlineContentLg`, `paddingInlineContentXl`, `paddingInlineLayoutXs`, `paddingInlineLayoutSm`, `paddingInlineLayoutMd`, `paddingInlineLayoutLg`
- `padding-block`, from `--nave-spacing-*`: `paddingBlockContentXs`, `paddingBlockContentSm`, `paddingBlockContentMd`, `paddingBlockContentLg`, `paddingBlockContentXl`, `paddingBlockLayoutXs`, `paddingBlockLayoutSm`, `paddingBlockLayoutMd`, `paddingBlockLayoutLg`
- `background-color`, from `--nave-color-*`: `backgroundColorSurfaceBase`, `backgroundColorSurfaceRaised`
- `color`, from `--nave-color-*`: `colorContentPrimary`, `colorContentSecondary`, `colorContentLink`
- `font-size`, from `--nave-font-size-*`: `fontSizeXs`, `fontSizeSm`, `fontSizeMd`, `fontSizeLg`, `fontSizeXl`, `fontSize2xl`, `fontSize3xl`, `fontSize4xl`
- `font-weight`, from `--nave-font-weight-*`: `fontWeightRegular`, `fontWeightMedium`, `fontWeightSemibold`, `fontWeightBold`
- `box-shadow`, from `--nave-shadow-*`: `boxShadowRaised`
- `max-width`, from `--nave-size-*`: `maxWidthPageProse`, `maxWidthPageWide`
- `borderBlockStart`: `border-block-start: var(--nave-border-width-sm) solid var(--nave-color-border-default);`
- `borderBlockEnd`: `border-block-end: var(--nave-border-width-sm) solid var(--nave-color-border-default);`
- `marginInlineAuto`: `margin-inline: auto;`
- `gridAutoFill`: `grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--nave-size-column-card)), 1fr));`

## Custom properties

Every `--nave-*` custom property Nave declares, with its description where one exists. A
name not on this list is not declared — an undeclared `--nave-*` name passes the build and
renders nothing.

- `--nave-border-width-focus`: Focus ring indicator outline width
- `--nave-border-width-lg`
- `--nave-border-width-mark`: Strokes of glyphs drawn in CSS: check marks, indeterminate bars
- `--nave-border-width-none`
- `--nave-border-width-sm`: Default border / divider
- `--nave-color-action-highlight`: Fill for a control under the pointer, the keyboard or a press: a highlighted list or menu item, or a ghost button. Never the only cue for focus or for a state such as selected, checked, open or current, and not for disabled controls.
- `--nave-color-action-primary`
- `--nave-color-action-primary-active`
- `--nave-color-action-primary-hover`
- `--nave-color-action-secondary`
- `--nave-color-action-secondary-active`
- `--nave-color-action-secondary-hover`
- `--nave-color-backdrop-modal`: Translucent layer between a modal panel and the page, which it recedes. Only behind a fully modal panel; never under text, a control or a focus indicator the reader can reach.
- `--nave-color-border-control`: Identifying boundary for a control (inputs, form boundaries, and the secondary action control).
- `--nave-color-border-default`: Decorative dividers and card edges.
- `--nave-color-border-disabled`
- `--nave-color-border-focus`
- `--nave-color-border-strong`
- `--nave-color-content-disabled`: Text inside a disabled interactive component.
- `--nave-color-content-inverse`: Declared foreground for surface.inverse.
- `--nave-color-content-link`: Do not distinguish a link by colour alone. Nave's own examples keep a non-colour distinction wherever this token is shown.
- `--nave-color-content-primary`: Default text color.
- `--nave-color-content-secondary`: Supporting text, such as captions and notes.
- `--nave-color-content-tertiary`: Placeholder and hint text only.
- `--nave-color-feedback-danger`: Solid-background role for a destructive control or error state.
- `--nave-color-feedback-danger-active`
- `--nave-color-feedback-danger-foreground`: Foreground role for danger text and icons.
- `--nave-color-feedback-danger-hover`
- `--nave-color-feedback-info`: Alias of feedback.warning (shared tinted-neutral family).
- `--nave-color-feedback-info-foreground`
- `--nave-color-feedback-success`: Alias of feedback.warning (shared tinted-neutral family).
- `--nave-color-feedback-success-foreground`
- `--nave-color-feedback-warning`: Solid-background role for a warning state (shared tinted-neutral family).
- `--nave-color-feedback-warning-foreground`: Foreground role for warning text and icons.
- `--nave-color-on-action-primary`
- `--nave-color-on-feedback-danger`: Declared foreground for the solid feedback.danger background.
- `--nave-color-on-feedback-info`
- `--nave-color-on-feedback-success`
- `--nave-color-on-feedback-warning`
- `--nave-color-surface-base`: Page background.
- `--nave-color-surface-inverse`
- `--nave-color-surface-overlay`
- `--nave-color-surface-raised`: Background of cards and panels that sit above the page.
- `--nave-color-surface-sunken`
- `--nave-color-tint`
- `--nave-font-family-base`: Body / UI typeface
- `--nave-font-family-display`: Heading typeface — swap for a display font when ready
- `--nave-font-family-mono`: Code / monospace typeface
- `--nave-font-size-2xl`
- `--nave-font-size-3xl`
- `--nave-font-size-4xl`
- `--nave-font-size-lg`
- `--nave-font-size-md`: Base body size (16px default)
- `--nave-font-size-sm`
- `--nave-font-size-xl`
- `--nave-font-size-xs`
- `--nave-font-weight-bold`
- `--nave-font-weight-medium`
- `--nave-font-weight-regular`
- `--nave-font-weight-semibold`
- `--nave-layer-base`: Default document flow
- `--nave-layer-dropdown`: Dropdowns, context menus, select panels
- `--nave-layer-modal`: Modal dialogs and drawers
- `--nave-layer-overlay`: Backdrop overlays behind modals
- `--nave-layer-sticky`: Sticky headers, floating toolbars
- `--nave-layer-toast`: Toast notifications and snackbars
- `--nave-layer-tooltip`: Tooltips — always on top of everything
- `--nave-letter-spacing-normal`: Default — no adjustment
- `--nave-letter-spacing-tight`: Large headings and display text
- `--nave-letter-spacing-wide`: Uppercase labels, small caps
- `--nave-line-height-base`: Default body line height
- `--nave-line-height-loose`
- `--nave-line-height-none`: Single-line / icon buttons — no extra leading
- `--nave-line-height-relaxed`
- `--nave-line-height-snug`
- `--nave-line-height-tight`: Headings
- `--nave-motion-duration-base`: Default state transitions: hover, focus
- `--nave-motion-duration-fast`: Micro-interactions: tooltips, badges
- `--nave-motion-duration-instant`: No animation — kept at 0ms even under prefers-reduced-motion
- `--nave-motion-duration-slow`: Layout shifts: accordion, drawer
- `--nave-motion-easing-accelerate`: Elements leaving the screen
- `--nave-motion-easing-decelerate`: Elements entering the screen
- `--nave-motion-easing-standard`: General-purpose — enters and exits
- `--nave-opacity-disabled`: Opacity multiplier for muting content that is inert and contains nothing focusable (e.g. a disabled icon or illustration). Nave's own interactive-disabled state is expressed through content.disabled and border.disabled instead, not this token: opacity composites everything an element paints, including a focus indicator inside it.
- `--nave-radius-card`: Cards, panels, dialogs
- `--nave-radius-control`: Inputs, buttons, tags, and the popovers, menus and select lists anchored to a control
- `--nave-radius-full`: Pill / badge shape
- `--nave-radius-none`
- `--nave-radius-overlay`: Modals, drawers, sheets
- `--nave-radius-sm`
- `--nave-shadow-modal`: Dialogs and modals — highest elevation
- `--nave-shadow-none`: No elevation
- `--nave-shadow-overlay`: Popovers, dropdowns, floating elements
- `--nave-shadow-raised`: Cards, slight elevation above base
- `--nave-size-avatar-lg`
- `--nave-size-avatar-md`
- `--nave-size-avatar-sm`
- `--nave-size-column-card`: Narrowest column in a grid of cards
- `--nave-size-control-lg`: Large controls
- `--nave-size-control-md`: Default control height
- `--nave-size-control-sm`: Small controls
- `--nave-size-control-xs`: Compact/dense controls
- `--nave-size-icon-lg`
- `--nave-size-icon-md`: Default inline icon
- `--nave-size-icon-sm`
- `--nave-size-icon-xl`
- `--nave-size-icon-xs`
- `--nave-size-page-prose`: Max width of a page of running text
- `--nave-size-page-wide`: Max width of a full page of content
- `--nave-spacing-content-lg`
- `--nave-spacing-content-md`: Default component gap and padding
- `--nave-spacing-content-sm`
- `--nave-spacing-content-xl`
- `--nave-spacing-content-xs`
- `--nave-spacing-control-lg`
- `--nave-spacing-control-md`
- `--nave-spacing-control-sm`: No matching _primitive.space rung; authored directly
- `--nave-spacing-control-xs`
- `--nave-spacing-layout-lg`
- `--nave-spacing-layout-md`
- `--nave-spacing-layout-sm`
- `--nave-spacing-layout-xs`

## Layers

Nave’s layer order: `@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;`

The order holds only if it is the first `@layer` declaration the page sees:
a stylesheet that declares a layer and loads earlier fixes that layer’s position first,
and the order inverts; the browser reports nothing.
So keep `@navecss/core/layers`, the order statement alone, as the first import of the
entry stylesheet, and load that stylesheet before anything that brings its own stylesheet,
components included.
On Next.js’s App Router the entry is the root layout: import it first there, and never put
the order statement in an inline `<style>`, which Next.js places after its stylesheets.
An `@import` of another site’s stylesheet, such as a font provider’s, breaks the order if
that stylesheet declares a layer: Vite and Next.js can move the `@import` above the order
statement. On the App Router, load it with a `<link>` in the root layout’s `<head>` instead;
on Vite, put the order statement in a `<style>` first in the page’s `<head>`.

Your own component CSS goes in `@layer components.consumer`; a deliberate exception goes in
`@layer overrides`, which beats every other layer. A rule left outside any layer beats them
all, `overrides` included, so never write unlayered CSS.
That is the order for normal declarations. `!important` reverses it: an `!important` in
`overrides` loses to one in any earlier layer, Nave’s reset included, and one outside any
layer loses to every layered one.
