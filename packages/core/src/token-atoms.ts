/**
 * The atoms that set one property to one of Nave's tokens, and the few layout atoms that go with
 * them. Written by hand, each name and value as plain text: a new token never creates an atom by
 * itself.
 *
 * They live apart from atoms.ts because the token contract reads the two files differently. A
 * property the reset or an atom in atoms.ts reads is required of a project that supplies its own
 * tokens; a property only these atoms read is not. This file therefore holds plain data and no
 * import that runs: the tokens build loads it before this package is built.
 */
import type { AtomName } from './atom-names.ts'
import type { AtomDefinition } from './atoms.ts'

export const tokenAtoms = {
  // ── Gap ───────────────────────────────────────────────────────────────────────
  gapContentXs: {
    declarations: { gap: 'var(--nave-spacing-content-xs)' },
  },
  gapContentSm: {
    declarations: { gap: 'var(--nave-spacing-content-sm)' },
  },
  gapContentMd: {
    declarations: { gap: 'var(--nave-spacing-content-md)' },
  },
  gapContentLg: {
    declarations: { gap: 'var(--nave-spacing-content-lg)' },
  },
  gapContentXl: {
    declarations: { gap: 'var(--nave-spacing-content-xl)' },
  },
  gapLayoutXs: {
    declarations: { gap: 'var(--nave-spacing-layout-xs)' },
  },
  gapLayoutSm: {
    declarations: { gap: 'var(--nave-spacing-layout-sm)' },
  },
  gapLayoutMd: {
    declarations: { gap: 'var(--nave-spacing-layout-md)' },
  },
  gapLayoutLg: {
    declarations: { gap: 'var(--nave-spacing-layout-lg)' },
  },

  // ── Padding ───────────────────────────────────────────────────────────────────
  paddingContentXs: {
    declarations: { padding: 'var(--nave-spacing-content-xs)' },
  },
  paddingContentSm: {
    declarations: { padding: 'var(--nave-spacing-content-sm)' },
  },
  paddingContentMd: {
    declarations: { padding: 'var(--nave-spacing-content-md)' },
  },
  paddingContentLg: {
    declarations: { padding: 'var(--nave-spacing-content-lg)' },
  },
  paddingContentXl: {
    declarations: { padding: 'var(--nave-spacing-content-xl)' },
  },
  paddingLayoutXs: {
    declarations: { padding: 'var(--nave-spacing-layout-xs)' },
  },
  paddingLayoutSm: {
    declarations: { padding: 'var(--nave-spacing-layout-sm)' },
  },
  paddingLayoutMd: {
    declarations: { padding: 'var(--nave-spacing-layout-md)' },
  },
  paddingLayoutLg: {
    declarations: { padding: 'var(--nave-spacing-layout-lg)' },
  },
  paddingInlineContentXs: {
    declarations: { 'padding-inline': 'var(--nave-spacing-content-xs)' },
  },
  paddingInlineContentSm: {
    declarations: { 'padding-inline': 'var(--nave-spacing-content-sm)' },
  },
  paddingInlineContentMd: {
    declarations: { 'padding-inline': 'var(--nave-spacing-content-md)' },
  },
  paddingInlineContentLg: {
    declarations: { 'padding-inline': 'var(--nave-spacing-content-lg)' },
  },
  paddingInlineContentXl: {
    declarations: { 'padding-inline': 'var(--nave-spacing-content-xl)' },
  },
  paddingInlineLayoutXs: {
    declarations: { 'padding-inline': 'var(--nave-spacing-layout-xs)' },
  },
  paddingInlineLayoutSm: {
    declarations: { 'padding-inline': 'var(--nave-spacing-layout-sm)' },
  },
  paddingInlineLayoutMd: {
    declarations: { 'padding-inline': 'var(--nave-spacing-layout-md)' },
  },
  paddingInlineLayoutLg: {
    declarations: { 'padding-inline': 'var(--nave-spacing-layout-lg)' },
  },
  paddingBlockContentXs: {
    declarations: { 'padding-block': 'var(--nave-spacing-content-xs)' },
  },
  paddingBlockContentSm: {
    declarations: { 'padding-block': 'var(--nave-spacing-content-sm)' },
  },
  paddingBlockContentMd: {
    declarations: { 'padding-block': 'var(--nave-spacing-content-md)' },
  },
  paddingBlockContentLg: {
    declarations: { 'padding-block': 'var(--nave-spacing-content-lg)' },
  },
  paddingBlockContentXl: {
    declarations: { 'padding-block': 'var(--nave-spacing-content-xl)' },
  },
  paddingBlockLayoutXs: {
    declarations: { 'padding-block': 'var(--nave-spacing-layout-xs)' },
  },
  paddingBlockLayoutSm: {
    declarations: { 'padding-block': 'var(--nave-spacing-layout-sm)' },
  },
  paddingBlockLayoutMd: {
    declarations: { 'padding-block': 'var(--nave-spacing-layout-md)' },
  },
  paddingBlockLayoutLg: {
    declarations: { 'padding-block': 'var(--nave-spacing-layout-lg)' },
  },

  // ── Background color ──────────────────────────────────────────────────────────
  backgroundColorSurfaceBase: {
    declarations: { 'background-color': 'var(--nave-color-surface-base)' },
  },
  backgroundColorSurfaceRaised: {
    declarations: { 'background-color': 'var(--nave-color-surface-raised)' },
  },

  // ── Text color ────────────────────────────────────────────────────────────────
  colorContentPrimary: {
    declarations: { color: 'var(--nave-color-content-primary)' },
  },
  colorContentSecondary: {
    declarations: { color: 'var(--nave-color-content-secondary)' },
  },
  colorContentLink: {
    declarations: { color: 'var(--nave-color-content-link)' },
  },

  // ── Font size ─────────────────────────────────────────────────────────────────
  fontSizeXs: {
    declarations: { 'font-size': 'var(--nave-font-size-xs)' },
  },
  fontSizeSm: {
    declarations: { 'font-size': 'var(--nave-font-size-sm)' },
  },
  fontSizeMd: {
    declarations: { 'font-size': 'var(--nave-font-size-md)' },
  },
  fontSizeLg: {
    declarations: { 'font-size': 'var(--nave-font-size-lg)' },
  },
  fontSizeXl: {
    declarations: { 'font-size': 'var(--nave-font-size-xl)' },
  },
  fontSize2xl: {
    declarations: { 'font-size': 'var(--nave-font-size-2xl)' },
  },
  fontSize3xl: {
    declarations: { 'font-size': 'var(--nave-font-size-3xl)' },
  },
  fontSize4xl: {
    declarations: { 'font-size': 'var(--nave-font-size-4xl)' },
  },

  // ── Font weight ───────────────────────────────────────────────────────────────
  fontWeightRegular: {
    declarations: { 'font-weight': 'var(--nave-font-weight-regular)' },
  },
  fontWeightMedium: {
    declarations: { 'font-weight': 'var(--nave-font-weight-medium)' },
  },
  fontWeightSemibold: {
    declarations: { 'font-weight': 'var(--nave-font-weight-semibold)' },
  },
  fontWeightBold: {
    declarations: { 'font-weight': 'var(--nave-font-weight-bold)' },
  },

  // ── Shadow ────────────────────────────────────────────────────────────────────
  boxShadowRaised: {
    declarations: { 'box-shadow': 'var(--nave-shadow-raised)' },
  },

  // ── Border side ───────────────────────────────────────────────────────────────
  borderBlockStart: {
    declarations: {
      'border-block-start': 'var(--nave-border-width-sm) solid var(--nave-color-border-default)',
    },
  },
  borderBlockEnd: {
    declarations: {
      'border-block-end': 'var(--nave-border-width-sm) solid var(--nave-color-border-default)',
    },
  },

  // ── Page layout ───────────────────────────────────────────────────────────────
  marginInlineAuto: {
    declarations: { 'margin-inline': 'auto' },
  },
  maxWidthPageProse: {
    declarations: { 'max-width': 'var(--nave-size-page-prose)' },
  },
  maxWidthPageWide: {
    declarations: { 'max-width': 'var(--nave-size-page-wide)' },
  },
  gridAutoFill: {
    declarations: {
      'grid-template-columns':
        'repeat(auto-fill, minmax(min(100%, var(--nave-size-column-card)), 1fr))',
    },
  },
} as const satisfies Partial<Record<AtomName, AtomDefinition>>
