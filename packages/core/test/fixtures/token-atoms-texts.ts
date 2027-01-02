/**
 * The reviewed wording that ships with the token atoms, as the tests compare it. A paragraph that
 * its file wraps is held here as one line.
 */
export const AVAILABLE =
  'Available: every atom in node_modules/@navecss/core/ATOMS.md. An atom that sets a token is usually named after the CSS property, then the token: paddingContentMd, fontSizeSm.'

export const AVAILABLE_WITH_OWN = `${AVAILABLE} Your own: brandBox, brandCard.`

const NOT_KNOWN =
  'unknown atom "paddingControlMd". If it is an atom of your own, pass it in the extend option.'

/**
 * The `@nave` reports: with a hint, without one, with the project's own atoms, and folded.
 */
export const REPORTS = {
  hint: '@nave: unknown atom "paddingContentMdd". Did you mean "paddingContentMd"?',
  plain: `@nave: ${NOT_KNOWN}\n${AVAILABLE}`,
  withOwn: `@nave: ${NOT_KNOWN}\n${AVAILABLE_WITH_OWN}`,
  folded: [
    `postcss-nave: /app/src/card.css:1:12: @nave: ${NOT_KNOWN}`,
    '2 more in this stylesheet:',
    '2:12: unknown atom "fontSizeSn". Did you mean "fontSizeSm"?',
    '3:12: unknown atom "zqzqzq". If it is an atom of your own, pass it in the extend option.',
    AVAILABLE_WITH_OWN,
  ].join('\n'),
} as const

export const HOVER = [
  'The `@nave` at-rule applies one or more of Nave’s built-in atomic utilities to the CSS rule it appears in. Loading this file stops an editor from reporting `@nave` as an unknown at-rule and shows this description on hover; it does not complete atom names.',
  'An atom that sets a token is usually named after the CSS property, then the token: `paddingContentMd` is `padding` with `--nave-spacing-content-md`. Every built-in atom is listed in `node_modules/@navecss/core/ATOMS.md`.',
  'Atoms registered through `extend` are valid and are not listed there.',
].join('\n\n')

export const COLOR_DESCRIPTIONS = {
  '--nave-color-content-primary': 'Default text color.',
  '--nave-color-content-secondary': 'Supporting text, such as captions and notes.',
  '--nave-color-surface-base': 'Page background.',
  '--nave-color-surface-raised': 'Background of cards and panels that sit above the page.',
} as const

export const NOT_A_BOUNDARY = 'Not a control boundary: use `--nave-color-border-control` for that.'

export const DECLARED_WITH =
  "\"Declared with\" lists the color pairs `@navecss/tokens` declares for text. Nave's build measures the declared pairs on the values Nave ships, and stops if one falls below Nave's own floor. A combination that is not declared is not measured. If you change a token's value or the seed, the contrast of the result is yours to check."

export const NOT_ON_A_TOOLTIP =
  'No text atom is declared on `surface.inverse`, the background of a `@navecss/base-ui` tooltip.'

export const ATOMS_ARE_VISUAL =
  'Atoms are visual utilities and carry no semantics of their own: a large, bold line is not a heading until its element is one. Nave [does not promise](https://github.com/navecss/navecss#what-nave-does-not-promise) that applying atoms produces an accessible interface.'

export const LAYOUT_STEPS =
  'The `Layout` steps do not shrink on a narrow screen. Where a large padding has to, write a CSS rule with `@nave` and a media query.'

export const PROMISES_ITEM_6 = `6. **That applying atoms produces an accessible interface.** Atoms are visual
   utilities and carry no semantics of their own. A clipped, ellipsised
   \`truncate\` in particular leaves the full text in the accessibility tree, so
   what is seen and what is announced come apart.
`

export const ATOMIC_HEADER = ` * In CSS, recommended:  .root { @nave interactive focusRing; }  (resolved at build time)
 * In markup, for a small touch:  cx('fontSizeSm', 'colorContentSecondary')
`

export const NO_TOKENS_HEADER = ` * Nave ships a contract manifest listing the custom properties it requires
 * ('@navecss/tokens/core-contract'), generated from the source behind these
 * two layers and not the color namespace alone. It does not require a property
 * that only token atoms read, such as '--nave-spacing-content-lg': leave it
 * out if you use none of those atoms. The manifest lists them apart, each with
 * the properties it reads, and 'navecss-tokens validate' prints a note with the
 * properties your layer lacks. What the manifest checks is NAMES: a clean run
 * means every one of the required names is declared in
`
