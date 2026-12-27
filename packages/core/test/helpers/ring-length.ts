/**
 * The focus ring's lengths as the shipped CSS writes them, for the tests that compare text. Written
 * out here rather than read from `src/atoms.ts`, so a change there is compared with something.
 */
export const RING_LENGTH = 'round(down, max(2px, 0.125rem), 1px)'

export const RING_WIDTH = `var(--nave-border-width-focus, ${RING_LENGTH})`

/**
 * The block `focusRing` writes under `:focus-visible`, on one line.
 */
export const RING_BLOCK = `&:focus-visible { outline-style: solid; outline-width: ${RING_WIDTH}; outline-color: var(--nave-color-border-focus, currentColor); outline-offset: ${RING_LENGTH} }`

/**
 * CSS text with `0.125rem` written `.125rem`: the same number, and the form Lightning CSS prints.
 */
export const withoutLeadingZeros = (css: string): string =>
  css.replaceAll(/(?<![\w.])0\.(?=\d)/g, '.')
