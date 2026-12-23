/**
The overlay completion atoms: the highlight fill and the active-option band, the scrim, the popup,
tooltip and tab-indicator motion, and the arrow's logical sides.
 */
import type { AtomDefinition } from '@navecss/core/atoms'

import {
  motionOff,
  reducedMotion,
  ringInset,
  ringLength,
  ringWidth,
  ringWidthSetter,
  V,
} from './shared.ts'

export const completionAtoms: Record<string, AtomDefinition> = {
  baseUiItemHighlight: {
    declarations: {
      'border-radius': V('radius-sm'),
    },
    pseudos: {
      '[data-highlighted]:not([aria-disabled="true"])': {
        'background-color': V('color-action-highlight'),
      },
    },
  },
  baseUiActiveOption: {
    declarations: {
      position: 'relative',
    },
    pseudos: {
      '[data-highlighted]::before': {
        ...ringWidthSetter,
        content: '""',
        position: 'absolute',
        inset: ringInset,
        'border-style': 'solid',
        'border-width': ringWidth,
        'border-color': 'var(--nave-color-border-focus, currentColor)',
        'border-radius': `calc(${V('radius-sm')} + ${ringWidth} + ${ringLength})`,
        'pointer-events': 'none',
      },
    },
  },
  baseUiBackdrop: {
    declarations: {
      position: 'fixed',
      inset: '0',
      'background-color': V('color-backdrop-modal'),
      'transition-property': 'opacity',
      'transition-duration': V('motion-duration-fast'),
      'transition-timing-function': V('motion-easing-decelerate'),
    },
    pseudos: {
      '[data-starting-style], [data-ending-style]': {
        opacity: '0',
      },
      '[data-ending-style]': {
        'transition-timing-function': V('motion-easing-accelerate'),
      },
    },
    media: { [reducedMotion]: { pseudos: { '&, &[data-instant]': motionOff } } },
  },
  baseUiPopupMotion: {
    declarations: {
      'transition-property': 'opacity',
      'transition-duration': V('motion-duration-fast'),
      'transition-timing-function': V('motion-easing-decelerate'),
    },
    pseudos: {
      '[data-starting-style], [data-ending-style]': {
        opacity: '0',
      },
      '[data-ending-style]': {
        'transition-timing-function': V('motion-easing-accelerate'),
      },
      '[data-instant]': {
        'transition-duration': V('motion-duration-instant'),
      },
    },
    media: { [reducedMotion]: { pseudos: { '&, &[data-instant]': motionOff } } },
  },
  baseUiPopupFade: {
    declarations: {
      'transition-property': 'opacity',
      'transition-duration': V('motion-duration-fast'),
      'transition-timing-function': V('motion-easing-decelerate'),
    },
    pseudos: {
      '[data-starting-style], [data-ending-style]': {
        opacity: '0',
      },
      '[data-ending-style]': {
        'transition-timing-function': V('motion-easing-accelerate'),
      },
    },
    media: { [reducedMotion]: { pseudos: { '&, &[data-instant]': motionOff } } },
  },
  baseUiTooltipMotion: {
    declarations: {
      'transition-property': 'opacity',
      'transition-duration': V('motion-duration-fast'),
      'transition-timing-function': V('motion-easing-decelerate'),
    },
    pseudos: {
      '[data-starting-style], [data-ending-style]': {
        opacity: '0',
      },
      '[data-ending-style]': {
        'transition-timing-function': V('motion-easing-accelerate'),
      },
      '[data-instant]': {
        'transition-duration': V('motion-duration-instant'),
      },
    },
    media: { [reducedMotion]: { pseudos: { '&, &[data-instant]': motionOff } } },
  },
  baseUiTabIndicatorMotion: {
    declarations: {
      'transition-property': 'left, top, width, height',
      'transition-duration': V('motion-duration-base'),
      'transition-timing-function': V('motion-easing-standard'),
    },
    media: { [reducedMotion]: { pseudos: { '&, &[data-instant]': motionOff } } },
  },
  baseUiArrowInline: {
    declarations: {},
    pseudos: {
      '[data-side="inline-start"], [data-side="inline-end"]': {
        position: 'absolute',
        'box-sizing': 'border-box',
        'inline-size': '0.5rem',
        'block-size': '0.5rem',
        'background-color': 'inherit',
        'border-style': 'inherit',
        'border-width': 'inherit',
        'border-color': 'inherit',
        'border-top-style': 'none',
        'border-left-style': 'none',
      },
      '[data-side="inline-start"]': {
        'inset-inline-end': '-0.25rem',
        rotate: '-45deg',
      },
      '[data-side="inline-end"]': {
        'inset-inline-start': '-0.25rem',
        rotate: '135deg',
      },
      '[data-side="inline-start"]:dir(rtl)': {
        rotate: '135deg',
      },
      '[data-side="inline-end"]:dir(rtl)': {
        rotate: '-45deg',
      },
    },
  },
}
