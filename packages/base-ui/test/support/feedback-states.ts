/**
 * The states of the feedback and navigation spec (feedback): its four drafts, the byte oracles of
 * Appendix C written from the spec text, and the textual composition of a feedback state from a overlay
 * one. The overlay side (`DRAFTS`, `allStates`, `deriveState`) is `draft-states.ts` and is not
 * multiplied by this: a feedback state is read with overlay all signed, and the six corners of Appendix
 * C.4 are where the two meet.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { Draft } from './draft-states.ts'

import { deriveState } from './draft-states.ts'
import { RING_LENGTH, RING_PROPERTY, RING_WIDTH } from './ring-forms.ts'
import { PACKAGE_DIR } from './stylesheet.ts'

/**
 * The four drafts of the feedback and navigation spec, by the id `buildStyles({ unsigned })` takes.
 * The signature each rests on is in `SIGNATURES_FEEDBACK`.
 */
export const DRAFTS_FEEDBACK = [
  'toast-placement',
  'toast-fade',
  'toast-limit',
  'navigation-menu-fade',
] as const

export type DraftFeedback = (typeof DRAFTS_FEEDBACK)[number]

/**
 * The ids a build takes in `unsigned`, the overlay release's and this spec's.
 */
export type AnyDraft = Draft | DraftFeedback

/**
 * The short name each draft goes by in test titles: `placement` placement and stacking, `toast fade`
 * toast fade, `limit` limited toasts hidden, `panel fade` the Navigation Menu fade-in.
 */
export const SIGNATURES_FEEDBACK: Readonly<Record<DraftFeedback, string>> = {
  'toast-placement': 'placement',
  'toast-fade': 'toast fade',
  'toast-limit': 'limit',
  'navigation-menu-fade': 'panel fade',
}

const BASE = 'nave-base-ui-'

/**
 * The class each feedback draft owns, one apiece, and the bytes it takes out of the block (Appendix
 * C.3).
 */
export const DRAFT_CLASSES_FEEDBACK: Readonly<Record<DraftFeedback, readonly string[]>> = {
  'toast-placement': [`${BASE}toast-placement`],
  'toast-fade': [`${BASE}toast-fade`],
  'toast-limit': [`${BASE}toast-limit`],
  'navigation-menu-fade': [`${BASE}navigation-menu-fade`],
}

export const REMOVED_BYTES_FEEDBACK: Readonly<Record<DraftFeedback, number>> = {
  'toast-placement': 272,
  'toast-fade': 498,
  'toast-limit': 75,
  'navigation-menu-fade': 441,
}

/**
 * The 21 classes the block adds, in Appendix C.1's order.
 */
export const NEW_CLASSES_FEEDBACK: readonly string[] = [
  'toast-viewport',
  'toast-placement',
  'toast-root',
  'toast-fade',
  'toast-limit',
  'navigation-menu-list',
  'navigation-menu-trigger',
  'navigation-menu-icon',
  'navigation-menu-fade',
  'current-link',
  'scroll-area',
  'scroll-area-viewport',
  'scroll-area-scrollbar',
  'scroll-area-thumb',
  'scroll-area-corner',
  'value-bar',
  'value-bar-track',
  'value-bar-indicator',
  'avatar',
  'avatar-image',
  'avatar-fallback',
].map((name) => `${BASE}${name}`)

/**
 * Every combination of unsigned feedback drafts, smallest first: 16 states.
 */
export const allStatesFeedback = (): DraftFeedback[][] => {
  const states: DraftFeedback[][] = [[]]
  for (const draft of DRAFTS_FEEDBACK) states.push(...states.map((state) => [...state, draft]))
  return states.toSorted((a, b) => a.length - b.length)
}

/**
 * A feedback state's name: the unsigned drafts in the order `DRAFTS_FEEDBACK` lists them, joined by `+`;
 * `none` when nothing is unsigned. The keys of `feedback-states.json`.
 */
export const stateKeyFeedback = (unsigned: readonly DraftFeedback[]): string =>
  DRAFTS_FEEDBACK.filter((draft) => unsigned.includes(draft)).join('+') || 'none'

/**
 * A byte oracle under `test/fixtures/generated/`, read as text. Written by a script from the spec
 * text and frozen: never rebuilt from this package.
 */
export const readOracle = (name: string): string =>
  readFileSync(path.join(PACKAGE_DIR, 'test/fixtures/generated', name), 'utf8')

/**
 * Appendix C.1, the 21 rules all signed, byte for byte (7,032 B).
 */
export const feedbackBlock = (): string => readOracle('feedback-block.css')

/**
The rules added after the spec, which ship last and in every state: the Listbox's two, the seven for
the mark of a selected item, the five for the arrows and the cross, then the one for a Select's popup.
 */
export const laterBlock = (): string =>
  readOracle('listbox-block.css') +
  readOracle('selection-block.css') +
  readOracle('marks-block.css')

/**
 * The all-signed overlay sheet, built independently of this package's atoms (32,467 B).
 */
export const sheetOverlay = (): string => readOracle('independent-build.css')

/**
 * A block's rules by class, each from its two leading spaces to its final newline.
 */
export const blockRules = (block: string): Map<string, string> =>
  new Map(
    block
      .split(/^(?= {2}\.nave-base-ui-)/m)
      .filter((part) => part !== '')
      .map((part) => [/^ {2}\.(nave-base-ui-[\w-]+) /.exec(part)?.[1] ?? '', part] as const),
  )

/**
 * The block of a feedback state: Appendix C.1 minus the rules of the unsigned drafts (C.3).
 */
export const blockFor = (unsigned: readonly DraftFeedback[] = []): string => {
  const removed = new Set(unsigned.flatMap((draft) => DRAFT_CLASSES_FEEDBACK[draft]))
  return [...blockRules(feedbackBlock())]
    .filter(([name]) => !removed.has(name))
    .map(([, text]) => text)
    .join('')
}

/**
 * What a sheet has after the overlay release's rules: the feedback block of the state, then the
 * later rules.
 */
export const appendedBlock = (unsigned: readonly DraftFeedback[] = []): string =>
  blockFor(unsigned) + laterBlock()

/**
The classes of that text with every draft signed.
 */
export const APPENDED_CLASSES: readonly string[] = [
  ...NEW_CLASSES_FEEDBACK,
  `${BASE}listbox`,
  `${BASE}listbox-label`,
  `${BASE}selectable-item`,
  `${BASE}selectable-option`,
  `${BASE}item-indicator`,
  `${BASE}selected-item-indicator`,
  `${BASE}checkbox-item-indicator`,
  `${BASE}radio-item-indicator`,
  `${BASE}menu-popup`,
  `${BASE}arrow-mark`,
  `${BASE}field-arrow-mark`,
  `${BASE}cross-mark`,
  `${BASE}field-cross-mark`,
  `${BASE}scroll-arrow`,
  `${BASE}select-popup`,
]

const LAYER_CLOSE = '\n}\n'

/**
 * A overlay sheet with the feedback block and the later rules appended before the closing `}` of
 * `@layer components.nave`: the construction of Appendix C, textual and without `focusRing`.
 */
export const composeSheet = (sheet: string, unsigned: readonly DraftFeedback[] = []): string => {
  if (!sheet.endsWith(LAYER_CLOSE)) throw new Error('the sheet does not end with the layer block')
  return `${sheet.slice(0, -2) + appendedBlock(unsigned)}}\n`
}

/**
 * The expected sheet of a state without `focusRing`, overlay drafts and feedback drafts both named.
 */
export const expectedSheet = (
  unsignedOverlay: readonly Draft[] = [],
  unsignedFeedback: readonly DraftFeedback[] = [],
): string => composeSheet(deriveState(sheetOverlay(), unsignedOverlay), unsignedFeedback)

// What `focusRing` contributes to a class that takes it, as it stands in the built text: one nested
// `:focus-visible` rule, and the base `outline: none;`, which sits in one of two places. Where the
// role has blocks of its own it is alone in a `& { }` written after them and before the ring rule;
// where the role has none it stays among the class's own declarations.
const RING_BASE_INLINE = 'outline: none; '
const RING_BASE_WRAPPED = '&{ outline: none;\n    } '
const RING_RULE = `&:focus-visible{ outline-style: solid; outline-width: ${RING_WIDTH}; outline-color: var(--nave-color-border-focus, currentColor); outline-offset: ${RING_LENGTH};\n    } `

/**
 * What the shipped sheet ends with, after the layer block: a blank line and the registration of the
 * private property the Slider and the active option read the ring's width through.
 */
export const RING_REGISTRATION = `\n@property ${RING_PROPERTY} {\n  syntax: '<length>';\n  inherits: false;\n  initial-value: 2px;\n}\n`

const withoutRegistration = (css: string): string =>
  css.endsWith(RING_REGISTRATION) ? css.slice(0, -RING_REGISTRATION.length) : css

/**
 * A built sheet with the `focusRing` block left out (the form Appendix C counts), and how many
 * classes had it. The wrapped form goes whole, so no empty `& { }` is left behind. The registration
 * after the layer block goes too, since the figures are those of the layer's rules; that it is
 * there is asserted on the golden.
 */
export const withoutRing = (css: string): { count: number; text: string } => ({
  count: css.split(RING_RULE).length - 1,
  text: withoutRegistration(css)
    .replaceAll(RING_RULE, '')
    .replaceAll(RING_BASE_WRAPPED, '')
    .replaceAll(RING_BASE_INLINE, ''),
})
