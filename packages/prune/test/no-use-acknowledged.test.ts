/**
 * An app that uses no atom yet turns off the warning that the build read no use of one by giving
 * `withNave()` a `keep`, which an empty list is. Nothing else of the build changes: what ships,
 * what `cx.dynamic()` maps through, and every other message are what they are with no `keep`.
 */
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { NaveOptions } from '../src/options.ts'
import type { Recorded } from './helpers/layer-order-record.ts'
import type { Sheet } from './helpers/plugin-run.ts'
import type { Project } from './helpers/project.ts'
import type { Edits, SourceVariant } from './helpers/source-variant.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { writeBuildOutput } from './helpers/build-output.ts'
import { recordingAll } from './helpers/layer-order-record.ts'
import { atomsIn } from './helpers/layer.ts'
import { makeProject, registerIsolation, unreadableLibrary } from './helpers/plugin-fixtures.ts'
import { ATOMIC_SHEET, freshPrunePlugin, runSheets } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'
import { loadSourceVariant, removeSourceVariants } from './helpers/source-variant.ts'
import { asConfig, DEFINE_KEY } from './helpers/wrapper-config.ts'

registerIsolation()

beforeEach(() => {
  // `withNave()` sets it; the isolation puts back what it was.
  vi.stubEnv(HANDOFF_VARIABLE, undefined)
})

afterAll(removeSourceVariants)

const BUILD = 'phase-production-build'
const DEV = 'phase-development-server'

/**
 * The warning, byte for byte, apart from the constant the package prints.
 */
const WARNING =
  'Nave: this build read no use of an atom, so its atom layer holds only what keep and keepFor name. A Nave class the build cannot read, such as one in text from a CMS, has no rule unless keep or keepFor lists its atom. If your app uses no atom yet, set keep: [] in withNave() to turn this warning off. See "What it cannot see": https://github.com/navecss/navecss/tree/main/packages/prune#what-it-cannot-see.'

/**
 * The package's own source, or a scratch copy of it.
 */
type Source = Pick<SourceVariant, 'prunePlugin' | 'withNave'>

const own = async (): Promise<Source> => ({ prunePlugin: await freshPrunePlugin(), withNave })

/**
 * What one build of a project left and printed.
 */
interface Built {
  readonly atoms: readonly string[]
  readonly css: string
  /**
   * The text `compiler.define` carries for `cx.dynamic()`.
   */
  readonly define: string | undefined
  /**
   * What the plugin printed, and then what the check of the build did.
   */
  readonly printed: readonly Recorded[]
}

/**
 * Runs the plugin over the sheets and the atom layer in a phase, as `withNave()` with the options
 * has it run, and, in a build, the check `withNave()` installs.
 */
async function built(
  project: Project,
  options: NaveOptions,
  source: Source,
  run: { readonly phase?: string; readonly sheets?: readonly Sheet[] } = {},
): Promise<Built> {
  const { phase = BUILD, sheets = [] } = run
  let css = ''
  const plugin = await recordingAll(async () => {
    const results = await runSheets(project, [...sheets, ATOMIC_SHEET], {
      options,
      phase,
      plugin: source.prunePlugin,
    })
    css = results.at(-1)!.css
  })
  writeBuildOutput(project, css)
  const { compiler } = asConfig(source.withNave({}, options))
  const check = compiler?.runAfterProductionCompile as unknown as (given: object) => Promise<void>
  const given = { distDir: path.join(project.dir, '.next'), projectDir: project.dir }
  const printed = phase === BUILD ? [plugin, await recordingAll(() => check(given))] : [plugin]
  return { atoms: atomsIn(css), css, define: compiler?.define?.[DEFINE_KEY], printed }
}

const NO_USE_PAGE = 'export default function Page() {\n  return <div />\n}\n'
const KF_PAGE =
  "import { look } from 'kf-lib'\n\nexport default function Page() {\n  return <div className={look('x')} />\n}\n"

/**
 * A site whose Nave classes all come from a CMS: a page that calls no `cx()`.
 */
const cmsSite = (): Project => makeProject({ 'app/page.tsx': NO_USE_PAGE })

/**
 * The same site with a library whose `cx(v)` only `keepFor` accounts for: without it, the library's
 * call is a problem that stops the build.
 */
function cmsSiteWithLibrary(): Project {
  const project = makeProject({ 'app/page.tsx': KF_PAGE })
  project.install('kf-lib', unreadableLibrary())
  return project
}

const KEEP_FOR: NonNullable<NaveOptions['keepFor']> = { 'kf-lib': ['block'] }

/**
 * Options whose `keep` is an accessor of their class.
 */
class Options {
  get keep(): readonly [] {
    return []
  }
}

interface Row {
  readonly id: string
  readonly isWarned: boolean
  readonly name: string
  readonly options: NaveOptions
}

const ROWS: readonly Row[] = [
  { id: 'a', name: 'no option', options: {}, isWarned: true },
  {
    id: 'b',
    name: 'keep: undefined',
    // A JavaScript config can write the key with no value; the type does not allow it.
    options: { keep: undefined } as unknown as NaveOptions,
    isWarned: true,
  },
  { id: 'c', name: 'keepFor alone', options: { keepFor: KEEP_FOR }, isWarned: true },
  { id: 'd', name: 'an empty keepFor', options: { keepFor: {} }, isWarned: true },
  { id: 'e', name: 'keep: []', options: { keep: [] }, isWarned: false },
  {
    id: 'f',
    name: 'keep: [] and keepFor',
    options: { keep: [], keepFor: KEEP_FOR },
    isWarned: false,
  },
  {
    id: 'g',
    name: 'a keep computed to an empty list',
    options: { keep: (['flex', 'grid'] as const).filter(() => false) },
    isWarned: false,
  },
  {
    id: 'e, inherited',
    name: 'a keep: [] the options inherit',
    options: Object.create({ keep: [] }) as NaveOptions,
    isWarned: false,
  },
  {
    id: 'e, class',
    name: 'a keep: [] read through an accessor',
    options: new Options(),
    isWarned: false,
  },
]

/**
 * The row's project: with the library when its options list it.
 */
const siteOf = ({ options }: Row): Project =>
  options.keepFor?.['kf-lib'] === undefined ? cmsSite() : cmsSiteWithLibrary()

/**
 * What a passing build of the row prints: the warning once, or nothing.
 */
const expectedOf = ({ isWarned }: Row): Recorded => ({
  calls: isWarned ? [{ channel: 'console.warn', text: WARNING }] : [],
  outcome: { kind: 'resolved' },
})

/**
 * The rows for which a copy of the source prints something else than they say.
 */
async function failedBy(edits: Edits): Promise<string[]> {
  const variant = await loadSourceVariant(edits)
  const failed: string[] = []
  for (const row of ROWS) {
    const { printed } = await built(siteOf(row), row.options, variant)
    if (JSON.stringify(printed[1]) !== JSON.stringify(expectedOf(row))) failed.push(row.id)
  }
  return failed
}

const CONDITION = 'record.readsNoUse && options.keep === undefined'

describe('AC-nextjs-used-atoms-51: only keep written as a list acknowledges a build that read no use', () => {
  it.each(ROWS)('AC-nextjs-used-atoms-51: row $id, $name: warned $isWarned', async (row) => {
    const project = siteOf(row)
    const { atoms, printed } = await built(project, row.options, await own())

    // Control: the build read no use of an atom, whatever the options say.
    expect(recordOf(project).readsNoUse).toBe(true)
    expect(atoms).toEqual(row.options.keepFor?.['kf-lib'] ?? [])
    expect(printed[1]).toEqual(expectedOf(row))
  })

  it('AC-nextjs-used-atoms-51: the warning names keep: [] and no longer names the other plugin', () => {
    expect(WARNING).toContain('set keep: [] in withNave()')
    expect(WARNING).not.toContain('@navecss/core/postcss')
  })

  it.each([
    ['reads the length of keep', `record.readsNoUse && !options.keep?.length`, ['e', 'f', 'g']],
    ['takes keepFor as well', `${CONDITION} && options.keepFor === undefined`, ['c', 'd']],
    ['looks for the key', `record.readsNoUse && !('keep' in options)`, ['b']],
  ])(
    'AC-nextjs-used-atoms-51: control: a copy that %s fails a row',
    async (_name, condition, expected) => {
      expect(await failedBy({ hook: [[CONDITION, condition]] })).toEqual(
        expect.arrayContaining(expected),
      )
    },
  )
})

const ORDER: Sheet = {
  css: '.card {\n  @nave hideDesktopUp;\n  display: flex;\n}\n',
  file: 'app/order.css',
}
const DYNAMIC_PACKAGE = {
  'package.json': JSON.stringify({
    name: 'dyn-lib',
    version: '1.0.0',
    type: 'module',
    main: 'index.js',
    dependencies: { '@navecss/core': '*' },
  }),
  'index.js':
    "import { cx } from '@navecss/core/cx'\n\nexport const value = (name) => cx.dynamic(name)\n",
}

/**
 * A page with a `cx()` the build cannot read, a `cx.dynamic()` with no list, and a package that
 * calls `cx.dynamic()` with no list either.
 */
function problemSite(): Project {
  const project = makeProject({
    'app/page.tsx':
      "import { cx } from '@navecss/core/cx'\nimport { value } from 'dyn-lib'\n\nexport default function Page({ name, variant }) {\n  return (\n    <div className={cx(variant)}>\n      <p className={cx.dynamic(name)}>{value(name)}</p>\n    </div>\n  )\n}\n",
  })
  project.install('dyn-lib', DYNAMIC_PACKAGE)
  return project
}

const SITES: readonly {
  readonly make: () => Project
  readonly name: string
  readonly sheets: readonly Sheet[]
}[] = [
  { name: 'the site whose classes come from a CMS', make: cmsSite, sheets: [] },
  { name: 'the site with a problem of each kind', make: problemSite, sheets: [ORDER] },
]
const PHASES = [
  ['next build', BUILD],
  ['next dev', DEV],
] as const

/**
 * What a build leaves and prints, but the warning that it read no use.
 */
const withoutWarning = ({ printed, ...rest }: Built): unknown => ({
  ...rest,
  printed: printed.map(({ calls, outcome }) => ({
    calls: calls.filter(({ text }) => !text.startsWith('Nave: this build read no use of an atom')),
    outcome,
  })),
})

/**
 * The record of a run, but the digest of the options it was given.
 */
function recordFields(project: Project): unknown {
  const { optionsDigest: _, ...fields } = recordOf(project) as unknown as Record<string, unknown>
  return fields
}

/**
 * The project run with no `keep` and with an empty one, in that order, each by a fresh copy of the
 * plugin: in `next dev` one copy prints a report it has printed before only once.
 */
async function bothOf(
  site: (typeof SITES)[number],
  phase: string,
  source: () => Promise<Source>,
): Promise<readonly { readonly built: Built; readonly record: unknown }[]> {
  const project = site.make()
  const runs = []
  for (const options of [{}, { keep: [] }]) {
    const result = await built(project, options, await source(), { phase, sheets: site.sheets })
    runs.push({ built: result, record: recordFields(project) })
  }
  return runs
}

const textOf = ({ printed }: Built): string =>
  printed.flatMap(({ calls }) => calls.map(({ text }) => text)).join('\n')

describe('AC-nextjs-used-atoms-53: an empty keep changes the warning and nothing else', () => {
  describe.each(PHASES)('%s', (_command, phase) => {
    it.each(SITES)(
      'AC-nextjs-used-atoms-53: $name: the stylesheet, the map, the record and every other message are the same bytes',
      async (site) => {
        const [absent, empty] = await bothOf(site, phase, own)

        expect(withoutWarning(empty!.built)).toEqual(withoutWarning(absent!.built))
        expect(empty!.record).toEqual(absent!.record)
        expect(textOf(empty!.built)).not.toContain('read no use of an atom')
      },
    )

    it('AC-nextjs-used-atoms-53: control: the second site prints its problems, and cx.dynamic() with an empty list is one in the app and one in the package', async () => {
      const [, empty] = await bothOf(SITES[1]!, phase, own)
      const text = textOf(empty!.built)
      const { problems } = empty!.record as {
        readonly problems: readonly { readonly construct: string; readonly file: string }[]
      }

      expect(text).toContain('3 problems in 2 files: ')
      expect(text).toContain('app/order.css')
      expect(
        problems
          .filter(({ construct }) => construct === 'cx.dynamic(name)')
          .map(({ file }) => file),
      ).toEqual(['app/page.tsx', 'node_modules/dyn-lib/index.js'])
      expect(text).toContain('cx.dynamic() is called in 1 place in your code, but keep is empty')
    })
  })

  it('AC-nextjs-used-atoms-53: control: a copy that takes keep: [] for a list given to cx.dynamic() is seen', async () => {
    const variant = await loadSourceVariant({
      'graph-parts': [
        [
          'if (pkg === undefined) return options.keep\n',
          "if (pkg === undefined) return 'isKeepGiven' in options ? ['given'] : options.keep\n",
        ],
      ],
      trim: [
        [
          '      keep,\n      keepFor,\n      cxModules',
          '      keep,\n      ...(options.keep !== undefined && { isKeepGiven: true }),\n      keepFor,\n      cxModules',
        ],
      ],
    })
    const [absent, empty] = await bothOf(SITES[1]!, BUILD, () => Promise.resolve(variant))

    expect(withoutWarning(empty!.built)).not.toEqual(withoutWarning(absent!.built))
  })
})
