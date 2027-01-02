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
 * Half the bar behind a focused thumb: one `sm` border more than the track on each side, and half a
 * pixel more, because a thumb an odd number of pixels wide has its centre on half a pixel.
 */
const BAR_HALF = 'calc(var(--nave-border-width-lg) / 2 + var(--nave-border-width-sm) + 0.5px)'

/**
 * Where the bar sits across the track and how thick it is, in both orientations.
 */
export const BAR_ROWS = [
  { property: 'inset-block-start', rule: BAR_RULE, value: `calc(50% - ${BAR_HALF})` },
  { property: 'block-size', rule: BAR_RULE, value: `calc(2 * ${BAR_HALF})` },
  { property: 'inset-inline-start', rule: VERTICAL_BAR_RULE, value: `calc(50% - ${BAR_HALF})` },
  { property: 'inline-size', rule: VERTICAL_BAR_RULE, value: `calc(2 * ${BAR_HALF})` },
] as const

/**
 * Those four, in a Slider's thumb, as the px lengths they are admitted as.
 */
export const BAR_ADMISSION = {
  isAt: (item: {
    readonly owner: string
    readonly property: string
    readonly rule: string
    readonly value: string
  }): boolean =>
    item.owner === THUMB &&
    BAR_ROWS.some(
      ({ property, rule, value }) =>
        item.property === property && item.rule === rule && item.value === value,
    ),
  reason: 'A thumb of an odd size sits on a half pixel, and the bar covers it.',
}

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

/**
 * A Select's popup with nothing in it but its list and the two scroll arrows, whose padding is on
 * the list.
 */
export const LIST_ONLY = '&:not(:has(> :not([role="listbox"], [data-direction])))'

/**
 * The lists that have a padding, and their items: in such a popup, and over the trigger in every
 * other one too, inside the popup's own padding.
 */
export const PADDED_LIST = `&[data-side="none"] > [role="listbox"], ${LIST_ONLY} > [role="listbox"]`
export const PADDED_ITEM = `&[data-side="none"] > [role="listbox"] [role="option"], ${LIST_ONLY} > [role="listbox"] [role="option"]`

const shows = (direction: 'down' | 'up'): string =>
  `:has(> [data-direction="${direction}"][data-visible])`

const P = ROOM['control-sm at 6px']
const UNDER_UP = `calc(${P} + 1.125rem + var(--nave-border-width-sm))`

const listClip = (arrows: string, value: string): RoomRow => ({
  ...roomRow(
    'select-popup',
    `${LIST_ONLY}${arrows} > [role="listbox"]`,
    'clip-path',
    'control-sm at 6px',
  ),
  value,
})

/**
 * The three clips that hold the room in a longer value: what hides a padded list's items past the
 * scroll arrows that show.
 */
export const CLIP_ROWS: readonly RoomRow[] = [
  listClip(shows('up'), `inset(${UNDER_UP} 0 0)`),
  listClip(shows('down'), `inset(0 0 ${P})`),
  listClip(shows('up') + shows('down'), `inset(${UNDER_UP} 0 ${P})`),
]

const listBeside = (direction: 'down' | 'up'): string =>
  `&:has(> [data-direction="${direction}"][data-visible]) > [role="listbox"]`

/**
 * Every padding, margin, gap and height the stylesheet keeps room for the ring in.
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
  roomRow('select-popup', PADDED_LIST, 'padding', 'control-sm at 6px'),
  roomRow('select-popup', PADDED_ITEM, 'scroll-margin-block', 'control-sm at 6px'),
]

/**
Every declaration that holds a room, the clips too.
 */
export const HOLDING_ROWS: readonly RoomRow[] = [...ROOM_ROWS, ...CLIP_ROWS]
