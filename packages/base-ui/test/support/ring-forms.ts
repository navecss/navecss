/**
 * The lengths the focus ring gives the stylesheet, as the tests expect them: the ring's own
 * expression, the room a container or a gap keeps for it, the private property the active option's
 * band and the Slider's bar read the width through, and the dialog's inset. Written here on their
 * own, not imported from `styles/`, so a change there is compared with something. Data only, so a
 * test that runs in a browser can read it.
 */
export const PREFIX = 'nave-base-ui-'
export const BAND = `${PREFIX}active-option`
export const DIALOG = `${PREFIX}dialog-popup`

export const RING_LENGTH = 'round(down, max(2px, 0.125rem), 1px)'
export const RING_PROPERTY = '--_nave-ring-width'
export const RING_READ = `var(${RING_PROPERTY})`
export const RING_WIDTH = `var(--nave-border-width-focus, ${RING_LENGTH})`
export const RING_INSET = `calc(-1 * (${RING_READ} + ${RING_LENGTH}))`
export const BAND_RADIUS = `calc(var(--nave-radius-sm) + ${RING_READ} + ${RING_LENGTH})`
export const DIALOG_INSET = 'min(var(--nave-spacing-content-lg), max(24px, 6vw))'

export const THUMB = `${PREFIX}slider-thumb`

export const BAND_RULE = '&[data-highlighted]::before'
export const THUMB_RULE = '&:has(:focus-visible)'
export const BAR_RULE = '&:has(:focus-visible)::before'
export const VERTICAL_BAR_RULE = '&[data-orientation="vertical"]:has(:focus-visible)::before'

/**
 * The room for the ring: 4px and 6px at a 16px root, in both units, or the spacing token when it
 * is larger. The chips' padding takes off the token what the box around them pads at rest.
 */
export const ROOM = {
  'control-sm at 4px': 'max(4px, 0.25rem, var(--nave-spacing-control-sm))',
  'control-sm at 6px': 'max(6px, 0.375rem, var(--nave-spacing-control-sm))',
  'control-sm less the border at 4px':
    'max(4px, 0.25rem, calc(var(--nave-spacing-control-sm) - var(--nave-border-width-mark) + var(--nave-border-width-sm)))',
  'control-xs at 4px': 'max(4px, 0.25rem, var(--nave-spacing-control-xs))',
} as const

export type Room = keyof typeof ROOM

/**
 * What a room is made of: its floor at a 16px root, and the length it follows above that.
 */
export const roomParts = (room: Room): { readonly floor: number; readonly length: string } => {
  const [, floor, length] = /^max\((\d)px, [\d.]+rem, (.+)\)$/.exec(ROOM[room])!
  return { floor: Number(floor), length: length! }
}

const besideScrollbar = (room: Room): string => `calc(var(--nave-size-control-xs) + ${ROOM[room]})`

const besideScrollArrow = (room: Room): string => `calc(${ROOM[room]} + 1.125rem)`

export interface RoomRow {
  /**
  The class, without the package's prefix.
   */
  readonly name: string
  readonly property: string
  readonly room: Room
  /**
  The nested rule's own selector, empty for the class's own declarations.
   */
  readonly rule: string
  /**
  The length the declaration adds to the room, for what lies between the part and its ring.
   */
  readonly strip?: string
  readonly value: string
}

const roomRow = (name: string, rule: string, property: string, room: Room): RoomRow => ({
  name,
  property,
  room,
  rule,
  value: ROOM[room],
})

const gutterRow = (rule: string, property: string): RoomRow => ({
  ...roomRow('scroll-area-viewport', rule, property, 'control-xs at 4px'),
  strip: 'var(--nave-size-control-xs)',
  value: besideScrollbar('control-xs at 4px'),
})

const scrollArrowRow = (name: string, rule: string, property: string): RoomRow => ({
  ...roomRow(name, rule, property, 'control-sm at 6px'),
  strip: '1.125rem',
  value: besideScrollArrow('control-sm at 6px'),
})

const listBeside = (direction: 'down' | 'up'): string =>
  `&:has(> [data-direction="${direction}"][data-visible]) > [role="listbox"]`

/**
 * Every place the stylesheet keeps room for the ring.
 */
export const ROOM_ROWS: readonly RoomRow[] = [
  roomRow('list-popup', '', 'padding', 'control-sm at 6px'),
  roomRow('list-popup', '', 'scroll-padding', 'control-sm at 6px'),
  roomRow('listbox', '', 'padding', 'control-sm at 6px'),
  roomRow('listbox', '', 'scroll-padding', 'control-sm at 6px'),
  roomRow('scroll-area-viewport', '', 'padding', 'control-xs at 4px'),
  roomRow('scroll-area-viewport', '', 'scroll-padding', 'control-xs at 4px'),
  gutterRow('&[data-has-overflow-y]', 'padding-inline-end'),
  gutterRow('&[data-has-overflow-y]', 'scroll-padding-inline-end'),
  gutterRow('&[data-has-overflow-x]', 'padding-block-end'),
  gutterRow('&[data-has-overflow-x]', 'scroll-padding-block-end'),
  roomRow('accordion-panel', '', 'padding-inline', 'control-xs at 4px'),
  roomRow('accordion-panel', '& > :first-child', 'margin-block-start', 'control-xs at 4px'),
  roomRow('collapsible-panel', '', 'padding-inline', 'control-xs at 4px'),
  roomRow('collapsible-panel', '& > :first-child', 'margin-block-start', 'control-xs at 4px'),
  roomRow('toolbar', '', 'gap', 'control-xs at 4px'),
  roomRow('toolbar', '', 'padding', 'control-xs at 4px'),
  roomRow('toolbar-group', '', 'gap', 'control-xs at 4px'),
  roomRow('toggle-group', '', 'gap', 'control-xs at 4px'),
  roomRow('navigation-menu-list', '', 'gap', 'control-xs at 4px'),
  roomRow('separator', '', 'margin-block', 'control-xs at 4px'),
  roomRow('tab-list', '', 'gap', 'control-sm at 4px'),
  roomRow('chips', '', 'gap', 'control-sm at 4px'),
  roomRow('chips', '', 'padding', 'control-sm less the border at 4px'),
  roomRow('choice-group', '', 'gap', 'control-sm at 4px'),
  scrollArrowRow(
    'scroll-arrow',
    '[role="presentation"]:has(> [role="listbox"]:not([data-side])) > &',
    'block-size',
  ),
  scrollArrowRow('select-popup', listBeside('up'), 'scroll-padding-block-start'),
  scrollArrowRow('select-popup', listBeside('down'), 'scroll-padding-block-end'),
]
