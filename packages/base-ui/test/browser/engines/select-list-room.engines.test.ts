/**
 * The focus ring of a Select's items in two more popups, over the trigger with a header or a footer
 * beside the list, and beside the trigger with a list that scrolls: whole in each engine, with the
 * room it takes. Then where it is still cut, and what does not move. The rows with CSS of the app's
 * own are in `select-list-room.browser.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { server } from 'vitest/browser'

import { LIST_ONLY } from '../../support/ring-forms.ts'
import { byTestId, stylesheet } from '../support/page.ts'
import { cutSides, cutsOf } from '../support/ring-photo.ts'
import {
  BESIDE_THE_LIST,
  cutLengths,
  headerOf,
  ringsOf,
  scrollingList,
  type Stop,
  walk,
} from '../support/select-popups.ts'
import { differences, readingOf } from '../support/select-reading.ts'
import {
  boxOf,
  closeSelect,
  openSelect,
  press,
  type SelectScene,
  withoutOwnPadding,
} from '../support/select-scene.ts'
import { px } from '../support/w7-css.ts'
import { required } from '../support/w7-lists.ts'

const TWO_MINUTES = 120_000

afterEach(closeSelect)

interface Row {
  readonly name: string
  readonly scene: SelectScene
}

const PAGES = [
  { dir: 'ltr', root: 16 },
  { dir: 'rtl', root: 16 },
  { dir: 'ltr', root: 10 },
  { dir: 'ltr', root: 32 },
] as const

const onEveryPage = (rows: readonly Row[]): Row[] =>
  PAGES.flatMap((page) =>
    rows.map(({ name, scene }) => ({
      name: `${name}, ${page.dir}, at a ${String(page.root)}px root`,
      scene: { ...scene, ...page },
    })),
  )

const SHAPES = Object.entries(BESIDE_THE_LIST)

/**
Over the trigger, with something beside the list and no arrows.
 */
const OVER: readonly Row[] = [
  ...SHAPES.flatMap(([name, scene]) => [
    { name: `${name} and 3 items`, scene: { ...scene, chosen: 1, count: 3, hasArrows: false } },
    {
      name: `${name} and groups`,
      scene: { ...scene, chosen: 1, count: 6, hasArrows: false, hasGroups: true },
    },
  ]),
  {
    name: 'a header and 60 items',
    scene: { ...BESIDE_THE_LIST['a header'], chosen: 20, hasArrows: false },
  },
]

const SCROLLING = { app: scrollingList(), chosen: 1, count: 60, isBeside: true } as const

/**
Beside the trigger, with nothing but the list and its arrows, and the list made to scroll.
 */
const BESIDE: readonly Row[] = [
  { name: 'a list that scrolls and arrows', scene: SCROLLING },
  { name: 'a list that scrolls and no arrows', scene: { ...SCROLLING, hasArrows: false } },
  { name: 'a list that scrolls, in groups', scene: { ...SCROLLING, hasGroups: true } },
]

const ALL = [
  ['End', 1],
  ['Home', 1],
  ['ArrowDown', 12],
  ['ArrowUp', 12],
] as const

const hasArrows = (scene: SelectScene): boolean => scene.hasArrows !== false

/**
The least an item that took the focus was clear of an arrow that showed.
 */
const leastClear = (stops: readonly Stop[]): number =>
  Math.min(
    ...stops.flatMap(({ box, shown: { down, up } }) => [
      ...(up === undefined ? [] : [box.top - up.bottom]),
      ...(down === undefined ? [] : [down.top - box.bottom]),
    ]),
  )

const sideOf = (): string => required('popup').dataset.side ?? ''

describe('AC-base-ui-bridge-75: the whole ring, over the trigger beside a header or a footer, and beside the trigger in a list that scrolls', () => {
  it.each(onEveryPage([...OVER, ...BESIDE]))(
    'shows at every stop with $name',
    async ({ scene }) => {
      await openSelect(scene)
      const isOver = scene.isBeside !== true
      expect(sideOf() === 'none').toBe(isOver)
      const stops = await walk(ALL)

      expect(stops[0]?.item).toBe(`item-${String((scene.count ?? 60) - 1)}`)
      expect(stops[1]?.item).toBe('item-0')
      expect(cutsOf(ringsOf(stops))).toEqual([])
      expect(stops.some(({ shown }) => Object.keys(shown).length > 0)).toBe(hasArrows(scene))
      const room = px(getComputedStyle(required('list')).paddingTop)
      expect(leastClear(stops)).toBeGreaterThanOrEqual(room - 0.5)
    },
    TWO_MINUTES,
  )

  it.each(onEveryPage([...OVER, ...BESIDE]))(
    'is cut without the six rules with $name (control)',
    async ({ scene }) => {
      await openSelect(scene, withoutOwnPadding())
      const cut = ringsOf(await walk([ALL[0], ALL[1]])).map((ring) => cutSides(ring))

      expect(cut).toHaveLength(2)
      for (const sides of cut) expect(sides).toEqual(expect.arrayContaining(['left', 'right']))
    },
    TWO_MINUTES,
  )

  it('is cut once the list scrolls without the scroll margin of its items beside the trigger (control)', async () => {
    const branch = `, ${LIST_ONLY} > [role="listbox"] [role="option"]`
    const sheet = stylesheet.replace(branch, '')
    expect(sheet).toHaveLength(stylesheet.length - branch.length)

    await openSelect(SCROLLING, sheet)
    const stops = await walk(ALL)

    expect(required('list').scrollHeight).toBeGreaterThan(required('list').clientHeight)
    expect(cutsOf(ringsOf(stops))).not.toEqual([])
  })
})

const WIDE_TRIGGER = `[data-testid='trigger'] { inline-size: 400px }`

const isRtl = (): boolean => document.documentElement.dir === 'rtl'

/**
How far one box starts inside another, along the line.
 */
const startsIn = (inner: DOMRect, outer: DOMRect): number =>
  isRtl() ? outer.right - inner.right : inner.left - outer.left

interface Sizes {
  readonly item: DOMRect
  readonly list: DOMRect
  readonly parts: readonly { readonly box: DOMRect; readonly id: string; readonly seen: number }[]
  readonly popup: DOMRect
  /**
  The list's own padding, which is the room for the ring.
   */
  readonly room: number
}

/**
How many of a part's pixel rows the pointer reaches it on, near where its text starts.
 */
const rowsSeen = (part: HTMLElement): number => {
  const { height, left, right, top } = part.getBoundingClientRect()
  const x = isRtl() ? right - 6 : left + 6
  return Array.from({ length: Math.round(height) }, (_, row) =>
    document.elementFromPoint(x, top + row + 0.5),
  ).filter((hit) => hit === part).length
}

const sizesOf = (): Sizes => ({
  item: boxOf('item-0'),
  list: boxOf('list'),
  parts: ['header', 'footer'].flatMap((id) => {
    const part = byTestId(id)
    return part === undefined ? [] : [{ box: boxOf(id), id, seen: rowsSeen(part) }]
  }),
  popup: boxOf('popup'),
  room: px(getComputedStyle(required('list')).paddingInlineStart),
})

/**
The sizes when the popup opens, and after the keys went to both ends of the list.
 */
const openedAndWalked = async (scene: SelectScene, sheet: string): Promise<[Sizes, Sizes]> => {
  await openSelect(scene, sheet)
  const opened = sizesOf()
  await press('End')
  await press('ArrowUp')
  return [opened, sizesOf()]
}

/**
How far down the popup the header starts.
 */
const headerTops = ({ parts, popup }: Sizes): string[] =>
  parts.filter(({ id }) => id === 'header').map(({ box }) => (box.top - popup.top).toFixed(1))

/**
What a popup may grow by over its padding. Firefox makes one up to 0.8px taller at a 32px root.
 */
const HEIGHT_SLACK = server.browser === 'firefox' ? 1 : 0.5

describe('AC-base-ui-bridge-75: what the room for the ring takes', () => {
  it.each(onEveryPage(OVER))(
    'leaves what is beside the list where it was, clear of the list, with $name',
    async ({ scene }) => {
      const before = await openedAndWalked(scene, withoutOwnPadding())
      const after = await openedAndWalked(scene, stylesheet)

      for (const [index, { item, list, parts, popup, room }] of after.entries()) {
        const base = before[index]!
        expect(parts.length).toBeGreaterThan(0)
        expect(getComputedStyle(required('list')).overflowY).toBe('auto')
        for (const [place, { box, id }] of parts.entries()) {
          const was = base.parts[place]!
          const overlap = Math.min(box.bottom, list.bottom) - Math.max(box.top, list.top)
          expect(overlap, `${id} under the list`).toBeLessThanOrEqual(0.02)
          expect(startsIn(box, popup)).toBeCloseTo(startsIn(was.box, base.popup), 1)
          expect(startsIn(item, popup) - startsIn(box, popup)).toBeCloseTo(room, 1)
        }
        expect(popup.width - base.popup.width).toBeCloseTo(2 * room, 1)
        // Base UI makes a popup taller as it scrolls, and only then by whole pixels.
        expect(popup.height - base.popup.height).toBeLessThan(2 * room + HEIGHT_SLACK)
        expect(popup.height - base.popup.height).toBeGreaterThanOrEqual(-0.1)
      }
      expect(after[0].room).toBe(scene.root === 32 ? 12 : 6)
      expect(headerTops(after[0])).toEqual(headerTops(before[0]))
      // At its greatest height the popup scrolls its header away with the items, so this is as it opens.
      const seen = after[0].parts.map((part) => part.seen)
      expect(seen).toEqual(before[0].parts.map((part) => part.seen))
      const [first] = after[0].parts
      expect(first?.seen).toBeGreaterThan(first?.id === 'header' ? 20 : 0)
    },
    TWO_MINUTES,
  )

  it.each(onEveryPage(OVER.filter(({ scene }) => scene.count === 3)))(
    'takes the width off the items under a trigger wider than they need, with $name',
    async ({ scene }) => {
      const wide = { ...scene, app: WIDE_TRIGGER }
      const [before] = await openedAndWalked(wide, withoutOwnPadding())
      const [after] = await openedAndWalked(wide, stylesheet)

      expect(before.popup.width).toBeGreaterThanOrEqual(400)
      expect(after.popup.width).toBeCloseTo(before.popup.width, 1)
      expect(before.item.width - after.item.width).toBeCloseTo(2 * after.room, 1)
    },
    TWO_MINUTES,
  )

  it.each(onEveryPage(BESIDE))(
    'takes the height off the popup and moves no item to the side with $name',
    async ({ scene }) => {
      const [before] = await openedAndWalked(scene, withoutOwnPadding())
      const [after] = await openedAndWalked(scene, stylesheet)

      expect(before.popup.height - after.popup.height).toBeCloseTo(2 * after.room, 1)
      expect(after.popup.width).toBeCloseTo(before.popup.width, 1)
      expect(startsIn(after.item, after.popup)).toBeCloseTo(startsIn(before.item, before.popup), 1)
    },
    TWO_MINUTES,
  )
})

/**
Where the README says Nave makes no room: the ring is still cut, and everything is where it was.
 */
const STILL_CUT: readonly Row[] = [
  {
    name: 'the list in an element of the app, over the trigger',
    scene: { chosen: 1, count: 3, hasArrows: false, isListWrapped: true },
  },
  {
    name: 'a list that scrolls in an element of the app, beside the trigger',
    scene: { ...SCROLLING, hasArrows: false, isListWrapped: true },
  },
  {
    name: 'a header over a list that scrolls, beside the trigger',
    scene: { ...SCROLLING, ...BESIDE_THE_LIST['a header'], hasArrows: false },
  },
  {
    name: 'a footer under a list that scrolls, beside the trigger',
    scene: { ...SCROLLING, ...BESIDE_THE_LIST['a footer'], hasArrows: false },
  },
]

/**
The boxes of the list and of what the app has around it, which a reading of the items does not hold.
 */
const boxesOn = async (scene: SelectScene, sheet: string): Promise<string> => {
  await openSelect(scene, sheet)
  const parts = ['header', 'footer', 'app', 'list'].flatMap((id) => byTestId(id) ?? [])
  return JSON.stringify(parts.map((part) => part.getBoundingClientRect()))
}

describe('AC-base-ui-bridge-76: where the ring is still cut', () => {
  it.each(STILL_CUT)('is as it was, and cut, with $name', async ({ scene }) => {
    const before = await readingOf(scene, withoutOwnPadding())
    const after = await readingOf(scene, stylesheet)
    expect(differences(after, before)).toEqual([])
    expect(after.get('side') === 'none').toBe(scene.isBeside !== true)

    const unpadded = await boxesOn(scene, withoutOwnPadding())
    expect(await boxesOn(scene, stylesheet)).toBe(unpadded)
    const rings = ringsOf(await walk([ALL[0], ALL[1]]))
    expect(rings.filter((ring) => cutSides(ring).length > 0)).toHaveLength(2)
  })

  it(
    'is cut at one stop or more under a 40px header with scroll arrows, and the list never covers the header',
    async () => {
      await openSelect({ before: headerOf(40), chosen: 0, count: 60 })
      let isCut = false
      for (let presses = 0; presses < 60; presses += 1) {
        if (isCut) await press('ArrowDown')
        else isCut = cutsOf(ringsOf(await walk([['ArrowDown', 1]]))).length > 0
        expect(boxOf('header').bottom - boxOf('list').top).toBeLessThanOrEqual(0.02)
      }

      expect(sideOf()).toBe('none')
      expect(document.activeElement).toBe(required('item-59'))
      expect(isCut).toBe(true)
    },
    TWO_MINUTES,
  )

  it.each(SHAPES.filter(([name]) => name !== 'a header button'))(
    'is whole at every stop with %s once the arrows are left out',
    async (_name, scene) => {
      await openSelect({ ...scene, chosen: 0, count: 60, hasArrows: false })
      expect(sideOf()).toBe('none')
      const stops = await walk([
        ['ArrowDown', 59],
        ['Home', 1],
        ['End', 1],
        ['ArrowUp', 59],
      ])

      expect(new Set(stops.map(({ item }) => item)).size).toBe(60)
      expect(cutsOf(ringsOf(stops))).toEqual([])
    },
    TWO_MINUTES,
  )
})

const HEADER = BESIDE_THE_LIST['a header']

const MIDDLE = { chosen: 30, count: 60 } as const

describe('AC-base-ui-bridge-76: what Nave cuts off a list while an arrow shows', () => {
  it.each([
    { isAlone: true, name: 'the list alone, over the trigger', scene: MIDDLE },
    { isAlone: true, name: 'the list alone, beside it', scene: { ...SCROLLING, ...MIDDLE } },
    { isAlone: false, name: 'a header, over the trigger', scene: { ...MIDDLE, ...HEADER } },
    {
      isAlone: false,
      name: 'a header, beside it',
      scene: { ...SCROLLING, ...MIDDLE, ...HEADER },
    },
  ] satisfies readonly (Row & { readonly isAlone: boolean })[])(
    'is as long as the README says with $name',
    async ({ isAlone, scene }) => {
      await openSelect(scene)
      const { clipPath } = getComputedStyle(required('list'))
      const [start, , end] = clipPath
        .matchAll(/([\d.]+)px/g)
        .map(([, length]) => (Number(length) / 16).toFixed(1))
        .toArray()
      const said = cutLengths()

      expect(document.querySelectorAll('[data-direction][data-visible]')).toHaveLength(2)
      expect(start).toBe(isAlone ? said.alone : said.withMore)
      expect(end).toBe(isAlone ? said.end : '0.0')
    },
  )
})

const ORDINARY: readonly Row[] = [
  ...[3, 60].flatMap((count) =>
    [false, true].flatMap((isBeside) => {
      const place = isBeside ? 'beside' : 'over'
      const scene = { count, isBeside }
      return [
        { name: `${String(count)} items ${place} the trigger`, scene },
        {
          name: `${String(count)} items ${place} the trigger, right to left`,
          scene: { ...scene, dir: 'rtl' } as const,
        },
      ]
    }),
  ),
  { name: 'groups over the trigger', scene: { count: 60, hasGroups: true } },
  { name: 'groups beside the trigger', scene: { count: 60, hasGroups: true, isBeside: true } },
  { name: "60 items near the window's top", scene: { count: 60, top: 4 } },
  { name: 'no Select.List over the trigger', scene: { count: 60, hasList: false } },
  {
    name: 'no Select.List beside the trigger',
    scene: { count: 60, hasList: false, isBeside: true },
  },
  { name: 'a header beside the trigger', scene: { ...HEADER, count: 60, isBeside: true } },
]

/**
The sheet with the popup's scroll padding kept where its list has the padding.
 */
const withScrollPadding = (): string => {
  const sheet = stylesheet.replace('padding: 0; scroll-padding: 0;', 'padding: 0;')
  expect(sheet).not.toBe(stylesheet)
  return sheet
}

describe('AC-base-ui-bridge-76: an ordinary Select does not move', () => {
  it.each(ORDINARY)(
    'keeps every box and every stop with $name',
    async ({ scene }) => {
      const before = await readingOf(scene, withoutOwnPadding())
      const after = await readingOf(scene, stylesheet)

      expect(
        before
          .keys()
          .filter((name) => name.startsWith('item-'))
          .toArray().length,
      ).toBeGreaterThan(8)
      expect(before.has('End stops at')).toBe(true)
      expect(differences(after, before)).toEqual([])
    },
    TWO_MINUTES,
  )

  it("moves the keyboard's stops beside the trigger by the padding when the popup keeps its scroll padding (control)", async () => {
    const scene = { count: 60, isBeside: true }
    const before = await readingOf(scene, withoutOwnPadding())
    const after = await readingOf(scene, withScrollPadding())
    const moved = Number(before.get('ArrowDown top')) - Number(after.get('ArrowDown top'))

    expect(moved).toBeCloseTo(6, 1)
    expect(differences(after, before)).not.toEqual([])
  })
})
