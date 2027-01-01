/**
 * The names of Nave's built-in atoms, and the class each one gets.
 *
 * cx() needs this and nothing else, so it lives apart from the declaration data in atoms.ts:
 * a module that imports atoms.ts hands a consumer's bundler every atom's CSS declarations,
 * not every bundler can drop them, and cx() would pay that for a name map.
 *
 * atoms.ts is checked against this list (`satisfies Record<AtomName, AtomDefinition>`), so
 * an atom added there and missing here, or the other way round, fails the typecheck. Keep the
 * two in the same order as well: atomic.css is written in the order of atoms.ts, the Vite
 * plugin lists the atoms in the order of this list, and a test holds the two together.
 */
export const atomNames = [
  'flex',
  'inlineFlex',
  'grid',
  'block',
  'inlineBlock',
  'hidden',
  'flexCol',
  'flexWrap',
  'itemsCenter',
  'itemsStart',
  'itemsEnd',
  'justifyCenter',
  'justifyBetween',
  'justifyEnd',
  'flexGrow',
  'flexShrink0',
  'gap',
  'relative',
  'absolute',
  'insetFull',
  'wFull',
  'hFull',
  'minW0',
  'truncate',
  'srOnly',
  'srOnlyFocusable',
  'noWrap',
  'breakWord',
  'textLeft',
  'textCenter',
  'textRight',
  'interactive',
  'focusRing',
  'disabledState',
  'rounded',
  'roundedCard',
  'roundedFull',
  'border',
  'overflowHidden',
  'overflowAuto',
  'transition',
  'container',
  'hidePhoneOnly',
  'hideTabletPortraitUp',
  'hideTabletLandscapeUp',
  'hideDesktopUp',
  'stackPhoneOnly',
  'wFullPhoneOnly',
  'gapContentXs',
  'gapContentSm',
  'gapContentMd',
  'gapContentLg',
  'gapContentXl',
  'gapLayoutXs',
  'gapLayoutSm',
  'gapLayoutMd',
  'gapLayoutLg',
  'paddingContentXs',
  'paddingContentSm',
  'paddingContentMd',
  'paddingContentLg',
  'paddingContentXl',
  'paddingLayoutXs',
  'paddingLayoutSm',
  'paddingLayoutMd',
  'paddingLayoutLg',
  'paddingInlineContentXs',
  'paddingInlineContentSm',
  'paddingInlineContentMd',
  'paddingInlineContentLg',
  'paddingInlineContentXl',
  'paddingInlineLayoutXs',
  'paddingInlineLayoutSm',
  'paddingInlineLayoutMd',
  'paddingInlineLayoutLg',
  'paddingBlockContentXs',
  'paddingBlockContentSm',
  'paddingBlockContentMd',
  'paddingBlockContentLg',
  'paddingBlockContentXl',
  'paddingBlockLayoutXs',
  'paddingBlockLayoutSm',
  'paddingBlockLayoutMd',
  'paddingBlockLayoutLg',
  'backgroundColorSurfaceBase',
  'backgroundColorSurfaceRaised',
  'colorContentPrimary',
  'colorContentSecondary',
  'colorContentLink',
  'fontSizeXs',
  'fontSizeSm',
  'fontSizeMd',
  'fontSizeLg',
  'fontSizeXl',
  'fontSize2xl',
  'fontSize3xl',
  'fontSize4xl',
  'fontWeightRegular',
  'fontWeightMedium',
  'fontWeightSemibold',
  'fontWeightBold',
  'boxShadowRaised',
  'borderBlockStart',
  'borderBlockEnd',
  'marginInlineAuto',
  'maxWidthPageProse',
  'maxWidthPageWide',
  'gridAutoFill',
] as const

export type AtomName = (typeof atomNames)[number]

/**
 * Converts a camelCase atom name to its nave-kebab-case CSS class name.
 * focusRing → nave-focus-ring, fontSize2xl → nave-font-size-2xl
 */
export const toClassName = (name: AtomName): string =>
  `nave-${name
    .replaceAll(/[A-Z]/g, '-$&')
    .replaceAll(/\D(?=\d+[a-z])/g, '$&-')
    .toLowerCase()}`

/**
 * Map of atom name → global CSS class name.
 * Used by cx() and the directive core's diagnostic hints.
 * Only covers Nave built-in atoms — consumer atoms are @nave-directive only.
 */
export const atomClassMap = Object.fromEntries(
  atomNames.map((name) => [name, toClassName(name)]),
) as Record<AtomName, string>
