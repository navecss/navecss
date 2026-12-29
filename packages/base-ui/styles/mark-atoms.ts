/**
The arrow and the cross Nave draws in the parts an app leaves empty.
 */
import type { AtomDefinition } from '@navecss/core/atoms'

import { arrow, type Declarations, lessAbsorbed, V } from './shared.ts'

/**
 * The margin that moves a mark of the given width from the middle of a field's square button to where
 * a Select has its arrow: as far from the field's edge as the text is from the other one. The box
 * around the button pads what its invalid border gains, so the margin leaves that length out.
 */
const fieldInset = (markWidth: string): string =>
  `calc(${V('size-control-sm')} - 2 * ${lessAbsorbed('spacing-control-md')} - ${markWidth})`

const crossLine: Declarations = {
  'box-sizing': 'border-box',
  display: 'block',
  flex: 'none',
  'inline-size': '0.75rem',
  'block-size': '0',
  'border-block-start': `${V('border-width-mark')} solid currentColor`,
}

/**
 * The two lines of the cross, one over the other. Turned, each is narrower than it is long, which the
 * outer margins take off.
 */
const cross = (text: Declarations, start: string): Record<string, Declarations> => ({
  '&:empty::before': {
    ...text,
    ...crossLine,
    'margin-inline': `${start} -0.75rem`,
    rotate: '45deg',
  },
  '&:empty::after': {
    content: '""',
    ...crossLine,
    'margin-inline-end': '-0.0625rem',
    rotate: '-45deg',
  },
})

export const markAtoms: Record<string, AtomDefinition> = {
  baseUiArrowMark: {
    declarations: {},
    pseudos: { '&:empty::before': { content: '""', ...arrow } },
  },
  baseUiFieldArrowMark: {
    declarations: {},
    pseudos: {
      '&:empty::before': {
        content: '""',
        ...arrow,
        // The arrow's box and its end margin are 0.5625rem together.
        'margin-inline': `${fieldInset('0.5625rem')} 0.125rem`,
      },
    },
  },
  baseUiCrossMark: {
    declarations: {},
    // The button reaches over the chip's end padding, so that the cross is no further from the edge
    // than the text is, and the button is as wide as before.
    pseudos: {
      '&:empty': { 'margin-inline-end': `calc(-1 * ${V('spacing-control-xs')})` },
      ...cross({ content: '""' }, '-0.0625rem'),
    },
  },
  // Base UI's `x` is the button's only name when the app gives it none, so the cross holds it too, clipped
  // by a line that has no height. Alternative text on an empty string (`"" / "x"`) is not enough: Chromium leaves it out of the
  // name of a button in a flex container, as it is in an InputGroup.
  baseUiFieldCrossMark: {
    declarations: {},
    pseudos: cross({ content: '"x"', overflow: 'hidden' }, fieldInset('0.6875rem')),
  },
  // Where the arrow goes is the app's: Base UI takes it out of the flow and gives it no place. It scrolls
  // the list while the pointer is on it, so it keeps a box larger than the mark.
  baseUiScrollArrow: {
    declarations: {},
    pseudos: {
      '&:empty': {
        display: 'flex',
        'align-items': 'center',
        'justify-content': 'center',
        'inline-size': V('size-icon-sm'),
        'block-size': V('size-icon-sm'),
      },
      '&:empty::before': { content: '""', ...arrow },
      '&[data-direction="up"]:empty::before': { translate: '0 0.125rem', rotate: '225deg' },
    },
  },
}
