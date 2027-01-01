/**
 * The padding of a Select's list under the app's own CSS: the class the README gives the lists Nave
 * makes no room in, a padding of the app's own, and the CSS of an app's that cuts the ring off again
 * or changes a size. The three engines read the rows with no such CSS in
 * `engines/select-list-room.engines.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { stylesheet } from './support/page.ts'
import { cutSides, cutsOf } from './support/ring-photo.ts'
import {
  BESIDE_THE_LIST,
  inConsumer,
  listClass,
  ringsOf,
  scrollingList,
  walk,
} from './support/select-popups.ts'
import { differences, readingOf } from './support/select-reading.ts'
import {
  boxOf,
  closeSelect,
  openSelect,
  type SelectScene,
  withoutOwnPadding,
} from './support/select-scene.ts'
import { required } from './support/w7-lists.ts'

const TWO_MINUTES = 120_000

afterEach(closeSelect)

const KEYS = [
  ['End', 1],
  ['Home', 1],
  ['ArrowDown', 12],
  ['ArrowUp', 12],
] as const

const HEADER = BESIDE_THE_LIST['a header']

/**
The places the README gives its class for, with what the app has there already.
 */
const LIMITS: readonly { app: string; name: string; scene: SelectScene }[] = [
  {
    app: '',
    name: 'a list in an element of the app, over the trigger',
    scene: { chosen: 1, count: 3, hasArrows: false, isListWrapped: true },
  },
  {
    app: scrollingList(),
    name: 'a list that scrolls in an element of the app, beside the trigger',
    scene: { chosen: 1, count: 60, hasArrows: false, isBeside: true, isListWrapped: true },
  },
  {
    app: scrollingList(),
    name: 'a header over a list that scrolls, beside the trigger',
    scene: { ...HEADER, chosen: 1, count: 60, hasArrows: false, isBeside: true },
  },
]

const cutsOn = async (keys: Parameters<typeof walk>[0]): Promise<string[]> => {
  const stops = await walk(keys)
  return cutsOf(ringsOf(stops))
}

describe("AC-base-ui-bridge-76: the README's class for the Select.List", () => {
  it.each(LIMITS.flatMap((row) => [10, 16, 32].map((root) => ({ ...row, root }))))(
    'gives every item a whole ring at a $root px root in $name',
    async ({ app, root, scene }) => {
      await openSelect({ ...scene, app: `${app}\n${listClass()}`, root })
      expect(required('popup').dataset.side === 'none').toBe(scene.isBeside !== true)

      expect(await cutsOn(KEYS)).toEqual([])
    },
    TWO_MINUTES,
  )

  it.each(LIMITS)('is what makes it whole in $name (control)', async ({ app, scene }) => {
    await openSelect({ ...scene, app })

    expect(await cutsOn([KEYS[0], KEYS[1]])).toHaveLength(2)
  })
})

const onPopup = (css: string): string => inConsumer(`[data-testid='popup'] { ${css} }`)

/**
The popup's padding taken off, and one of the app's own put on the list.
 */
const movedToList = (px: number): string =>
  `${onPopup('padding: 0')}\n${inConsumer(`.list { padding: ${String(px)}px }`)}`

describe("AC-base-ui-bridge-76: a padding of the app's own", () => {
  it.each(Object.entries(BESIDE_THE_LIST))(
    'keeps every box and every key stop over the trigger with %s and 3 items, with padding: 0 on the popup and 8px on the list',
    async (_name, part) => {
      const scene = { ...part, app: movedToList(8), count: 3, hasArrows: false }
      const before = await readingOf(scene, withoutOwnPadding())
      const after = await readingOf(scene, stylesheet)

      expect(after.get('side')).toBe('none')
      expect(getComputedStyle(required('list')).padding).toBe('8px')
      expect(differences(after, before)).toEqual([])
    },
  )

  it(
    'keeps every box as 60 items under a header open, and stops each key 6px further in, with padding: 0 on the popup and 8px on the list',
    async () => {
      const scene = { ...HEADER, app: movedToList(8), count: 60, hasArrows: false }
      const before = await readingOf(scene, withoutOwnPadding())
      const after = await readingOf(scene, stylesheet)
      const names = differences(after, before).map((line) => line.split(':', 1)[0])

      expect(after.get('side')).toBe('none')
      expect(names).toEqual(['ArrowDown top', 'ArrowUp top', 'Home top', 'End top'])
      const moved = names.map((name) => Number(after.get(name!)) - Number(before.get(name!)))
      for (const [index, by] of [-6, 6, 6, -6].entries()) expect(moved[index]).toBeCloseTo(by, 1)
    },
    TWO_MINUTES,
  )

  it.each([0, 3])(
    'cuts the ring off under a header when a padding of %ipx moves from the popup to the list',
    async (px) => {
      const scene = { ...HEADER, count: 3, hasArrows: false }
      await openSelect({ ...scene, app: onPopup(`padding: ${String(px)}px`) })
      const onThePopup = await cutsOn([KEYS[0], KEYS[1]])
      await openSelect({ ...scene, app: movedToList(px) })
      const onTheList = ringsOf(await walk([KEYS[0], KEYS[1]]))

      expect(required('popup').dataset.side).toBe('none')
      expect(onThePopup).toEqual([])
      expect(onTheList).toHaveLength(2)
      for (const ring of onTheList) {
        expect(cutSides(ring)).toEqual(expect.arrayContaining(['left', 'right']))
      }
    },
  )

  it.each([
    ['padding: 0', ['left', 'right']],
    ['margin-inline: -6px; padding-inline: 6px', ['left', 'right']],
  ])(
    'cuts the ring off beside the trigger with %s on the list, where it was whole',
    async (css, sides) => {
      const scene = {
        app: inConsumer(`.list { ${css} }`),
        chosen: 1,
        count: 3,
        hasArrows: false,
        isBeside: true,
      }
      await openSelect(scene, withoutOwnPadding())
      const before = ringsOf(await walk([KEYS[0], KEYS[1]]))
      await openSelect(scene)
      const after = ringsOf(await walk([KEYS[0], KEYS[1]]))

      expect(cutsOf(before)).toEqual([])
      expect(after).toHaveLength(2)
      for (const ring of after) expect(cutSides(ring)).toEqual(expect.arrayContaining(sides))
    },
  )
})

describe("AC-base-ui-bridge-76: a scroll margin of the app's own on the items", () => {
  it(
    'cuts the ring off at some stops beside the trigger with scroll-margin-block: 0, where it was whole',
    async () => {
      const app = inConsumer(`.list [role='option'] { scroll-margin-block: 0 }`)
      const scene = { app, count: 60, hasArrows: false, isBeside: true }
      const keys = [['ArrowDown', 20]] as const
      await openSelect(scene, withoutOwnPadding())
      const before = await cutsOn(keys)
      await openSelect(scene)
      const after = ringsOf(await walk(keys))
      const cut = after.filter((ring) => cutSides(ring).length > 0)

      expect(before).toEqual([])
      expect(cut.length).toBeGreaterThan(0)
      expect(cut.length).toBeLessThan(after.length)
      for (const ring of cut) expect(cutSides(ring)).toEqual(['bottom'])
    },
    TWO_MINUTES,
  )
})

describe("a width of the app's own on the Select.List", () => {
  it('holds the padding beside the trigger, so the items are 12px narrower and every ring is whole', async () => {
    const app = inConsumer(`.list { inline-size: 200px }`)
    const scene = { app, chosen: 1, count: 3, hasArrows: false, isBeside: true }
    const read = async (sheet: string): Promise<{ cuts: string[]; width: number }> => {
      await openSelect(scene, sheet)
      const { width } = boxOf('item-0')
      return { cuts: await cutsOn([KEYS[0], KEYS[1]]), width }
    }
    const before = await read(withoutOwnPadding())
    const after = await read(stylesheet)

    expect(before.width).toBeCloseTo(200, 1)
    expect(after.width).toBeCloseTo(188, 1)
    expect([...before.cuts, ...after.cuts]).toEqual([])
  })
})
