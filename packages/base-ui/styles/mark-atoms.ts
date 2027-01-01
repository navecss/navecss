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
How far a scroll arrow reaches over the list, past the popup's padding. With that padding it makes
the arrow 24px high at a 16px root.
 */
const scrollArrowOverlap = '1.125rem'

/**
The height of a scroll arrow: the popup's padding and the part of the list it covers. It is also the
list's scroll padding on that edge, so that an item the keyboard moves to stops clear of the arrow
with room for its focus ring.
 */
const scrollArrowSize = `calc(${ringRoom(6, 'spacing-control-sm')} + ${scrollArrowOverlap})`

/**
The padding of a list's popup, which holds the focus ring of the items at its edges.
 */
const popupPadding = ringRoom(6, 'spacing-control-sm')

/**
What the up arrow covers of a list that has the popup's padding: the clip of any other list, and
that padding.
 */
const underUpArrow = `calc(${popupPadding} + ${scrollArrowOverlap} + ${V('border-width-sm')})`

/**
 * A popup with nothing in it but a Select's list and the scroll arrows. What the app adds beside
 * them, such as a header, stands on the popup's padding, so such a popup keeps it.
 */
const LIST_ONLY = '&:not(:has(> :not([role="listbox"], [data-direction])))'
const UP_SHOWS = ':has(> [data-direction="up"][data-visible])'
const DOWN_SHOWS = ':has(> [data-direction="down"][data-visible])'

/**
 * The part of a field that comes before its input, which may sit inside another part of the field,
 * as in the Combobox's Chips. The input is an `input` that has the `combobox` role: Base UI's hidden
 * input has no role, and its triggers have the role without being inputs.
 */
const BEFORE_INPUT = ':has(~ input[role="combobox"], ~ * input[role="combobox"])'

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
      // Base UI also lets the Icon sit in the InputGroup itself, where no button centres it.
      '[role="group"] > &:empty::before': {
        'margin-inline': `0.125rem calc(${lessAbsorbed('spacing-control-md')} + 0.125rem)`,
        'align-self': 'center',
      },
      // A trigger that holds the value is not a square button, so its arrow needs no shift.
      '[aria-haspopup="dialog"] > &:empty::before': { 'margin-inline': '0.125rem' },
      // A trigger before the input takes the same inset from the other edge.
      [`[role="group"] > ${BEFORE_INPUT} > &:empty::before`]: {
        'margin-inline': `0.125rem ${fieldInset('0.5625rem')}`,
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
    pseudos: {
      ...cross({ content: '"x"', overflow: 'hidden' }, fieldInset('0.6875rem')),
      // A clear button before the input takes the same inset from the other edge.
      [`[role="group"] > &${BEFORE_INPUT}:empty::before`]: {
        'margin-inline': '-0.0625rem -0.75rem',
      },
      [`[role="group"] > &${BEFORE_INPUT}:empty::after`]: {
        'margin-inline-end': `calc(${fieldInset('0.6875rem')} - 0.0625rem)`,
      },
    },
  },
  // Base UI takes it out of the flow and gives it no place. Beside a `Select.List`, which scrolls
  // inside the popup, it goes over an edge of the popup. Without one the popup itself scrolls, the
  // arrows with it, so there they get no place, and neither do arrows that are not the popup's
  // children. The positioner has `role="presentation"` too, so the keys also ask for the list among
  // the arrow's siblings. It scrolls the list while the pointer is on it, so it is as wide as the popup.
  baseUiScrollArrow: {
    declarations: {},
    pseudos: {
      // At least 24px each way, the smallest target a pointer is given here. The sizes are minimums, so an
      // arrow the app stretches across the list stays as wide.
      '&:empty': {
        display: 'flex',
        'align-items': 'center',
        'justify-content': 'center',
        'min-inline-size': V('size-control-xs'),
        'min-block-size': V('size-control-xs'),
      },
      '&:empty::before': { content: '""', ...arrow },
      '&[data-direction="up"]:empty::before': { translate: '0 0.125rem', rotate: '225deg' },
      '[role="presentation"]:has(> [role="listbox"]:not([data-side])) > &': {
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
      '[role="presentation"]:has(> [role="listbox"]:not([data-side])) > &[data-direction="up"]': {
        'inset-block-start': V('border-width-sm'),
        'border-start-start-radius': 'inherit',
        'border-start-end-radius': 'inherit',
      },
      '[role="presentation"]:has(> [role="listbox"]:not([data-side])) > &[data-direction="down"]': {
        'inset-block-end': V('border-width-sm'),
        'border-end-start-radius': 'inherit',
        'border-end-end-radius': 'inherit',
      },
      // One the app keeps mounted, while there is nothing to scroll to.
      '[role="presentation"]:has(> [role="listbox"]:not([data-side])) > &:not([data-visible], [data-ending-style])':
        {
          visibility: 'hidden',
        },
    },
  },
  baseUiSelectPopup: {
    declarations: {},
    pseudos: {
      // Open over its trigger, the popup places the arrows inside itself, so that they stay inside
      // a height the app gives it.
      '&[data-side="none"]': { position: 'relative' },
      // There the popup is as tall as Base UI makes its positioner. The height left below the trigger
      // is less, and the chosen item would not line up with the trigger's text. Base UI gives that
      // height inline, and clears it when the items change while the popup is open: a percentage would
      // then have nothing to resolve against and the popup would leave the window, so the cap holds
      // only while the inline height does. A plain `*=` would also match `line-height`, `min-height`
      // and `max-height`.
      '&[data-side="none"]:is([style^="height: 100%"], [style*=" height: 100%"])': {
        'max-block-size': '100%',
      },
      // The list is positioned and comes after the up arrow, so it paints over it and takes its
      // pointer: it gives up the part the arrow covers. Over its trigger the arrow is placed inside
      // the popup's border, so its lower edge is a border's width further down, and the clip takes
      // that too.
      '&:has(> [data-direction="up"][data-visible]) > [role="listbox"]': {
        'clip-path': `inset(calc(${scrollArrowOverlap} + ${V('border-width-sm')}) 0 0)`,
        'scroll-padding-block-start': scrollArrowSize,
      },
      '&:has(> [data-direction="down"][data-visible]) > [role="listbox"]': {
        'scroll-padding-block-end': scrollArrowSize,
      },
      // A list that scrolls cuts off what is outside its box. Its items filled that box, and their
      // focus rings are drawn outside them. So the list takes the popup's padding, which puts the
      // ring inside the box and leaves every item where it was. The popup's scroll padding goes too,
      // or beside its trigger, where the popup is what scrolls, the room would count twice.
      [`${LIST_ONLY}:has(> [role="listbox"])`]: { padding: '0', 'scroll-padding': '0' },
      // Over its trigger the list is always what scrolls, so there it has the padding beside a header
      // too, inside the popup's own. Base UI gives the list `max-height: 100%`, which has to count
      // the padding.
      [`&[data-side="none"] > [role="listbox"], ${LIST_ONLY} > [role="listbox"]`]: {
        'box-sizing': 'border-box',
        padding: popupPadding,
      },
      // The room for the ring of an item the keyboard moves to. It is a margin of the items and not a
      // scroll padding of the list, so that it still holds under a scroll padding of the app's.
      [`&[data-side="none"] > [role="listbox"] [role="option"], ${LIST_ONLY} > [role="listbox"] [role="option"]`]:
        { 'scroll-margin-block': popupPadding },
      // The padding scrolls with the items, so they reach the popup's border, where they would show
      // past the arrows. The clips hide them there. With both arrows both clips apply at once, and
      // one declaration has to hold the two.
      [`${LIST_ONLY}${UP_SHOWS} > [role="listbox"]`]: {
        'clip-path': `inset(${underUpArrow} 0 0)`,
      },
      [`${LIST_ONLY}${DOWN_SHOWS} > [role="listbox"]`]: {
        'clip-path': `inset(0 0 ${popupPadding})`,
      },
      [`${LIST_ONLY}${UP_SHOWS}${DOWN_SHOWS} > [role="listbox"]`]: {
        'clip-path': `inset(${underUpArrow} 0 ${popupPadding})`,
      },
    },
  },
}
