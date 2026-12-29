/**
 * Pieces the role atoms share. Not an atom, and not shipped: `styles/` is build input.
 */
export type Declarations = Record<string, string>

export const V = (name: string): string => `var(--nave-${name})`

/**
 * The focus ring's offset, and its width where no token gives one: 2px at a 16px root, growing with
 * the root font size in whole pixels and never thinner. Core's `focusRing` atom declares the same.
 */
export const ringLength = 'round(down, max(2px, 0.125rem), 1px)'

/**
 * The ring's width as the parts that compute from it read it. A token of the wrong type would take
 * a whole `calc()` with it, and the band or the bar it draws. This property is registered as a
 * length, so there it falls back to its initial value instead.
 */
export const ringWidth = 'var(--_nave-ring-width)'

/**
 * Gives an element the ring width it reads. It is not inherited, so every element that reads it
 * has to declare it.
 */
export const ringWidthSetter: Declarations = {
  '--_nave-ring-width': `var(--nave-border-width-focus, ${ringLength})`,
}

/**
 * Registers `ringWidth`. It belongs to no layer, so it goes after the layer block of each sheet
 * that reads the property.
 */
export const ringWidthRule = `@property --_nave-ring-width {
  syntax: '<length>';
  inherits: false;
  initial-value: 2px;
}
`

/**
How far the ring reaches outside its control, as an inset.
 */
export const ringInset = `calc(-1 * (${ringWidth} + ${ringLength}))`

/**
 * The resting padding of a control whose invalid border is wider: what the border gains, so that
 * the padding can give it up and nothing inside moves.
 */
export const absorbedBorder = `calc(${V('border-width-mark')} - ${V('border-width-sm')})`

/**
 * A spacing token less `absorbedBorder`. It is the padding of a part inside a box that already pads
 * that much, so that its content starts where it would beside the resting border alone, and the
 * padding a control is left with once its own border has grown.
 */
export const lessAbsorbed = (space: string): string =>
  `calc(${V(space)} - ${V('border-width-mark')} + ${V('border-width-sm')})`

/**
 * A gap or a padding that leaves the focus ring room: a spacing token, as `read` gives it, and
 * never less than `px` at a 16px root, in both units. It is never computed from the ring's width: a
 * width of the wrong type would take the padding with it, as a border width that `read` adds still
 * can.
 */
export const ringRoom = (px: 4 | 6, space: string, read = V): string =>
  `max(${String(px)}px, ${String(px / 16)}rem, ${read(space)})`

/**
 * The dialog's padding and its inset from the window: the spacing token, less on a narrow window at
 * large text, where it would leave the content too little room.
 */
export const dialogInset = `min(${V('spacing-content-lg')}, max(24px, 6vw))`

/**
A boundary between surfaces: the quiet default border.
 */
export const borderSm = `${V('border-width-sm')} solid ${V('color-border-default')}`

/**
A painted control's boundary.
 */
export const borderControl = `${V('border-width-sm')} solid ${V('color-border-control')}`

export const reducedMotion = '(prefers-reduced-motion: reduce)'

/**
Reduced motion collapses a transition by its duration, never by dropping the property.
 */
export const motionOff = { 'transition-duration': `calc(0 * ${V('motion-duration-fast')})` }

export const placeholder: Declarations = { color: V('color-content-tertiary'), opacity: '1' }

export const invalidBoundary: Declarations = {
  'border-color': V('color-feedback-danger'),
  'border-width': V('border-width-mark'),
}

export const disabledControl: Declarations = {
  'border-color': V('color-border-disabled'),
  color: V('color-content-disabled'),
  cursor: 'not-allowed',
}

/**
The marks Nave draws, in the text's colour: a tick, a dot, an arrow and a cross.
 */
export const tick: Declarations = {
  'box-sizing': 'border-box',
  display: 'block',
  'inline-size': '0.3125rem',
  'block-size': '0.5625rem',
  'margin-block-start': '-0.125rem',
  'border-right': `${V('border-width-mark')} solid currentColor`,
  'border-bottom': `${V('border-width-mark')} solid currentColor`,
  rotate: '45deg',
}

export const dot: Declarations = {
  'box-sizing': 'border-box',
  display: 'block',
  'inline-size': '0',
  'block-size': '0',
  border: `${V('border-width-lg')} solid currentColor`,
  'border-radius': V('radius-full'),
}

/**
An arrow pointing down: a square turned a half quarter, with two of its sides drawn. Its corners reach
past its sides, into the margins.
 */
export const arrow: Declarations = {
  'box-sizing': 'border-box',
  display: 'block',
  'inline-size': '0.4375rem',
  'block-size': '0.4375rem',
  'margin-inline': '0.125rem',
  'border-right': `${V('border-width-mark')} solid currentColor`,
  'border-bottom': `${V('border-width-mark')} solid currentColor`,
  translate: '0 -0.125rem',
  rotate: '45deg',
}
