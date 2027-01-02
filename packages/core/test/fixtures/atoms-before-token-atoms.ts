/**
 * The atoms of the release before the ones built on tokens, in the order of the stylesheet, copied
 * from that release: name, class and definition, which is one line of JSON.
 */
export type EarlierAtom = readonly [name: string, className: string, definition: string]

export const EARLIER_ATOMS: readonly EarlierAtom[] = [
  ['flex', 'nave-flex', '{"declarations":{"display":"flex"}}'],
  ['inlineFlex', 'nave-inline-flex', '{"declarations":{"display":"inline-flex"}}'],
  ['grid', 'nave-grid', '{"declarations":{"display":"grid"}}'],
  ['block', 'nave-block', '{"declarations":{"display":"block"}}'],
  ['inlineBlock', 'nave-inline-block', '{"declarations":{"display":"inline-block"}}'],
  ['hidden', 'nave-hidden', '{"declarations":{"display":"none"}}'],
  ['flexCol', 'nave-flex-col', '{"declarations":{"flex-direction":"column"}}'],
  ['flexWrap', 'nave-flex-wrap', '{"declarations":{"flex-wrap":"wrap"}}'],
  ['itemsCenter', 'nave-items-center', '{"declarations":{"align-items":"center"}}'],
  ['itemsStart', 'nave-items-start', '{"declarations":{"align-items":"flex-start"}}'],
  ['itemsEnd', 'nave-items-end', '{"declarations":{"align-items":"flex-end"}}'],
  ['justifyCenter', 'nave-justify-center', '{"declarations":{"justify-content":"center"}}'],
  [
    'justifyBetween',
    'nave-justify-between',
    '{"declarations":{"justify-content":"space-between"}}',
  ],
  ['justifyEnd', 'nave-justify-end', '{"declarations":{"justify-content":"flex-end"}}'],
  ['flexGrow', 'nave-flex-grow', '{"declarations":{"flex-grow":"1"}}'],
  ['flexShrink0', 'nave-flex-shrink0', '{"declarations":{"flex-shrink":"0"}}'],
  ['gap', 'nave-gap', '{"declarations":{"gap":"var(--nave-spacing-content-md)"}}'],
  ['relative', 'nave-relative', '{"declarations":{"position":"relative"}}'],
  ['absolute', 'nave-absolute', '{"declarations":{"position":"absolute"}}'],
  ['insetFull', 'nave-inset-full', '{"declarations":{"inset":"0"}}'],
  ['wFull', 'nave-w-full', '{"declarations":{"width":"100%"}}'],
  ['hFull', 'nave-h-full', '{"declarations":{"height":"100%"}}'],
  ['minW0', 'nave-min-w0', '{"declarations":{"min-width":"0"}}'],
  [
    'truncate',
    'nave-truncate',
    '{"declarations":{"overflow":"hidden","text-overflow":"ellipsis","white-space":"nowrap"}}',
  ],
  [
    'srOnly',
    'nave-sr-only',
    '{"declarations":{"position":"absolute","width":"1px","height":"1px","padding":"0","margin":"-1px","overflow":"hidden","clip-path":"inset(50%)","white-space":"nowrap","border-width":"0"}}',
  ],
  [
    'srOnlyFocusable',
    'nave-sr-only-focusable',
    '{"declarations":{"position":"absolute","width":"1px","height":"1px","padding":"0","margin":"-1px","overflow":"hidden","clip-path":"inset(50%)","white-space":"nowrap","border-width":"0"},"pseudos":{":focus-visible":{"position":"static","width":"auto","height":"auto","margin":"0","overflow":"visible","clip-path":"none","white-space":"normal"},":focus-within":{"position":"static","width":"auto","height":"auto","margin":"0","overflow":"visible","clip-path":"none","white-space":"normal"}}}',
  ],
  ['noWrap', 'nave-no-wrap', '{"declarations":{"white-space":"nowrap"}}'],
  ['breakWord', 'nave-break-word', '{"declarations":{"overflow-wrap":"break-word"}}'],
  ['textLeft', 'nave-text-left', '{"declarations":{"text-align":"left"}}'],
  ['textCenter', 'nave-text-center', '{"declarations":{"text-align":"center"}}'],
  ['textRight', 'nave-text-right', '{"declarations":{"text-align":"right"}}'],
  [
    'interactive',
    'nave-interactive',
    '{"declarations":{"cursor":"pointer","-webkit-user-select":"none","user-select":"none","-webkit-tap-highlight-color":"transparent"}}',
  ],
  [
    'focusRing',
    'nave-focus-ring',
    '{"declarations":{"outline":"none"},"pseudos":{":focus-visible":{"outline-style":"solid","outline-width":"var(--nave-border-width-focus, round(down, max(2px, 0.125rem), 1px))","outline-color":"var(--nave-color-border-focus, currentColor)","outline-offset":"round(down, max(2px, 0.125rem), 1px)"}}}',
  ],
  [
    'disabledState',
    'nave-disabled-state',
    String.raw`{"declarations":{},"pseudos":{":disabled, [aria-disabled=\"true\"]":{"color":"var(--nave-color-content-disabled)","border-color":"var(--nave-color-border-disabled)","pointer-events":"none"}}}`,
  ],
  ['rounded', 'nave-rounded', '{"declarations":{"border-radius":"var(--nave-radius-control)"}}'],
  [
    'roundedCard',
    'nave-rounded-card',
    '{"declarations":{"border-radius":"var(--nave-radius-card)"}}',
  ],
  [
    'roundedFull',
    'nave-rounded-full',
    '{"declarations":{"border-radius":"var(--nave-radius-full)"}}',
  ],
  [
    'border',
    'nave-border',
    '{"declarations":{"border":"var(--nave-border-width-sm) solid var(--nave-color-border-default)"}}',
  ],
  ['overflowHidden', 'nave-overflow-hidden', '{"declarations":{"overflow":"hidden"}}'],
  ['overflowAuto', 'nave-overflow-auto', '{"declarations":{"overflow":"auto"}}'],
  [
    'transition',
    'nave-transition',
    '{"declarations":{"transition-property":"color, background-color, border-color, opacity, box-shadow","transition-duration":"var(--nave-motion-duration-base)","transition-timing-function":"var(--nave-motion-easing-standard)"}}',
  ],
  ['container', 'nave-container', '{"declarations":{"container-type":"inline-size"}}'],
  [
    'hidePhoneOnly',
    'nave-hide-phone-only',
    '{"declarations":{},"media":{"(width < 37.5em)":{"declarations":{"display":"none"}}}}',
  ],
  [
    'hideTabletPortraitUp',
    'nave-hide-tablet-portrait-up',
    '{"declarations":{},"media":{"(width >= 37.5em)":{"declarations":{"display":"none"}}}}',
  ],
  [
    'hideTabletLandscapeUp',
    'nave-hide-tablet-landscape-up',
    '{"declarations":{},"media":{"(width >= 56.25em)":{"declarations":{"display":"none"}}}}',
  ],
  [
    'hideDesktopUp',
    'nave-hide-desktop-up',
    '{"declarations":{},"media":{"(width >= 75em)":{"declarations":{"display":"none"}}}}',
  ],
  [
    'stackPhoneOnly',
    'nave-stack-phone-only',
    '{"declarations":{},"media":{"(width < 37.5em)":{"declarations":{"flex-direction":"column"}}}}',
  ],
  [
    'wFullPhoneOnly',
    'nave-w-full-phone-only',
    '{"declarations":{},"media":{"(width < 37.5em)":{"declarations":{"width":"100%"}}}}',
  ],
]
