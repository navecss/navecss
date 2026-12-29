/**
The arrow and the cross Nave draws in the parts an app leaves empty, and the place of a Select's scroll arrows.
 */
import type { AtomDefinition } from '@navecss/core/atoms'

import { arrow, type Declarations, lessAbsorbed, ringRoom, V } from './shared.ts'

/**
 * The margin that moves a mark of the given width from the middle of a field's square button to where
 * a Select has its arrow: as far from the field's edge as the text is from the other one. The box
 * around the button pads what its invalid border gains, so the margin leaves that length out.
 */
const fieldInset = (markWidth: string): string =>
  `calc(${V('size-control-sm')} - 2 * ${lessAbsorbed('spacing-control-md')} - ${markWidth})`

/**
How far a scroll arrow reaches over the list, past the popup's padding.
 */
const scrollArrowOverlap = V('size-icon-sm')

/**
The height of a scroll arrow: the popup's padding and the part of the list it covers. It is also the
list's scroll padding on that edge, so that an item the keyboard moves to stops clear of the arrow
with room for its focus ring.
 */
const scrollArrowSize = `calc(${ringRoom(6, 'spacing-control-sm')} + ${scrollArrowOverlap})`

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
  // Base UI takes it out of the flow and gives it no place. Beside a `Select.List`, which scrolls
  // inside the popup, it goes over an edge of the popup. Without one the popup itself scrolls, the
  // arrows with it, so there they get no place. It scrolls the list while the pointer is on it, so
  // it is as wide as the popup.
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
      '[role="presentation"] > &': {
        'box-sizing': 'border-box',
        display: 'flex',
        'align-items': 'center',
        'justify-content': 'center',
        'inset-inline-start': V('border-width-sm'),
        // Not both insets: an app that centres the arrow with `left: 50%` and a `translate` keeps it whole.
        'inline-size': `calc(100% - 2 * ${V('border-width-sm')})`,
        'block-size': scrollArrowSize,
        'background-color': 'inherit',
      },
      '[role="presentation"] > &[data-direction="up"]': {
        'inset-block-start': V('border-width-sm'),
        'border-start-start-radius': 'inherit',
        'border-start-end-radius': 'inherit',
      },
      '[role="presentation"] > &[data-direction="down"]': {
        'inset-block-end': V('border-width-sm'),
        'border-end-start-radius': 'inherit',
        'border-end-end-radius': 'inherit',
      },
      // One the app keeps mounted, while there is nothing to scroll to.
      '[role="presentation"] > &:not([data-visible], [data-ending-style])': {
        visibility: 'hidden',
      },
    },
  },
  baseUiSelectPopup: {
    declarations: {},
    pseudos: {
      // Open over its trigger, the popup is as tall as Base UI makes its positioner. The height left
      // below the trigger is less, and the chosen item would not line up with the trigger's text.
      '&[data-side="none"]': { 'max-block-size': '100%' },
      // The list is positioned and comes after the up arrow, so it paints over it and takes its
      // pointer: it gives up the part the arrow covers.
      '&:has(> [data-direction="up"][data-visible]) > [role="listbox"]': {
        'clip-path': `inset(${scrollArrowOverlap} 0 0)`,
        'scroll-padding-block-start': scrollArrowSize,
      },
      '&:has(> [data-direction="down"][data-visible]) > [role="listbox"]': {
        'scroll-padding-block-end': scrollArrowSize,
      },
    },
  },
}
