/**
 * The scratch copies of the check that place, drop or name a stylesheet outside a route's layouts
 * and page wrongly turn the rows red. Each is a copy of the source with one change (`loadVariant`
 * refuses a change that finds its text other than once), run on the rows it has to fail.
 */
import { afterAll, describe, expect, it } from 'vitest'

import type { Fixture } from './helpers/layer-order-placed.ts'
import type { Mutations } from './layer-order-next-variant.ts'

import {
  buildLevelRows,
  fixRows,
  namedRows,
  sharedRows,
} from './helpers/layer-order-placed-rows-named.ts'
import { selfOrderingRows } from './helpers/layer-order-placed-rows-own.ts'
import { slotRows } from './helpers/layer-order-placed-rows-slot.ts'
import {
  aboveRows,
  countingRows,
  FAILURE_KINDS,
  LOAD_KINDS,
  placeRows,
  UNKNOWN_KINDS,
  unreadRows,
} from './helpers/layer-order-placed-rows.ts'
import { differences } from './helpers/layer-order-placed.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()

afterAll(removeVariants)

type Rows = Readonly<Record<string, readonly Fixture[]>>

type Reds = [string, readonly Fixture[]][]

/**
 * The rows of a table with the given letters, each under a name that says which table it is of.
 */
function pick(table: string, rows: Rows, ...letters: readonly string[]): Reds {
  return letters.map((letter) => [`${table} ${letter}`, rows[letter]!])
}

const counting = (...letters: readonly string[]): Reds =>
  pick('counting', countingRows(), ...letters)
const unread = (...letters: readonly string[]): Reds => pick('unread', unreadRows(), ...letters)
const slot = (...letters: readonly string[]): Reds => pick('slot', slotRows(), ...letters)
const above = (...letters: readonly string[]): Reds => pick('above', aboveRows(), ...letters)
const own = (...letters: readonly string[]): Reds =>
  pick('self-ordering', selfOrderingRows(), ...letters)
const placed = (kinds: readonly string[], ...letters: readonly string[]): Reds =>
  pick(kinds.join(' and '), placeRows(kinds), ...letters)

const inPlacement = (find: string, replacement: string): Mutations => ({
  'layer-order-placement': [[find, replacement]],
})

const inCheck = (find: string, replacement: string): Mutations => ({
  'layer-order': [[find, replacement]],
})
const JUDGED = 'const routes = judgedRoutes(reading.routes)'
const PAGE_OF_SLOT = "route.chain.at(-1)!.entry.includes('/@')"

const REGISTERING = "replayLayerOrder([last, entry]).outcome !== 'holds'"
const DROPPED = 'if (isSettled(entries) && isSafeChain()) return []'
const IGNORED = 'if (own.every((file) => !sheets.isRegistering(file))) return []'
const PLACED = 'return [{ after, isOnFailure: isOnFailure(name), name,'
const SAFE = 'const isSafeChain = (): boolean =>'
const FAILURE = 'return slotOf(segments) === -1 && FAILURE_KINDS'

/**
 * Each scratch copy: what it does wrong, its change, and the rows that have to turn red.
 */
const MUTANTS: readonly {
  readonly mutations: Mutations
  readonly name: string
  readonly reds: () => Reds
  readonly what: string
}[] = [
  {
    name: 'D-seven-only and D-count-only',
    what: 'only the seven names count, not their parents',
    mutations: inPlacement(REGISTERING, 'false'),
    reds: () => counting('c', 'd', 'e'),
  },
  {
    name: 'D-unconditional-only',
    what: 'a layer under a condition does not count',
    mutations: inPlacement(
      'const entry = entryOf(file)\n',
      `const listed = entryOf(file)
    const isConditional = 'css' in listed && /^@(?:media|supports|container)/u.test(listed.css)
    const entry = isConditional ? { stylesheet: file, css: '' } : listed\n`,
    ),
    reds: () => counting('g'),
  },
  {
    name: 'D-unread-quiet',
    what: 'a stylesheet that cannot be read whole does not count',
    mutations: inPlacement(REGISTERING, "replayLayerOrder([last, entry]).outcome === 'inverted'"),
    reds: () => counting('h', 'i', 'j'),
  },
  {
    name: 'D-other-always',
    what: 'a missing or external stylesheet is listed under the entry’s reason',
    mutations: inPlacement(
      "return own.outcome === 'cannot-tell'\n",
      "return own.outcome === 'cannot-tell' && name === ''\n",
    ),
    reds: () => [...counting('h', 'i', 'j'), ...unread('a', 'b', 'f')],
  },
  {
    name: 'D-none-quiet',
    what: 'every such stylesheet is ignored',
    mutations: inPlacement(IGNORED, 'if (own.length >= 0) return []'),
    reds: () => counting('c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'),
  },
  {
    name: 'D-all-register',
    what: 'none is ignored',
    mutations: inPlacement(IGNORED, 'if (own.length === 0) return []'),
    reds: () => counting('a', 'b'),
  },
  {
    name: 'D-first',
    what: 'it is placed ahead of every layout',
    mutations: inPlacement(PLACED, PLACED.replace('after', 'after: 0')),
    reds: () => placed(LOAD_KINDS, 'a', 'c', 'd'),
  },
  {
    name: 'D-last',
    what: 'it is placed after the page',
    mutations: inPlacement(PLACED, PLACED.replace('after', 'after: route.chain.length')),
    reds: () => [...placed(LOAD_KINDS, 'b', 'f'), ...placed(FAILURE_KINDS, 'f')],
  },
  {
    name: 'D-strict-above',
    what: 'the layout of its own segment is not above it',
    mutations: inPlacement(
      'own.startsWith(name.slice(0, -',
      "own !== name.slice(0, -'layout'.length) && own.startsWith(name.slice(0, -",
    ),
    reds: () => placed(LOAD_KINDS, 'a', 'c', 'd'),
  },
  {
    name: 'D-no-failure-list',
    what: 'no kind is left out of the test that stops the build',
    mutations: inPlacement(PLACED, PLACED.replace('isOnFailure(name)', 'false')),
    reds: () => [...placed(FAILURE_KINDS, 'b'), ...above('a', 'd', 'e'), ...own('h6')],
  },
  {
    name: 'D-failure-slot',
    what: 'the error of a slot is left out of it too',
    mutations: inPlacement(FAILURE, 'return FAILURE_KINDS'),
    reds: () => placed(['@side/error'], 'b'),
  },
  {
    name: 'D-label-placed',
    what: 'every entry that is not dropped is named',
    mutations: inPlacement(
      'const alone = placed.filter((entry) => isOther(judge(chain, [entry])))',
      'const alone = placed',
    ),
    reds: () => [...unread('e'), ...pick('named', namedRows(), 'a')],
  },
  {
    name: 'D-safe-holds',
    what: 'a chain that is not out of order is enough to drop an entry that orders itself',
    mutations: inPlacement(
      SAFE,
      `${SAFE} replayLayerOrder(chainOf(route, sheets).flat()).outcome === 'holds' ||`,
    ),
    reds: () => own('h1x', 'h4'),
  },
  {
    name: 'D-self-never',
    what: 'an entry that orders itself is never dropped',
    mutations: inPlacement(DROPPED, 'void isSafeChain'),
    reds: () => [
      ...unread('c', 'd'),
      ...above('c'),
      ...own('h1', 'h2'),
      ...pick('fix', fixRows(), 'iv'),
    ],
  },
  {
    name: 'D-self-always',
    what: 'it is dropped whatever the chain does',
    mutations: inPlacement(DROPPED, 'void isSafeChain\n    if (isSettled(entries)) return []'),
    reds: () => [...above('d'), ...own('h1x', 'h4')],
  },
  {
    name: 'D-self-sheet',
    what: 'whether it orders itself is decided per stylesheet',
    mutations: inPlacement(
      DROPPED,
      'if (entries.every((entry) => isSettled([entry])) && isSafeChain()) return []',
    ),
    reds: () => own('h2'),
  },
  {
    name: 'D-self-loose',
    what: 'all seven under a condition or in another order count as ordering itself',
    mutations: inPlacement(
      DROPPED,
      "if (replayLayerOrder(entries).count === 'all' && isSafeChain()) return []",
    ),
    reds: () => own('h3', 'h7'),
  },
  {
    name: 'D-drop-deep',
    what: 'a stylesheet any layout or the page lists is taken from the entry',
    mutations: inPlacement('route.chain.slice(0, after)', 'route.chain'),
    reds: () => [...above('e'), ...pick('shared', sharedRows(), 'i')],
  },
  {
    name: 'D-keep-above',
    what: 'a stylesheet a layout above lists stays the entry’s',
    mutations: inPlacement('[...new Set(files).difference(above)]', '[...files]'),
    reds: () => pick('shared', sharedRows(), 'above'),
  },
  {
    name: 'D-kinds',
    what: 'only the kinds of a fixed list are judged',
    mutations: inPlacement(
      'return route.others.flatMap(',
      String.raw`return route.others.filter(({ entry }) => /\/(?:template|loading|error|not-found)$|\/@/u.test(entry)).flatMap(`,
    ),
    reds: () => [
      ...placed(['forbidden', 'unauthorized'], 'f'),
      ...placed(['global-error'], 'f'),
      ...placed(UNKNOWN_KINDS.slice(0, 2), 'b', 'f'),
    ],
  },
  {
    name: 'D-slot-judged',
    what: 'the manifest of a slot’s page is always judged',
    mutations: inCheck(JUDGED, 'const routes = reading.routes'),
    reds: () => slot('a', 'b', 'c', 'd', 'e', 'j', 'k'),
  },
  {
    name: 'D-slot-dropped',
    what: 'it is never judged',
    mutations: inCheck(JUDGED, `const routes = reading.routes.filter((route) => !${PAGE_OF_SLOT})`),
    reds: () => slot('g', 'h', 'l', 'm', 'n'),
  },
  {
    name: 'D-slot-unread',
    what: 'it is set aside for a page whose manifest could not be read',
    mutations: inCheck(
      JUDGED,
      `const routes = judgedRoutes(reading.routes).filter((route) => !(${PAGE_OF_SLOT} && reading.unread.includes('server/app' + route.route + '/page_client-reference-manifest.js')))`,
    ),
    reds: () => slot('h'),
  },
  {
    name: 'D-slot-anywhere',
    what: 'it is set aside for any page of the same URL',
    mutations: {
      'layer-order-manifests': [
        ["isOwnOther(pageOf(slot), pageOf(page).slice(0, -'/page'.length))", 'true'],
      ],
    },
    reds: () => slot('l'),
  },
  {
    name: 'D-slot-any-url',
    what: 'it is set aside for a page of any URL',
    mutations: {
      'layer-order-manifests': [['page.route === slot.route &&', 'page !== undefined &&']],
    },
    reds: () => slot('n'),
  },
  {
    name: 'D-slot-silent',
    what: 'its unreadable manifest is not named',
    mutations: inCheck(
      'const unread = unreadOf(reading, uncheckedLayerOrder)',
      "const unread = unreadOf(reading, uncheckedLayerOrder).filter((file) => !file.includes('/@'))",
    ),
    reds: () => slot('i'),
  },
  {
    name: 'D-build-chain',
    what: 'the build-level reason counts the layouts and the page alone',
    mutations: inPlacement('[...route.chain, ...route.others]', 'route.chain'),
    reds: () => pick('build level', buildLevelRows(), 'a'),
  },
]

describe('the scratch copies turn the rows red', () => {
  it.each(MUTANTS)('$name ($what)', async ({ mutations, reds }) => {
    const { checkLayerOrder } = await loadVariant(mutations)
    const rows = reds()
    const green = rows.filter(
      ([, fixtures]) => Object.keys(differences(fixtures, checkLayerOrder, ['warn'])).length === 0,
    )

    expect(rows.length).toBeGreaterThan(0)
    expect(green.map(([name]) => name)).toEqual([])
  })

  it('control: a copy with no change says what the rows state', async () => {
    const { checkLayerOrder } = await loadVariant({})
    const rows = MUTANTS.flatMap(({ reds }) => reds()).flatMap(([, fixtures]) => fixtures)

    expect(differences(rows, checkLayerOrder, ['warn'])).toEqual({})
  })
})
