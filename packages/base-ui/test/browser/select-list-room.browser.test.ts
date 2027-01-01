/**
 * The padding of a Select's list under the app's own CSS: the class the README gives the lists Nave
 * makes no room in, its advice for a padding of the app's, and the two paddings that cut the ring
 * off again. The three engines read the rows with no such CSS in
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

describe("AC-base-ui-bridge-76: a padding of the app's own", () => {
  it.each(Object.entries(BESIDE_THE_LIST))(
    'keeps everything where it was over the trigger with %s, with padding: 0 on the popup and 8px on the list',
    async (_name, part) => {
      const app = inConsumer(`[data-testid='popup'] { padding: 0 } .list { padding: 8px }`)
      const scene = { ...part, app, count: 3, hasArrows: false }
      const before = await readingOf(scene, withoutOwnPadding())
      const after = await readingOf(scene, stylesheet)

      expect(after.get('side')).toBe('none')
      expect(getComputedStyle(required('list')).padding).toBe('8px')
      expect(differences(after, before)).toEqual([])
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
