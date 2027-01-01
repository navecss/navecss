/* eslint-disable unicorn/consistent-boolean-name -- table-driven and mutant checks that read better whole */
/**
 * The scratch copies of the layer order check and of `withNave()` that each red a clause of the
 * opt-in `uncheckedLayerOrder: 'error'`. Each is a copy of the source with one replacement
 * (`loadStrictVariant` refuses a replacement that finds its text other than once), run on the
 * synthetic builds; a mutant reds a clause when what it prints differs from what the real check
 * prints, which the other files pin.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { HookConfig } from '../src/hook.ts'
import type { KeyShape } from './helpers/layer-order-next.ts'
import type { Recorded, Row } from './helpers/layer-order-strict-synth.ts'
import type { Mutations, StrictVariant } from './layer-order-strict-synth-variant.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { nextMissingFileStop, nextSomeLayersStop } from '../src/layer-order-stops.ts'
import { nextSomeLayers } from '../src/layer-order-texts.ts'
import {
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  routeListing,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import {
  deleteAllManifests,
  handlerApp,
  PLAIN_CSS,
  plantRouteHandlerManifest,
  projectOf,
  refuseManifest,
  withoutRecord,
} from './helpers/layer-order-strict-synth-builds.ts'
import {
  buildRow,
  defaultRecordOf,
  DIST,
  EMPTY,
  errorsOf,
  rows,
  runRecorded,
  STRICT,
  strictRecordOf,
} from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { settle } from './helpers/wrapper-config.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeStrictVariants)

const SHAPES_RUN: readonly KeyShape[] = ['turbopack', 'webpack']

const ORDER = 'layer-order'
const HOOK = 'hook'
const STOPS_FILE = 'layer-order-stops'
const WRAPPER = 'with-nave'

const SKIP = (list: string, call: string): Mutations => ({
  [ORDER]: [[`if (${list}.length > 0) warnings.push(${call})`, `void ${list}`]],
})

const NO_MANIFEST_TEST =
  'if (!isWritten && hasAppRouterPage(dir, pageExtensions)) return missingManifestsOf(dir, value)'
const INLINE_STOP = 'return { stops: isWritten ? [NEXT_INLINE_CSS_STOP] : [], warnings: [] }'
const DEFAULT = "uncheckedLayerOrder: value = 'warn' } = config"

const MUTANTS: Readonly<Record<string, Mutations>> = {
  'S-default-strict': {
    [HOOK]: [[DEFAULT, "uncheckedLayerOrder: value = 'error' } = config"]],
  },
  'S-written': {
    [HOOK]: [
      [
        DEFAULT,
        "uncheckedLayerOrder: written } = config\n  const value = written === undefined ? 'warn' : 'error'",
      ],
    ],
  },
  'S-skip-missing': SKIP('missing', 'nextMissingFile(missing, distDir)'),
  'S-skip-other': SKIP('other', 'nextOtherEntry(other)'),
  'S-skip-some': SKIP('some', 'nextSomeLayers(some)'),
  'S-skip-external': SKIP('external', 'nextExternalImport(external)'),
  'S-skip-manifest': SKIP('unread', 'nextUnreadableManifest(unread, distDir, version)'),
  'S-skip-version': {
    [ORDER]: [['if (isUnread) warnings.push(nextUnreadableVersion(version))', 'void isUnread']],
  },
  'S-route-handler': {
    'layer-order-manifests': [
      ['return path.basename(file) === `page${MANIFEST_SUFFIX}`', 'return true'],
    ],
  },
  'S-handler-version': {
    'layer-order-manifests': [
      ['isOwnFile(app, file) && isPageFile(file))\n}', 'isOwnFile(app, file))\n}'],
    ],
  },
  'S-skip-no-manifest': { [HOOK]: [[NO_MANIFEST_TEST, 'void hasAppRouterPage']] },
  'S-no-manifest-any': {
    [HOOK]: [[NO_MANIFEST_TEST, 'if (!isWritten) return missingManifestsOf(dir, value)']],
  },
  'S-no-record-return': {
    [HOOK]: [["if (config.uncheckedLayerOrder !== 'error') return", 'return']],
  },
  'S-both': {
    [HOOK]: [['    order.warnings,\n  )', '    [...order.warnings, ...order.stops],\n  )']],
  },
  'S-warn-kept': {
    [STOPS_FILE]: [['    warnings: [],\n  }\n}', '    warnings: check.warnings,\n  }\n}']],
  },
  'S-count': {
    [HOOK]: [
      [
        '(report?.count ?? 0) + unbundled.length + order.stops.length,',
        '(report?.count ?? 0) + unbundled.length + 1,',
      ],
    ],
  },
  'S-list': {
    [STOPS_FILE]: [
      [
        '...check.warnings.map((warning) => stopOf(warning))',
        '...check.warnings.slice(0, 1).map((warning) => stopOf(warning))',
      ],
    ],
  },
  'S-inversion-twice': {
    [STOPS_FILE]: [['stops: [...check.stops, ', 'stops: [...check.stops, ...check.stops, ']],
  },
  'F-each': {
    [ORDER]: [
      [
        'const warnings = warningsOf(listed, distDir)',
        'const warnings = listed.flatMap((item) => warningsOf([item], distDir))',
      ],
    ],
  },
  'S-inline-silent': { [HOOK]: [[INLINE_STOP, 'return { stops: [], warnings: [] }']] },
  'S-inline-pages': {
    [HOOK]: [[INLINE_STOP, 'return { stops: [NEXT_INLINE_CSS_STOP], warnings: [] }']],
  },
  'S-inline-default': {
    [HOOK]: [
      [
        "if (isInlineCss && value === 'warn') return { stops: [], warnings: [] }",
        "if (isInlineCss && value === 'warn') return { stops: [NEXT_INLINE_CSS_STOP], warnings: [] }",
      ],
    ],
  },
  'S-inline-call': {
    [WRAPPER]: [
      [
        "const { uncheckedLayerOrder = 'warn' } = options",
        "const { uncheckedLayerOrder = 'warn' } = options\n  if (uncheckedLayerOrder === 'error' && (config as { experimental?: { inlineCss?: boolean } }).experimental?.inlineCss === true) throw new Error('inlineCss')",
      ],
    ],
  },
  'S-coupled': {
    [HOOK]: [
      [
        'const order = layerOrderOf(dir, distDir, config, record.isAppRouterWithoutNave)',
        "const order = layerOrderOf(dir, distDir, options.onUnknown === 'error' ? config : {}, record.isAppRouterWithoutNave)",
      ],
    ],
  },
  'S-leak': {
    [WRAPPER]: [
      [
        'wrapConfig(resolved, handed, phase, uncheckedLayerOrder)',
        'wrapConfig(resolved, options, phase, uncheckedLayerOrder)',
      ],
    ],
  },
  'S-late': { [WRAPPER]: [['assertNaveOptions(options)', 'void options']] },
  'S-prefix': {
    options: [[String.raw`.replace(/^navePlugin\(\): /, 'withNave(): ')`, ".replace(/^$/, '')"]],
  },
  'S-text-no-option': {
    [STOPS_FILE]: [
      [
        `const STOPS = "with uncheckedLayerOrder: 'error', the build stops because"`,
        'const STOPS = "the build stops because"',
      ],
    ],
  },
  'S-text-no-remedy': {
    [STOPS_FILE]: [
      [" Meanwhile, uncheckedLayerOrder: 'warn' lets the build pass with this as a warning.", ''],
    ],
  },
  'S-text-on-default': {
    'layer-order-texts': [
      [
        "register some of Nave's seven layers and not all",
        "register some of Nave's seven layers and not all (uncheckedLayerOrder: 'error' stops here)",
      ],
    ],
  },
}

const variants = new Map<string, StrictVariant>()

beforeAll(async () => {
  for (const [name, mutations] of Object.entries(MUTANTS)) {
    variants.set(name, await loadStrictVariant(mutations))
  }
})

const variantOf = (name: string): StrictVariant => variants.get(name)!

/**
 * Whether two records differ, the order of texts ignored for an unordered row.
 */
function differs(actual: Recorded, expected: Recorded, isUnordered = false): boolean {
  if (!isUnordered) return JSON.stringify(actual) !== JSON.stringify(expected)
  const sorted = (recorded: Recorded): string =>
    JSON.stringify({
      calls: recorded.calls.toSorted((a, b) =>
        `${a.channel}${a.text}`.localeCompare(`${b.channel}${b.text}`),
      ),
      outcome: recorded.outcome,
    })
  return sorted(actual) !== sorted(expected)
}

/**
 * The ids of the table rows the scratch copy `name` prints something else for than the real check,
 * under `config`, against what the real check prints for the row.
 */
async function redRows(
  name: string,
  shape: KeyShape,
  config: HookConfig,
  expectedOf: (row: Row) => Recorded,
): Promise<string[]> {
  const red: string[] = []
  for (const row of rows()) {
    const project = await buildRow(row, shape)
    const actual = await runRecorded(project, config, variantOf(name).checkBuild)
    if (differs(actual, expectedOf(row), row.isUnordered)) red.push(row.id)
  }
  return red
}

/**
 * A row whose build the opt-in lets pass without a word.
 */
const quietRow = (): Row =>
  rows().find((row) => row.warns.length === 0 && strictRecordOf(row).calls.length === 0)!

describe.each(SHAPES_RUN)('%s keys', (shape) => {
  describe('AC-layer-order-strict-04: the default read as the opt-in', () => {
    it.each(['S-default-strict', 'S-written'])(
      'AC-layer-order-strict-04: %s reds a row under the option absent or written as the default',
      async (name) => {
        const config: HookConfig = name === 'S-written' ? { uncheckedLayerOrder: 'warn' } : {}
        const red = await redRows(name, shape, config, defaultRecordOf)

        expect(red.length).toBeGreaterThan(0)
      },
    )
  })

  describe('AC-layer-order-strict-07: a reason left out, a stop printed twice, a count off', () => {
    it.each([
      ['S-skip-missing', 'missing'],
      ['S-skip-other', 'other'],
      ['S-skip-some', 'some'],
      ['S-skip-external', 'external'],
      ['S-both', 'both'],
      ['S-warn-kept', 'kept'],
      ['S-count', 'count'],
      ['S-list', 'list'],
      ['S-inversion-twice', 'twice'],
      ['F-each', 'each'],
    ])('AC-layer-order-strict-07: %s reds a row of the table (%s)', async (name) => {
      const red = await redRows(name, shape, STRICT, strictRecordOf)

      expect(red.length, name).toBeGreaterThan(0)
    })

    it('AC-layer-order-strict-07: control, the real check meets every row under the opt-in', async () => {
      for (const row of rows()) {
        const recorded = await runRecorded(await buildRow(row, shape), STRICT)

        expect(differs(recorded, strictRecordOf(row), row.isUnordered), row.id).toBe(false)
      }
    })
  })

  describe('AC-layer-order-strict-09: a file that could not be read', () => {
    it('AC-layer-order-strict-09: S-skip-manifest and S-skip-version print less than the real check for a refused manifest', async () => {
      const project = await buildRow(quietRow(), shape)
      refuseManifest(project, 'ok')
      const real = await runRecorded(project, STRICT)

      expect(errorsOf(real).length).toBeGreaterThan(0)
      for (const name of ['S-skip-manifest', 'S-skip-version']) {
        const mutant = await runRecorded(project, STRICT, variantOf(name).checkBuild)

        expect(differs(mutant, real), name).toBe(true)
      }
    })
  })

  describe('AC-layer-order-strict-09: the page file of a route handler', () => {
    it('AC-layer-order-strict-09: S-route-handler stops a build whose route handler manifest holds no page', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      plantRouteHandlerManifest(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      const mutant = await runRecorded(project, STRICT, variantOf('S-route-handler').checkBuild)
      expect(errorsOf(mutant)).toHaveLength(1)
    })
  })

  describe('AC-layer-order-strict-10: an app with a route handler and no page', () => {
    it('AC-layer-order-strict-10: S-handler-version, the build-level case read over any own manifest file, prints under both values where the real check prints nothing', async () => {
      const project = await handlerApp(shape)

      for (const config of [STRICT, {}]) {
        expect(await runRecorded(project, config)).toEqual(EMPTY)
        expect(
          await runRecorded(project, config, variantOf('S-handler-version').checkBuild),
        ).not.toEqual(EMPTY)
      }
    })
  })

  describe('AC-layer-order-strict-16 and AC-layer-order-strict-17: no manifest, no record', () => {
    it('AC-layer-order-strict-16: S-skip-no-manifest prints nothing where the real check stops', async () => {
      const project = await projectOf({ 'app/page.tsx': 'export default 1\n' }, shape, [
        goodRoute('ok'),
      ])
      deleteAllManifests(project)
      const real = await runRecorded(project, STRICT)

      expect(errorsOf(real)).toHaveLength(1)
      expect(
        await runRecorded(project, STRICT, variantOf('S-skip-no-manifest').checkBuild),
      ).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-16: S-no-manifest-any stops a Pages Router build that has no manifest', async () => {
      const project = await projectOf({ 'pages/index.tsx': 'export default 1\n' }, shape, [
        goodRoute('ok'),
      ])
      deleteAllManifests(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(
        await runRecorded(project, STRICT, variantOf('S-no-manifest-any').checkBuild),
      ).not.toEqual(EMPTY)
    })

    it('AC-layer-order-strict-17: S-no-record-return lets a build with no record pass where the real check stops', async () => {
      const project = await withoutRecord(
        shape,
        [routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])],
        PLAIN_CSS,
      )

      expect(errorsOf(await runRecorded(project, STRICT))).toHaveLength(1)
      expect(
        await runRecorded(project, STRICT, variantOf('S-no-record-return').checkBuild),
      ).toEqual(EMPTY)
    })
  })

  describe('AC-layer-order-strict-18: experimental.inlineCss', () => {
    it('AC-layer-order-strict-18: S-inline-silent, S-inline-default and S-inline-pages each red a clause', async () => {
      const row = quietRow()
      const withFlag: HookConfig = { ...STRICT, isInlineCss: true }
      const built = await buildRow(row, shape)

      expect(errorsOf(await runRecorded(built, withFlag))).toHaveLength(1)
      expect(await runRecorded(built, withFlag, variantOf('S-inline-silent').checkBuild)).toEqual(
        EMPTY,
      )
      const asDefault = await runRecorded(
        await buildRow(row, shape),
        { isInlineCss: true },
        variantOf('S-inline-default').checkBuild,
      )
      expect(asDefault).not.toEqual(EMPTY)
      const pages = await projectOf({ 'pages/index.tsx': 'export default 1\n' }, shape, [])
      expect(await runRecorded(pages, withFlag)).toEqual(EMPTY)
      expect(
        await runRecorded(pages, withFlag, variantOf('S-inline-pages').checkBuild),
      ).not.toEqual(EMPTY)
    })
  })

  describe('AC-layer-order-strict-23: the option read with onUnknown', () => {
    it('AC-layer-order-strict-23: S-coupled reads the option only with onUnknown error, so another value lets a stop pass', async () => {
      const row = rows().find((candidate) => strictRecordOf(candidate).calls.length > 0)!
      const project = await buildRow(row, shape)
      const mutant = await runRecorded(project, STRICT, variantOf('S-coupled').checkBuild, {
        keep: ['grid'],
        onUnknown: 'warn',
      })

      expect(differs(mutant, strictRecordOf(row), row.isUnordered)).toBe(true)
    })
  })
})

/**
 * What `withNave()` of the scratch copy `name` throws for `value`, or `undefined`.
 */
function thrown(name: string, value: unknown, config: object = {}): string | undefined {
  try {
    ;(variantOf(name).withNave as (config: object, options: object) => unknown)(config, {
      uncheckedLayerOrder: value,
    })
  } catch (error) {
    return (error as Error).message
  }
}

describe('AC-layer-order-strict-02: S-late and S-prefix', () => {
  const MESSAGE = "withNave(): uncheckedLayerOrder must be 'warn' or 'error'."

  it('AC-layer-order-strict-02: control, an unchanged copy refuses true, a copy with S-late does not', () => {
    expect(thrown('S-leak', true)).toBeDefined()
    expect(thrown('S-late', true)).toBeUndefined()
  })

  it('AC-layer-order-strict-02: S-prefix leaves the message without the withNave() prefix it had', () => {
    const message = thrown('S-leak', true)

    expect(message?.startsWith('withNave(): ')).toBe(true)
    expect(thrown('S-prefix', true)?.startsWith('withNave(): ') ?? false).toBe(false)
    expect(MESSAGE.startsWith('withNave(): ')).toBe(true)
  })
})

describe('AC-layer-order-strict-18: S-inline-call', () => {
  it('AC-layer-order-strict-18: the scratch copy throws from withNave() with the flag and the opt-in, where the real call returns', () => {
    const config = { experimental: { inlineCss: true } }

    expect(thrown('S-leak', 'error', config)).toBeUndefined()
    expect(thrown('S-inline-call', 'error', config)).toBe('inlineCss')
  })
})

describe('AC-layer-order-strict-26: S-leak', () => {
  it('AC-layer-order-strict-26: the scratch copy leaves the key in what is handed to the plugin', async () => {
    const saved = process.env[HANDOFF_VARIABLE]
    try {
      await settle(
        (variantOf('S-leak').withNave as (config: object, options: object) => unknown)(
          {},
          { keep: ['flex'], uncheckedLayerOrder: 'error' },
        ),
      )
      expect(process.env[HANDOFF_VARIABLE]).toContain('uncheckedLayerOrder')
    } finally {
      if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
      else process.env[HANDOFF_VARIABLE] = saved
    }
  })
})

describe('AC-layer-order-strict-27: S-text-no-option, S-text-no-remedy and S-text-on-default', () => {
  const OPENING = "withNave(): with uncheckedLayerOrder: 'error', the build stops because "

  it('AC-layer-order-strict-27: S-text-no-option prints a stop without the clause naming the option', () => {
    const { stops } = variantOf('S-text-no-option')

    expect(nextSomeLayersStop(['/x']).startsWith(OPENING)).toBe(true)
    expect(stops.nextSomeLayersStop(['/x']).startsWith(OPENING)).toBe(false)
  })

  it('AC-layer-order-strict-27: S-text-no-remedy prints the missing-file stop without the way out', () => {
    const { stops } = variantOf('S-text-no-remedy')

    expect(nextMissingFileStop(['/x'], DIST)).toContain("uncheckedLayerOrder: 'warn'")
    expect(stops.nextMissingFileStop(['/x'], DIST)).not.toContain("uncheckedLayerOrder: 'warn'")
  })

  it('AC-layer-order-strict-27: S-text-on-default prints a default warning that names the option', () => {
    const { texts } = variantOf('S-text-on-default')

    expect(nextSomeLayers(['/x'])).not.toContain('uncheckedLayerOrder')
    expect(texts.nextSomeLayers(['/x'])).toContain('uncheckedLayerOrder')
  })
})
