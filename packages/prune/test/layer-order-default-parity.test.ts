/**
 * The two values of `uncheckedLayerOrder` name the same reasons, routes, entries and files: what
 * the default warns about is what the opt-in stops on, for every fixture of the rows of a
 * stylesheet outside a route's layouts and page and for every row of the whole-reading table. A
 * text is matched to the stop of the same reason called with the same slots, never by a part of it.
 * Every other test file that makes such a build has its own builds compared too, by registering.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { KeyShape } from './helpers/layer-order-next.ts'
import type { Compared } from './helpers/layer-order-parity.ts'
import type { Fixture } from './helpers/layer-order-placed.ts'
import type { Project } from './helpers/project.ts'

import { NEXT_INLINE_CSS_STOP, nextSomeLayersStop } from '../src/layer-order-stops.ts'
import { checkLayerOrder } from '../src/layer-order.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OPTIONS,
  OVERRIDES_FILE,
  routeListing,
  SHAPES,
} from './helpers/layer-order-next.ts'
import { comparisonOf, countCompared, registerParity } from './helpers/layer-order-parity.ts'
import { everyPlacedFixture } from './helpers/layer-order-placed-rows-named.ts'
import { buildFixture, paritySets } from './helpers/layer-order-placed.ts'
import {
  handlerApp,
  PLAIN_CSS,
  renameKey,
  withoutRecord,
} from './helpers/layer-order-strict-synth-builds.ts'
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
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeVariants)
afterAll(removeStrictVariants)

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
    countCompared(fixtures.length)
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

/**
 * A test file of a layer order criterion that makes a build, or runs the check on one.
 */
const CHECKS_A_BUILD =
  /\b(?:nextBuild|builtOf|emptiedBuild|withoutRecord|handlerApp|projectOf|buildFixture|buildRow|writeGenerated|recordOfBuild|differences|signDifferences|checkLayerOrder|runOrderCheck|runRecorded)\(/u

/**
 * The files of `sources` that check a layer order build and do not register to have the two values
 * compared on it.
 */
function unregistered(sources: Readonly<Record<string, string>>): string[] {
  return Object.keys(sources).filter((file) => {
    const text = sources[file]!
    return (
      text.includes('AC-layer-order-') &&
      CHECKS_A_BUILD.test(text) &&
      !text.includes('\nregisterParity()\n')
    )
  })
}

/**
 * A build as the comparison takes it.
 */
const build = (project: Project): Compared => ({ options: OPTIONS, project })

/**
 * Scratch copies in which one value of the option names what the other does not, each with a build
 * that shows it.
 */
const TWO_PATHS: Readonly<
  Record<
    string,
    {
      readonly make: (shape: KeyShape) => Promise<Project>
      readonly mutations: Parameters<typeof loadStrictVariant>[0]
    }
  >
> = {
  'a file that gives no route': {
    make: async (shape) => {
      const project = await nextBuild({ shape, routes: [goodRoute(), routeListing('shop', [])] })
      renameKey(project, 'shop')
      return project
    },
    mutations: {
      'layer-order': [
        ['if (unread.length > 0)', "if (unread.length > 0 && uncheckedLayerOrder === 'error')"],
      ],
    },
  },
  'a route handler’s file': {
    make: handlerApp,
    mutations: {
      'layer-order': [
        [
          'hasPageManifest(dir, distDir) &&',
          "(uncheckedLayerOrder === 'warn' || hasPageManifest(dir, distDir)) &&",
        ],
      ],
    },
  },
}

describe('AC-layer-order-default-20: the two values differ by three exceptions and no other', () => {
  const sources = Object.fromEntries(
    readdirSync(import.meta.dirname)
      .filter((file) => /^layer-order-.*\.test\.ts$/u.test(file))
      .map((file) => [file, readFileSync(path.join(import.meta.dirname, file), 'utf8')]),
  )

  it('AC-layer-order-default-20: every test file that checks a layer order build registers it, and control: one that does not is named', () => {
    const registering = Object.values(sources).filter((text) =>
      text.includes('\nregisterParity()\n'),
    )

    expect(unregistered(sources)).toEqual([])
    expect(registering.length).toBeGreaterThan(15)
    expect(
      unregistered({
        ...sources,
        'added.test.ts': "it('AC-layer-order-default-99: x', () => nextBuild({}))",
      }),
    ).toEqual(['added.test.ts'])
  })

  it.each(SHAPES)(
    'AC-layer-order-default-20: each exception occurs, and a build with none of them compares the same (%s keys)',
    async (shape) => {
      const inverted = await nextBuild({
        shape,
        routes: [routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])],
      })
      const unrecorded = await withoutRecord(
        shape,
        [routeListing('shop', [CONSUMER_FILE])],
        PLAIN_CSS,
      )
      const named = await nextBuild({
        shape,
        routes: [goodRoute(), routeListing('shop', [CONSUMER_FILE])],
      })
      expect(await comparisonOf({ ...build(inverted), config: { isInlineCss: true } })).toBe(
        'inline css',
      )
      expect(await comparisonOf(build(unrecorded))).toBe('no record')
      expect(await comparisonOf(build(inverted))).toBe('inversion')
      expect(await comparisonOf(build(named))).toBe('same')
    },
  )

  it.each(Object.entries(TWO_PATHS))(
    'AC-layer-order-default-20: control, D-two-paths, a copy that names a build under one value alone (%s), compares apart',
    async (_what, { make, mutations }) => {
      const { checkBuild } = await loadStrictVariant(mutations)

      for (const shape of SHAPES) {
        const compared = { options: OPTIONS, project: await make(shape) }
        expect(await comparisonOf(compared)).toBe('same')
        expect(await comparisonOf(compared, checkBuild)).toBe('apart')
      }
    },
  )
})
