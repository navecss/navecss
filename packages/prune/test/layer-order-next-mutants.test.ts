/**
 * The scratch feeders of the Next.js layer order check turn its criteria red. Each is a copy of the
 * check's source with one change (`loadVariant` refuses a change that finds its text other than
 * once), run on the synthetic builds of the rows it names.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'
import type { KeyShape, RouteSpec } from './helpers/layer-order-next.ts'
import type { Project } from './helpers/project.ts'
import type { Mutations, Variant } from './layer-order-next-variant.ts'

import { nextInversion as realNextInversion } from '../src/layer-order-texts.ts'
import { remedyProblems } from './helpers/layer-order-next-remedy.ts'
import {
  CONSUMER_FILE,
  deleteSheet,
  FIRST_FILE,
  FONTS_URL,
  goodRoute,
  LATE_FILE,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  runOrderCheck,
  SILENT,
  TOKENS_FILE,
  withEntry,
  writeManifest,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()
registerParity()

afterAll(removeVariants)

const ONE_PROBLEM = 'Nave stopped the build: 1 problem, listed above.'
const EXTERNAL_FILE = 'static/chunks/external.css'
const EXTERNAL_TEXT = `@import url('${FONTS_URL}');\n@layer overrides {\n  .x {\n    color: red;\n  }\n}\n`

const PLAIN_EXTERNAL_TEXT = `@import url('${FONTS_URL}');\n.m {\n  color: red;\n}\n`

const CANNOT_TELL_ENTRY = "if (result.outcome === 'cannot-tell') return cannotTell(result)"
const PASS = "return { kind: 'pass' }"
const WARNINGS = 'const warnings = warningsOf(listed, distDir)'
const BUILD_LEVEL = 'if (isUnread) warnings.push(nextUnreadableVersion(version))'
const CHAIN = 'const chain = chainNames.map((entry) => ({ entry, files: listed.get(entry) ?? [] }))'

const F_PARTIAL: Mutations = {
  'layer-order': [
    [
      "if (result.outcome === 'inverted' && result.count === 'all') {",
      "if (result.outcome === 'inverted') {",
    ],
  ],
  'layer-order-placement': [
    ['? { stylesheet: file, unreadable: true, mark: MISSING }', "? { stylesheet: file, css: '' }"],
    [
      'readImport: (url: string) => ({ mark: SCHEME.test(url) ? EXTERNAL : MISSING }),',
      "readImport: () => ({ stylesheet: 'imported.css', css: '' }),",
    ],
    ['const placed = placedOf(route, sheets)', 'const placed: Placed[] = []'],
  ],
}

const MUTANTS: Readonly<Record<string, Mutations>> = {
  'F-partial': F_PARTIAL,
  'M-order': {
    'layer-order': [
      [
        CANNOT_TELL_ENTRY,
        `const files = route.chain.flatMap((entry) => entry.files)
  const lost = files.find((file) => 'unreadable' in sheets.entryOf(file))
  if (lost !== undefined) return { kind: 'listed', reason: 'missing', label: lost }
  ${CANNOT_TELL_ENTRY}`,
      ],
    ],
  },
  'F-each': {
    'layer-order': [
      [WARNINGS, 'const warnings = listed.flatMap((item) => warningsOf([item], distDir))'],
    ],
  },
  'F-warn-empty': {
    'layer-order': [
      [
        PASS,
        "return result.count === 'none' ? { kind: 'listed', reason: 'some', label: '' } : { kind: 'pass' }",
      ],
    ],
  },
  'F-tokens': {
    'layer-order': [
      [
        PASS,
        "return result.count === 'some' ? { kind: 'listed', reason: 'some', label: '' } : { kind: 'pass' }",
      ],
    ],
  },
  'F-warn-kind': {
    'layer-order-manifests': [
      ['.filter((entry) => entry.files.length > 0)', '.filter(() => true)'],
    ],
    // An entry that lists nothing is ignored twice over: here, and as one that registers no layer.
    'layer-order-placement': [
      ['if (own.every((file) => !sheets.isRegistering(file))) return []', ''],
    ],
  },
  'F-all': {
    'layer-order-manifests': [
      [CHAIN, 'const chain = [...listed].map(([entry, files]) => ({ entry, files }))'],
    ],
  },
  'F-page-first': {
    'layer-order-manifests': [
      [
        CHAIN,
        'const chain = chainNames.toReversed().map((entry) => ({ entry, files: listed.get(entry) ?? [] }))',
      ],
    ],
  },
  'F-silent': { 'layer-order': [[BUILD_LEVEL, 'void isUnread']] },
  'M-wrong-remedy': {
    'layer-order-texts': [
      [
        'An inline <style> does not fix this: on the App Router, Next.js places its stylesheets ahead of it.',
        "Put an inline <style> holding that statement in the root layout's <head>.",
      ],
    ],
  },
}

const variants = new Map<string, Variant>()

beforeAll(async () => {
  for (const [name, mutations] of Object.entries(MUTANTS)) {
    variants.set(name, await loadVariant(mutations))
  }
})

interface Extras {
  /**
   * Changes the build before the check runs.
   */
  readonly prepare?: (project: Project) => void
  /**
   * Stylesheets written over the defaults.
   */
  readonly sheets?: Record<string, string>
}

/**
 * Builds the app and runs the scratch copy `name` of the check on it.
 */
async function runMutant(
  name: string,
  shape: KeyShape,
  routes: readonly RouteSpec[],
  extras: Extras = {},
): Promise<Printed> {
  const project = await nextBuild({ shape, routes, sheets: extras.sheets ?? {} })
  extras.prepare?.(project)
  return await runOrderCheck(project, {}, variants.get(name)!.checkBuild)
}

/**
 * Builds the app and runs the real check on it.
 */
async function runReal(
  shape: KeyShape,
  routes: readonly RouteSpec[],
  extras: Extras = {},
): Promise<Printed> {
  const project = await nextBuild({ shape, routes, sheets: extras.sheets ?? {} })
  extras.prepare?.(project)
  return await runOrderCheck(project)
}

function isStopped(printed: Printed): boolean {
  return printed.error?.message === ONE_PROBLEM && printed.errors.length === 1
}

function isWarningOnly(printed: Printed): boolean {
  return printed.error === undefined && printed.errors.length === 0 && printed.warnings.length > 0
}

const good = (): RouteSpec => goodRoute('ok')
const lost = (dir: string): RouteSpec =>
  routeListing(dir, [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE])
const dropFirst = (project: Project): void => deleteSheet(project, FIRST_FILE)

describe('AC-layer-order-guard-15: the scratch feeders', () => {
  describe.each(['turbopack', 'webpack'] as const)('%s keys', (shape) => {
    describe('F-partial (fails on any detected inversion, whether or not the reading is whole)', () => {
      it('AC-layer-order-guard-15: it fails row b where the real check only warns', async () => {
        const real = await runReal(shape, [good(), lost('shop')], { prepare: dropFirst })
        const mutant = await runMutant('F-partial', shape, [good(), lost('shop')], {
          prepare: dropFirst,
        })

        expect(isWarningOnly(real)).toBe(true)
        expect(isStopped(mutant)).toBe(true)
      })

      it('AC-layer-order-guard-15: it fails row d where the real check only warns', async () => {
        const routes = [
          good(),
          withEntry(routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]), 'loading', [
            CONSUMER_FILE,
          ]),
        ]

        expect(isWarningOnly(await runReal(shape, routes))).toBe(true)
        expect(isStopped(await runMutant('F-partial', shape, routes))).toBe(true)
      })

      it('AC-layer-order-guard-15: it fails row e where the real check only warns', async () => {
        const routes = [good(), routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])]

        expect(isWarningOnly(await runReal(shape, routes))).toBe(true)
        expect(isStopped(await runMutant('F-partial', shape, routes))).toBe(true)
      })

      it('AC-layer-order-guard-15: it fails row l where the real check only warns', async () => {
        const routes = [good(), routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE])]
        const sheets = { [EXTERNAL_FILE]: EXTERNAL_TEXT }

        expect(isWarningOnly(await runReal(shape, routes, { sheets }))).toBe(true)
        expect(isStopped(await runMutant('F-partial', shape, routes, { sheets }))).toBe(true)
      })

      it('AC-layer-order-guard-15: it silences row m, where the real check warns that the external @import hides what the route registers', async () => {
        const routes = [good(), routeListing('shop', [EXTERNAL_FILE])]
        const sheets = { [EXTERNAL_FILE]: PLAIN_EXTERNAL_TEXT }

        expect(isWarningOnly(await runReal(shape, routes, { sheets }))).toBe(true)
        expect(await runMutant('F-partial', shape, routes, { sheets })).toEqual(SILENT)
      })

      it('AC-layer-order-guard-15: control, it still fails row a, so the change reaches only the withheld rows', async () => {
        const printed = await runMutant('F-partial', shape, [
          good(),
          routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
        ])

        expect(isStopped(printed)).toBe(true)
      })
    })

    describe('M-order (an unreadable entry makes the order unreadable wherever it sits)', () => {
      it('AC-layer-order-guard-15: it reds row c, which the real check fails on, and keeps row b as it is', async () => {
        const rowC = [good(), routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE, LATE_FILE])]
        const dropLate = (project: Project): void => deleteSheet(project, LATE_FILE)

        expect(isStopped(await runReal(shape, rowC, { prepare: dropLate }))).toBe(true)
        const mutant = await runMutant('M-order', shape, rowC, { prepare: dropLate })
        expect(isWarningOnly(mutant)).toBe(true)
        expect(mutant.warnings[0]).toContain(`/shop (${LATE_FILE})`)
        // A file missing ahead of the inversion reads the same under both: row b does not tell them apart.
        expect(
          await runMutant('M-order', shape, [good(), lost('shop')], { prepare: dropFirst }),
        ).toEqual(await runReal(shape, [good(), lost('shop')], { prepare: dropFirst }))
      })
    })

    describe('F-each (one warning per route)', () => {
      it('AC-layer-order-guard-15: it reds row i, which wants one warning for three routes', async () => {
        const routes = [good(), lost('one'), lost('two'), lost('three')]

        const real = await runReal(shape, routes, { prepare: dropFirst })
        expect(real.warnings).toHaveLength(1)
        const changed = await runMutant('F-each', shape, routes, { prepare: dropFirst })
        expect(changed.warnings).toHaveLength(3)
      })

      it('AC-layer-order-guard-15: it reds row j, which wants one warning per reason', async () => {
        const routes = [
          good(),
          lost('lost'),
          lost('gone'),
          routeListing('some', [OVERRIDES_FILE, CONSUMER_FILE]),
        ]

        const real = await runReal(shape, routes, { prepare: dropFirst })
        expect(real.warnings).toHaveLength(2)
        const changed = await runMutant('F-each', shape, routes, { prepare: dropFirst })
        expect(changed.warnings).toHaveLength(3)
      })
    })

    describe('F-tokens (warns on a route that registers only the two token layers)', () => {
      it('AC-layer-order-guard-15: it reds row k', async () => {
        const routes = [good(), routeListing('shop', [TOKENS_FILE])]

        expect(await runReal(shape, routes)).toEqual(SILENT)
        const changed = await runMutant('F-tokens', shape, routes)
        expect(changed.warnings).toHaveLength(1)
      })
    })

    describe('F-warn-empty (warns on a route that registers none)', () => {
      it('AC-layer-order-guard-15: it reds row f', async () => {
        const routes = [good(), routeListing('shop', [PLAIN_FILE])]

        expect(await runReal(shape, routes)).toEqual(SILENT)
        const changed = await runMutant('F-warn-empty', shape, routes)
        expect(changed.warnings).toHaveLength(1)
      })

      it('AC-layer-order-guard-34: it reds a user route whose entryCSSFiles holds no entry', async () => {
        const route = routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])
        const project = await nextBuild({ shape, routes: [good(), route] })
        writeManifest(project, { shape, routes: [good(), route] }, route, {})

        expect(await runOrderCheck(project)).toEqual(SILENT)
        const changed = await runOrderCheck(project, {}, variants.get('F-warn-empty')!.checkBuild)
        expect(changed.warnings).toHaveLength(1)
      })
    })

    describe('F-warn-kind (warns on every entry of another kind, listing or not, quiet or not)', () => {
      it('AC-layer-order-guard-15: it reds row f2', async () => {
        const routes = [good(), withEntry(routeListing('shop', [PLAIN_FILE]), 'loading', [])]

        expect(await runReal(shape, routes)).toEqual(SILENT)
        const mutant = await runMutant('F-warn-kind', shape, routes)
        expect(mutant.warnings).toHaveLength(1)
        expect(mutant.warnings[0]).toContain('/shop (app/shop/loading)')
      })

      it('AC-layer-order-guard-47: it warns on the first group and reds the row', async () => {
        for (const name of ['template', 'loading', 'error', 'not-found', '@modal/page']) {
          const routes = [good(), withEntry(routeListing('shop', [PLAIN_FILE]), name, [])]

          expect(await runReal(shape, routes)).toEqual(SILENT)
          const changed = await runMutant('F-warn-kind', shape, routes)
          expect(changed.warnings, name).toHaveLength(1)
        }
      })
    })

    describe('F-silent', () => {
      it('AC-layer-order-guard-28: it prints nothing on the doctored build the real check warns on', async () => {
        const route = goodRoute('one')
        const spec = { shape, routes: [route] }
        const project = await nextBuild(spec)
        writeManifest(project, spec, route, {})

        const real = await runOrderCheck(project)
        expect(real.warnings).toHaveLength(1)
        expect(await runOrderCheck(project, {}, variants.get('F-silent')!.checkBuild)).toEqual(
          SILENT,
        )
      })
    })
  })
})

describe('AC-layer-order-guard-14: M-wrong-remedy (a message that offers the inline <style>)', () => {
  const input = {
    conditions: [],
    layer: 'overrides',
    layout: 'app/layout',
    route: '/',
    stylesheet: OVERRIDES_FILE,
  }

  it('AC-layer-order-guard-14: the real message gives the remedy the row asks for', () => {
    expect(remedyProblems(realNextInversion(input))).toEqual([])
  })

  it('AC-layer-order-guard-14: the variant that offers the <style> reds the row, naming what is wrong', () => {
    const message = variants.get('M-wrong-remedy')!.nextInversion(input)

    expect(message).toContain("route / are out of Nave's order")
    expect(remedyProblems(message)).toEqual([
      'it does not say an inline <style> does not fix the order',
      'it offers an inline <style> as the fix',
    ])
  })

  it.each(['Put', 'Add', 'Use', 'Place', 'Insert', 'Write'])(
    'AC-layer-order-guard-14: a message that keeps the true sentence and then says "%s" an inline <style> is still wrong',
    (verb) => {
      const message = `${realNextInversion(input)} ${verb} an inline <style> holding that statement in the root layout's <head>.`

      expect(remedyProblems(message)).toEqual(['it offers an inline <style> as the fix'])
    },
  )
})

/**
 * The app of AC-layer-order-guard-16: `/` has a page whose stylesheet registers
 * `components.consumer`, `nested` has Nave's layers in its root layout and the overrides in its
 * nested layout, `other` has a page of its own, and all three share the root layout.
 */
const sharedApp = (): RouteSpec[] => [
  { dir: '', entries: { layout: [LAYERS_FILE], page: [CONSUMER_FILE] } },
  {
    dir: 'nested',
    entries: {
      layout: [LAYERS_FILE],
      'nested/layout': [OVERRIDES_FILE],
      'nested/page': [PLAIN_FILE],
    },
  },
  { dir: 'other', entries: { layout: [LAYERS_FILE], 'other/page': [PLAIN_FILE] } },
]

/**
 * Doctors the manifest of `other` so that it lists the `/` page ahead of its own entries.
 */
const listHomeFirst = (project: Project): void => {
  const routes = sharedApp()
  const other = routes[2]!
  const listed = {
    [`${project.dir}/app/page`]: [{ inlined: false, path: CONSUMER_FILE }],
    [`${project.dir}/app/layout`]: [{ inlined: false, path: LAYERS_FILE }],
    [`${project.dir}/app/other/page`]: [{ inlined: false, path: PLAIN_FILE }],
  }
  writeManifest(project, { shape: 'webpack', routes }, other, listed)
}

describe('AC-layer-order-guard-16: reading the wrong entries', () => {
  const routes = sharedApp

  it('AC-layer-order-guard-16: the real check passes every route of the shared app, on both bundlers', async () => {
    for (const shape of ['turbopack', 'webpack'] as const) {
      expect(await runReal(shape, routes()), shape).toEqual(SILENT)
    }
  })

  it('AC-layer-order-guard-16: F-all (every entry of the manifest) fails other on a webpack manifest that lists the / page ahead of its chain', async () => {
    const real = await runReal('webpack', routes(), { prepare: listHomeFirst })
    const mutant = await runMutant('F-all', 'webpack', routes(), { prepare: listHomeFirst })

    expect(real).toEqual(SILENT)
    expect(mutant.errors.join('\n')).toContain('route /other ')
  })

  it('AC-layer-order-guard-16: F-all reads what the real check reads on a webpack manifest that lists the / page after the route own entries', async () => {
    const real = await runReal('webpack', routes())
    const mutant = await runMutant('F-all', 'webpack', routes())

    expect(real).toEqual(SILENT)
    expect(mutant.errors.join('\n')).not.toContain('route /other ')
  })

  it('AC-layer-order-guard-16: F-all passes other on Turbopack, whose manifest lists no entry of another route', async () => {
    expect(await runMutant('F-all', 'turbopack', routes())).toEqual(
      await runReal('turbopack', routes()),
    )
  })

  it('AC-layer-order-guard-16: a hook that reads the page first reads a different order for nested on webpack, and the same order on Turbopack', async () => {
    const webpack = await runMutant('F-page-first', 'webpack', routes())
    expect(webpack.errors.join('\n')).toContain('route /nested ')

    expect(await runMutant('F-page-first', 'turbopack', routes())).toEqual(
      await runReal('turbopack', routes()),
    )
  })
})
