/**
 * `dist/no-colors.css`: the token stylesheet for a project with its own palette. It holds what
 * `tokens.css` holds before the colours are appended to it, under a header that says what is
 * missing. Only Nave's own build writes it; `navecss-tokens build` does not.
 */
import type { FlatToken } from './reader.ts'

import { formatCssRules } from './formats.ts'

/**
 * The header's wording was reviewed, and `test/no-colors-texts.test.ts` holds it byte for byte.
 */
const NO_COLORS_HEADER = `/*
 * Nave Design System, every token except the colours. Generated, do not edit.
 *
 * For a project with its own palette. Import it before your own values:
 *
 *   @import '@navecss/core/no-tokens';
 *   @import '@navecss/tokens/no-colors';
 *   @import './your-colors.css';
 *
 * THE COLOURS ARE YOURS TO SUPPLY, in '@layer tokens.presets'. This file
 * declares no '--nave-color-' property. A colour you leave out has no value,
 * and your build does not report it.
 *
 * This stylesheet sets no 'color-scheme'. Set it on the root element in your
 * own layer, to the schemes your values support: 'light dark' if they carry
 * light and dark values, 'light' if they are light only, and 'dark' if they
 * are dark only. Until something on the page sets it, 'light-dark()' resolves
 * to its light value whatever the browser prefers.
 * The header of '@navecss/core/no-tokens' says more.
 *
 * THE SHADOWS ARE BLACK, with an alpha, whatever your palette. To change
 * one, override its whole value.
 *
 * "Your own colours" in the @navecss/tokens README has an example, and a
 * command that lists missing names.
 */`

/**
 * Emits `dist/no-colors.css`: every public token, and no colour.
 */
export function formatCssNoColors(tokens: FlatToken[]): string {
  return `${NO_COLORS_HEADER}\n${formatCssRules(tokens, 'tokens.defaults')}`
}
