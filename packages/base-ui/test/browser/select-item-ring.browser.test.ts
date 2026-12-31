/**
 * The focus ring of the items of a Select in every kind of list, near the window's edges, and
 * under the app's own rules; and the popups whose padding stays where it was. The three engines
 * read the plain ones in `engines/select-item-ring.engines.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { byTestId, el as h, stylesheet } from './support/page.ts'
import { cutSides, cutsOf, type PaintedRing, paintedRing } from './support/ring-photo.ts'
import {
  boxOf,
  closeSelect,
  DIRECTIONS,
  isPopupInWindow,
  openSelect,
  press,
  type SelectScene,
  withoutOwnPadding,
} from './support/select-scene.ts'
import { emulateForcedColors, lengthOf, ring } from './support/w7-css.ts'
import { required } from './support/w7-lists.ts'

const TWO_MINUTES = 120_000

afterEach(async () => {
  closeSelect()
  await emulateForcedColors('none')
})

const inConsumer = (css: string): string => `@layer components.consumer { ${css} }`

/**
The rings of the item in focus when the Select opens, and of its first and last item.
 */
const ringsOf = async (scene: SelectScene, sheet?: string): Promise<PaintedRing[]> => {
  await openSelect(scene, sheet)
  const rings = [await paintedRing()]
  for (const key of ['Home', 'End']) {
    await press(key)
    rings.push(await paintedRing())
  }
  return rings
}

const wholeOf = (rings: readonly PaintedRing[]): string[] =>
  rings.filter((painted) => cutSides(painted).length === 0).map(({ item }) => item)

const PLAIN = [3, 60].flatMap((count) =>
  [false, true].map((hasArrows) => ({ chosen: 1, count, hasArrows })),
)

const FORCED = PLAIN.flatMap((scene) => DIRECTIONS.map((dir) => ({ ...scene, dir })))

const sizeOf = ({ count = 60, hasArrows = true }: SelectScene): string =>
  `${String(count)} items, arrows: ${String(hasArrows)}`

const KINDS = PLAIN.flatMap((scene): { name: string; scene: SelectScene }[] => [
  { name: `items in groups, ${sizeOf(scene)}`, scene: { ...scene, hasGroups: true } },
  { name: `multiple, ${sizeOf(scene)}`, scene: { ...scene, isMultiple: true } },
  { name: `no value, ${sizeOf(scene)}`, scene: { ...scene, chosen: 'none' } },
  { name: `arrows kept mounted, ${sizeOf(scene)}`, scene: { ...scene, areArrowsKept: true } },
]).filter(({ scene }) => scene.hasArrows === true || scene.areArrowsKept !== true)

describe('AC-base-ui-bridge-62: 2. the ring is whole in forced colours, in groups, and in every kind of Select', () => {
  it.each(FORCED)(
    'in forced colours, with $count items, arrows: $hasArrows, $dir',
    async (scene) => {
      await emulateForcedColors('active')

      const rings = await ringsOf(scene)
      expect(cutsOf(rings)).toEqual([])
    },
  )

  it.each(FORCED)(
    'in forced colours no ring is without the six rules, with $count items, arrows: $hasArrows, $dir (control)',
    async (scene) => {
      await emulateForcedColors('active')

      const rings = await ringsOf(scene, withoutOwnPadding())
      expect(wholeOf(rings)).toEqual([])
    },
  )

  it.each(KINDS)('with $name', async ({ scene }) => {
    const rings = await ringsOf(scene)
    expect(cutsOf(rings)).toEqual([])
  })

  it.each(KINDS)('no ring is without the six rules, with $name (control)', async ({ scene }) => {
    const rings = await ringsOf(scene, withoutOwnPadding())
    expect(wholeOf(rings)).toEqual([])
  })
})

/**
Every top the trigger is moved through, 1px at a time, with the item chosen that is nearest the edge.
 */
const ENDS = [
  { chosen: 'last', from: 20, to: 120 },
  { chosen: 'first', from: 560, to: 660 },
] as const

type End = (typeof ENDS)[number]

const isBesideAt = async (scene: SelectScene, sheet: string): Promise<boolean> => {
  await openSelect(scene, sheet)
  return required('popup').dataset.side !== 'none'
}

interface Band {
  /**
  The tops where the Select opens beside its trigger only with the sheet, and only without it.
   */
  readonly gained: readonly number[]
  readonly lost: readonly number[]
}

const sceneAt = (count: number, root: number, { chosen }: End, top: number): SelectScene => ({
  chosen: chosen === 'last' ? count - 1 : 0,
  count,
  root,
  top,
})

const bandOf = async (count: number, root: number, end: End): Promise<Band> => {
  const before = withoutOwnPadding()
  const gained: number[] = []
  const lost: number[] = []
  for (let top = end.from; top <= end.to; top += 1) {
    const scene = sceneAt(count, root, end, top)
    const isBeside = await isBesideAt(scene, stylesheet)
    const wasBeside = await isBesideAt(scene, before)
    if (isBeside && !wasBeside) gained.push(top)
    if (wasBeside && !isBeside) lost.push(top)
  }
  return { gained, lost }
}

/**
Twice the most the list's padding is, at a 16px root and under it.
 */
const LONGEST = 12

const isOneRun = (tops: readonly number[]): boolean =>
  tops.every((top, index) => top === tops[0]! + index)

describe('AC-base-ui-bridge-62: 4. a short Select near the edge of the window', () => {
  it.each(ENDS)(
    'opens beside its trigger for a few px more, and shows whole there, the $chosen item chosen',
    async (end) => {
      const { gained, lost } = await bandOf(3, 16, end)

      expect(lost).toEqual([])
      expect(gained.length).toBeGreaterThan(0)
      expect(gained.length).toBeLessThanOrEqual(LONGEST)
      expect(isOneRun(gained)).toBe(true)
      for (const top of gained) {
        const rings = await ringsOf(sceneAt(3, 16, end, top))
        const list = required('list')
        expect(cutsOf(rings)).toEqual([])
        expect(isPopupInWindow()).toBe(true)
        expect(list.scrollHeight - list.clientHeight).toBe(0)
      }
    },
    TWO_MINUTES,
  )

  it.each(ENDS)(
    'does so for no more px with 5 items at a 10px root, the $chosen item chosen',
    async (end) => {
      const { gained, lost } = await bandOf(5, 10, end)

      expect(lost).toEqual([])
      expect(gained.length).toBeGreaterThan(0)
      expect(gained.length).toBeLessThanOrEqual(LONGEST)
      expect(isOneRun(gained)).toBe(true)
    },
    TWO_MINUTES,
  )

  it.each(ENDS)(
    'opens where it did with 4 items at a 16px root, the $chosen item chosen',
    async (end) => {
      expect(await bandOf(4, 16, end)).toEqual({ gained: [], lost: [] })
    },
    TWO_MINUTES,
  )
})

const PARTS = ['popup', 'list', 'up', 'down', 'item-0', 'app']

/**
Every computed property and the box of each part the scene has, one line each.
 */
const everythingOf = async (scene: SelectScene, sheet?: string): Promise<string[]> => {
  await openSelect(scene, sheet)
  return PARTS.flatMap((id) => {
    const part = byTestId(id)
    if (part === undefined) return []
    const style = getComputedStyle(part)
    const { height, left, top, width } = part.getBoundingClientRect()
    return [
      `${id} box ${[left, top, width, height].join(' ')}`,
      ...[...style].map((property) => `${id} ${property}: ${style.getPropertyValue(property)}`),
    ]
  })
}

/**
The height the README gives a list beside its trigger.
 */
const RECIPE = inConsumer(
  `[data-testid='list'] { overflow-y: auto; max-height: min(12rem, calc(var(--available-height) - 1rem)) }`,
)

const APP = { 'data-testid': 'app', key: 'app' }

const BESIDE = /^(?:bottom|top)$/
const OVER = /^none$/

const UNCHANGED = [
  ...PLAIN.flatMap(({ count, hasArrows }) => {
    const scene = { count, hasArrows, isBeside: true }
    return [
      { name: 'beside its trigger', scene, side: BESIDE },
      {
        name: 'beside its trigger, with a height',
        scene: { ...scene, app: RECIPE },
        side: BESIDE,
      },
    ]
  }),
  ...[false, true].flatMap((hasArrows) => [
    { name: 'with a header', scene: { before: h('div', APP, 'Header'), hasArrows }, side: OVER },
    {
      name: 'with a button after the list',
      scene: { after: h('button', APP, 'Clear'), hasArrows },
      side: OVER,
    },
    {
      name: 'with the list in an element of the app',
      scene: { hasArrows, isListWrapped: true },
      side: OVER,
    },
    { name: 'with no Select.List', scene: { hasArrows, hasList: false }, side: OVER },
  ]),
].map(({ name, scene, side }: { name: string; scene: SelectScene; side: RegExp }) => ({
  name: `${name}, ${sizeOf(scene)}`,
  scene,
  side,
}))

describe('AC-base-ui-bridge-62: 5. a popup beside its trigger, or one that holds something else', () => {
  it.each(UNCHANGED)('is as it was $name', async ({ scene, side }) => {
    const before = await everythingOf(scene, withoutOwnPadding())
    const after = await everythingOf(scene)

    expect(required('popup').dataset.side).toMatch(side)
    expect(after.length).toBeGreaterThan(600)
    expect(after.filter((line, index) => line !== before[index])).toEqual([])
    expect(after).toHaveLength(before.length)
  })
})

const clipOf = (): string => getComputedStyle(required('list')).clipPath

/**
Which arrows show at each place in a long list, by the key that goes there.
 */
const SHOWN = [
  { arrows: ['down'], clip: 'inset(0px 0px 6px)', key: 'Home' },
  { arrows: ['up'], clip: 'inset(25px 0px 0px)', key: 'End' },
  { arrows: ['up', 'down'], clip: 'inset(25px 0px 6px)', key: undefined },
] as const

const LONG = { chosen: 30, count: 60 } satisfies SelectScene

const showing = (): string[] =>
  ['up', 'down'].filter((direction) => byTestId(direction)?.dataset.visible !== undefined)

describe("AC-base-ui-bridge-62: 7. the app's own padding, clip and arrows", () => {
  it.each(PLAIN)(
    'keeps every ring whole in a popup padded by 4px, with $count items, arrows: $hasArrows',
    async (scene) => {
      const app = inConsumer(`[data-testid='popup'] { padding: 4px }`)

      const rings = await ringsOf({ ...scene, app })

      expect(cutsOf(rings)).toEqual([])
      expect(getComputedStyle(required('popup')).padding).toBe('4px')
      expect(getComputedStyle(required('list')).padding).toBe('6px')
    },
  )

  it.each(PLAIN)(
    'puts the items where a padding of 8px on the list says, with $count items, arrows: $hasArrows',
    async (scene) => {
      const app = inConsumer(
        `[data-testid='popup'] { padding: 0 } [data-testid='list'] { padding: 8px }`,
      )
      const rings = await ringsOf({ ...scene, app })
      required('list').scrollTop = required('list').scrollHeight
      const [popup, item] = [boxOf('popup'), required(rings.at(-1)!.item).getBoundingClientRect()]
      const border = lengthOf('var(--nave-border-width-sm)')

      expect(cutsOf(rings)).toEqual([])
      expect(item.left - popup.left - border).toBeCloseTo(8, 1)
      expect(popup.right - item.right - border).toBeCloseTo(8, 1)
      expect(popup.bottom - item.bottom - border).toBeCloseTo(8, 1)
    },
  )

  it.each(SHOWN)(
    'lets clip-path: none on the list undo the clip under the arrows that show: $arrows',
    async (at) => {
      for (const [app, clip] of [
        ['', at.clip],
        [inConsumer(`[data-testid='list'] { clip-path: none }`), 'none'],
      ] as const) {
        await openSelect({ ...LONG, app })
        if (at.key !== undefined) await press(at.key)

        expect(showing()).toEqual(at.arrows)
        expect(clipOf()).toBe(clip)
      }
    },
  )

  it.each([
    ['ArrowDown', 'down'],
    ['ArrowUp', 'up'],
  ] as const)(
    'keeps the item %s moves to clear of a taller %s arrow, by the scroll padding the app gives the list',
    async (key, direction) => {
      const app = inConsumer(`
        [data-direction] { block-size: 2.5rem }
        [data-testid='list'] { scroll-padding-block: 2.5rem }`)
      await openSelect({ ...LONG, app })
      const clear: number[] = []
      for (let presses = 0; presses < 20; presses += 1) {
        await press(key)
        const item = document.activeElement!.getBoundingClientRect()
        const arrow = boxOf(direction)
        clear.push(direction === 'up' ? item.top - arrow.bottom : arrow.top - item.bottom)
      }
      const { offset, width } = ring()

      expect(boxOf(direction).height).toBeCloseTo(40, 1)
      expect(Math.min(...clear)).toBeGreaterThanOrEqual(offset + width)
      expect(Math.min(...clear)).toBeLessThan(20)
    },
  )
})
