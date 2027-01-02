/**
Toolbar, and the Slider.
 */
import type { AtomDefinition } from '@navecss/core/atoms'

import {
  borderSm,
  ringInset,
  ringLength,
  ringRoom,
  ringWidth,
  ringWidthSetter,
  V,
} from './shared.ts'

/**
 * Half the bar that hides the track between a focused thumb and its ring: one border more than the
 * track on each side, for an app that draws the filled part thicker, and half a pixel more, because
 * a thumb an odd number of pixels wide has its centre on half a pixel.
 */
const sliderBarHalf = `calc(${V('border-width-lg')} / 2 + ${V('border-width-sm')} + 0.5px)`

const sliderBar = (thickness: string): string =>
  `calc(${V('border-width-lg')} / 2) solid ${thickness}`

export const toolbarSliderAtoms: Record<string, AtomDefinition> = {
  baseUiToolbar: {
    declarations: {
      display: 'flex',
      'align-items': 'center',
      gap: ringRoom(4, 'spacing-control-xs'),
      padding: ringRoom(4, 'spacing-control-xs'),
      border: borderSm,
      'border-radius': V('radius-control'),
    },
    pseudos: {
      '&[aria-orientation="vertical"]': { 'flex-direction': 'column', 'align-items': 'stretch' },
    },
  },
  baseUiToolbarGroup: {
    declarations: { display: 'flex', gap: ringRoom(4, 'spacing-control-xs') },
    pseudos: { '&[data-orientation="vertical"]': { 'flex-direction': 'column' } },
  },
  baseUiToolbarSeparator: {
    declarations: { flex: 'none', 'align-self': 'stretch' },
    pseudos: {
      '&[aria-orientation="vertical"]': {
        'inline-size': '0',
        'border-inline-start': borderSm,
        'margin-inline': V('spacing-control-xs'),
      },
      '&[aria-orientation="horizontal"]': {
        'block-size': '0',
        'border-block-start': borderSm,
        'margin-block': V('spacing-control-xs'),
      },
    },
  },
  baseUiToolbarLink: {
    declarations: {
      display: 'inline-flex',
      'align-items': 'center',
      'padding-inline': V('spacing-control-sm'),
      color: V('color-content-link'),
      'font-size': V('font-size-sm'),
    },
  },
  baseUiSliderControl: {
    declarations: {
      display: 'flex',
      'align-items': 'center',
      'block-size': V('size-control-sm'),
      'touch-action': 'none',
    },
    pseudos: {
      '&[data-orientation="vertical"]': {
        'flex-direction': 'column',
        'inline-size': V('size-control-sm'),
        'block-size': 'auto',
      },
    },
  },
  baseUiSliderTrack: {
    declarations: {
      flex: '1',
      'block-size': '0',
      'border-block': sliderBar(V('color-border-control')),
    },
    pseudos: {
      '&[data-orientation="vertical"]': {
        flex: '1',
        'inline-size': '0',
        'block-size': 'auto',
        'border-block': 'none',
        'border-inline': sliderBar(V('color-border-control')),
      },
    },
  },
  baseUiSliderThumb: {
    declarations: {
      'inline-size': V('size-icon-md'),
      'block-size': V('size-icon-md'),
      'border-radius': V('radius-full'),
      color: V('color-content-primary'),
    },
    pseudos: {
      '&::after': {
        content: '""',
        position: 'absolute',
        inset: '0',
        'box-sizing': 'border-box',
        border: `calc(${V('size-icon-md')} / 2) solid currentColor`,
        'border-radius': V('radius-full'),
      },
      '&:has(:focus-visible)': {
        ...ringWidthSetter,
        'outline-style': 'solid',
        'outline-width': ringWidth,
        'outline-color': 'var(--nave-color-border-focus, currentColor)',
        'outline-offset': ringLength,
      },
      '&:has(:focus-visible)::before': {
        ...ringWidthSetter,
        content: '""',
        position: 'absolute',
        // Under the thumb's ring and still over the track. Base UI places the thumb with
        // `translate`, which makes it a stacking context, so this one counts inside the thumb only.
        'z-index': '-1',
        'inset-inline': ringInset,
        'inset-block-start': `calc(50% - ${sliderBarHalf})`,
        'block-size': `calc(2 * ${sliderBarHalf})`,
        'background-color': V('color-surface-base'),
      },
      '&[data-orientation="vertical"]:has(:focus-visible)::before': {
        'inset-inline': 'auto',
        'inset-inline-start': `calc(50% - ${sliderBarHalf})`,
        'inline-size': `calc(2 * ${sliderBarHalf})`,
        'inset-block': ringInset,
        'block-size': 'auto',
      },
      '&[data-disabled]': { color: V('color-content-disabled'), cursor: 'not-allowed' },
    },
  },
  baseUiSliderValue: {
    declarations: {
      'font-size': V('font-size-sm'),
      'font-variant-numeric': 'tabular-nums',
      color: V('color-content-secondary'),
    },
  },
}
