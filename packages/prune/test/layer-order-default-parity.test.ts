/**
 * The two values of `uncheckedLayerOrder` name the same reasons, routes, entries and files: what
 * the default warns about is what the opt-in stops on, for every fixture of the rows of a
 * stylesheet outside a route's layouts and page and for every row of the whole-reading table. A
 * text is matched to the stop of the same reason called with the same slots, never by a part of it.
 */
import { afterAll, describe, expect, it } from 'vitest'

import type { Fixture } from './helpers/layer-order-placed.ts'

import { NEXT_INLINE_CSS_STOP, nextSomeLayersStop } from '../src/layer-order-stops.ts'
import { checkLayerOrder } from '../src/layer-order.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  routeListing,
  SHAPES,
} from './helpers/layer-order-next.ts'
import { everyPlacedFixture } from './helpers/layer-order-placed-rows-named.ts'
import { buildFixture, paritySets } from './helpers/layer-order-placed.ts'
import { withoutRecord } from './helpers/layer-order-strict-synth-builds.ts'
import {
  EMPTY,
  GOOD_FIRST_FILE,
  GOOD_FIRST_TEXT,
  rows,
  runRecorded,
  stoppedWith,
  STRICT,
} from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()

afterAll(removeVariants)

/**
 * The fixtures the two values say different things of, by name.
 */
function apart(fixtures: readonly Fixture[], check = checkLayerOrder): string[] {
  return fixtures.flatMap((fixture) =>
    SHAPES.filter((shape) => {
      const { dir, remove } = buildFixture(fixture, shape)
      const sets = paritySets(check(dir, '.next', 'warn'), check(dir, '.next', 'error'))
      remove()
      return (
        JSON.stringify(sets.named[0]) !== JSON.stringify(sets.named[1]) ||
        JSON.stringify(sets.inversions[0]) !== JSON.stringify(sets.inversions[1])
      )
    }).map((shape) => `${fixture.name} (${shape})`),
  )
}

/**
 * The rows of the whole-reading table, as fixtures.
 */
const wholeReadingRows = (): Fixture[] =>
  rows().map(({ id, prepare, routes, sheets }) => ({
    name: `whole reading ${id}`,
    routes,
    sheets: { [GOOD_FIRST_FILE]: GOOD_FIRST_TEXT, ...sheets },
    says: [],
    ...(prepare !== undefined && { prepare }),
  }))

describe('AC-layer-order-default-09: the two values name the same things', () => {
  it('AC-layer-order-default-09: over every fixture of the rows and of the whole-reading table', () => {
    const fixtures = [...everyPlacedFixture(), ...wholeReadingRows()]

    expect(fixtures.length).toBeGreaterThan(300)
    expect(apart(fixtures)).toEqual([])
  })

  it('AC-layer-order-default-09: a fixture added to the list is compared as the others are', () => {
    const added: Fixture = {
      name: 'added',
      routes: [goodRoute(), routeListing('shop', [CONSUMER_FILE])],
      says: [],
    }
    const oneSided: typeof checkLayerOrder = (dir, distDir, value) => {
      const said = checkLayerOrder(dir, distDir, value)
      return value === 'error' ? { ...said, stops: [nextSomeLayersStop(['/other'])] } : said
    }

    expect(apart([added])).toEqual([])
    expect(apart([added], oneSided)).toEqual(['added (turbopack)', 'added (webpack)'])
  })

  it('AC-layer-order-default-09: D-two-paths, a copy that names the entries apart under the opt-in, turns it red', async () => {
    const twoPaths = await loadVariant({
      'layer-order': [
        [
          'const warnings = warningsOf(listed, distDir)',
          `const first = listed.map((item) => ({ ...item, label: item.label.split(', ', 1)[0]! }))
  const warnings = warningsOf(uncheckedLayerOrder === 'error' ? first : listed, distDir)`,
        ],
      ],
    })

    expect(apart(everyPlacedFixture(), twoPaths.checkLayerOrder)).toContain(
      'named b: all seven in the page (turbopack)',
    )
  })

  it('AC-layer-order-default-09: a text that no reason prints with its slots is refused, so a part of a text never matches', () => {
    const warnings = [
      'withNave(): the layer order was not checked on 1 App Router route: /shop. Their',
    ]

    expect(() => paritySets({ stops: [], warnings }, { stops: [], warnings: [] })).toThrow(
      /no reason prints this/u,
    )
  })

  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-default-09: the two exceptions are experimental.inlineCss, and a build with no record and no atom', async () => {
      const inverted = await nextBuild({
        shape,
        routes: [routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])],
      })
      const inline = { isInlineCss: true }

      expect(await runRecorded(inverted, inline)).toEqual(EMPTY)
      expect(await runRecorded(inverted, { ...inline, ...STRICT })).toEqual(
        stoppedWith([NEXT_INLINE_CSS_STOP]),
      )

      const unrecorded = await withoutRecord(
        shape,
        [routeListing('shop', [CONSUMER_FILE])],
        '.plain {\n  color: red;\n}\n',
      )
      expect(await runRecorded(unrecorded)).toEqual(EMPTY)
      expect(await runRecorded(unrecorded, STRICT)).not.toEqual(EMPTY)
    })
  })
})
