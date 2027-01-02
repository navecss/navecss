/**
 * The line that follows the layer order warnings of a build, under the default: it prints once,
 * after the last of them, whatever else the build prints or stops on, and nowhere else. Each row
 * reads the whole run, on every channel, and the scratch copies at the end each print the line
 * wrongly in one way that a row has to catch.
 */
import { appendFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { HookConfig } from '../src/hook.ts'
import type { NaveOptions } from '../src/options.ts'
import type { KeyShape } from './helpers/layer-order-next.ts'
import type { Recorded } from './helpers/layer-order-record.ts'
import type { Sheet } from './helpers/plugin-run.ts'
import type { Project } from './helpers/project.ts'
import type { Edits } from './helpers/source-variant.ts'

import { checkBuild } from '../src/hook.ts'
import {
  LAYER_ORDER_WARNS,
  nextExternalImport,
  nextMissingFile,
  nextNoManifest,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from '../src/layer-order-texts.ts'
import { READS_NO_USE } from '../src/texts.ts'
import { hookMetadata } from './helpers/build-output.ts'
import { lineFault, WARNS_LINE } from './helpers/layer-order-line.ts'
import {
  CONSUMER_FILE,
  deleteSheet,
  FIRST_FILE,
  FONTS_URL,
  goodRoute,
  NEXT_VERSION,
  nextBuild,
  OPTIONS,
  OVERRIDES_FILE,
  routeListing,
  SHAPES,
} from './helpers/layer-order-next.ts'
import { compareValues, registerParity } from './helpers/layer-order-parity.ts'
import { recordingAll } from './helpers/layer-order-record.ts'
import {
  builtOf,
  deleteOwnManifests,
  emptiedBuild,
  MANIFEST,
  PLAIN_CSS,
  refuseManifest,
  withoutRecord,
} from './helpers/layer-order-strict-synth-builds.ts'
import {
  buildRow,
  DIST,
  EXTERNAL_FILE,
  LOST,
  PLAIN_EXTERNAL_TEXT,
  rowOf,
  STRICT,
} from './helpers/layer-order-strict-synth.ts'
import { PAGE_WITH_PROP, pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadSourceVariant, removeSourceVariants } from './helpers/source-variant.ts'

registerIsolation()
registerParity()

afterAll(removeSourceVariants)

type Check = typeof checkBuild

/**
 * A build and what the check is given with it.
 */
interface Made {
  readonly config?: HookConfig
  readonly options?: NaveOptions
  readonly project: Project
}

/**
 * Everything the check prints for the build, in order, and how it ends.
 */
async function runOf(
  { config = {}, options = OPTIONS, project }: Made,
  check: Check = checkBuild,
): Promise<Recorded> {
  const recorded = await recordingAll(() => check(hookMetadata(project), options, config))
  const { uncheckedLayerOrder: _, ...rest } = config
  await compareValues({ config: rest, options, project })
  return recorded
}

/**
 * The record of a build that goes on and prints these on `console.warn`, in order.
 */
const printing = (...texts: readonly string[]): Recorded => ({
  calls: texts.map((text) => ({ channel: 'console.warn', text })),
  outcome: { kind: 'resolved' },
})

/**
 * How many times the run printed the line, on any channel.
 */
const linesIn = ({ calls }: Recorded): number =>
  calls.filter(({ text }) => text === WARNS_LINE).length

const WARNED_ROUTES = [goodRoute('ok'), routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])]
const SOME = nextSomeLayers(['/shop'])

const THREE_LOST = ['one', 'three', 'two'].map((dir) => `/${dir} (${FIRST_FILE})`)

/**
 * One warning of the check and no other, or three at once: the build, and what it warns.
 */
interface Warned {
  readonly make: (shape: KeyShape) => Promise<Project>
  readonly name: string
  readonly warns: readonly string[]
}

const fromRow = (name: string, id: string): Warned => ({
  name,
  make: (shape) => buildRow(rowOf(id), shape),
  warns: rowOf(id).warns,
})

const WARNED: readonly Warned[] = [
  fromRow('nextSomeLayers', 'e'),
  fromRow('nextOtherEntry', 'd template'),
  fromRow('nextExternalImport', 'l'),
  fromRow('nextMissingFile', 'b'),
  {
    name: 'nextUnreadableManifest',
    make: async (shape) => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      refuseManifest(project, 'shop')
      return project
    },
    warns: [nextUnreadableManifest([`server/app/shop/${MANIFEST}`], DIST, NEXT_VERSION)],
  },
  {
    name: 'nextUnreadableVersion',
    make: (shape) => emptiedBuild(shape, [goodRoute('ok')]),
    warns: [nextUnreadableVersion(NEXT_VERSION)],
  },
  {
    name: 'nextNoManifest',
    make: async (shape) => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      deleteOwnManifests(project)
      return project
    },
    warns: [nextNoManifest(NEXT_VERSION)],
  },
]

/**
 * A build with three reasons at once, one of which lists three routes.
 */
const THREE_REASONS: Warned = {
  name: 'three reasons, one listing three routes',
  make: async (shape) => {
    const project = await nextBuild({
      shape,
      sheets: { [EXTERNAL_FILE]: PLAIN_EXTERNAL_TEXT },
      routes: [
        ...WARNED_ROUTES,
        routeListing('font', [EXTERNAL_FILE]),
        ...['one', 'two', 'three'].map((dir) => LOST(dir)),
      ],
    })
    deleteSheet(project, FIRST_FILE)
    return project
  },
  warns: [SOME, nextExternalImport([`/font (${FONTS_URL})`]), nextMissingFile(THREE_LOST, DIST)],
}

const SENTINEL = 'withNave(): the layer order was not checked on SENTINEL-ROUTE.'
const LISTED = 'const warnings = warningsOf(listed, distDir)'

/**
 * The check with one warning that no text function returns, added to what it returns.
 */
const SENTINEL_EDIT: Edits = {
  'layer-order': [
    [LISTED, `const warnings = [...warningsOf(listed, distDir), ${JSON.stringify(SENTINEL)}]`],
  ],
}

const DEFAULTS: readonly (readonly [string, HookConfig])[] = [
  ['absent', {}],
  ["written 'warn'", { uncheckedLayerOrder: 'warn' }],
]

const ORDER: Sheet = {
  css: '.card {\n  @nave hideDesktopUp;\n  display: flex;\n}\n',
  file: 'app/order.css',
}
const MARKDOWN_FILES = {
  'app/page.tsx': `import { cx } from '@navecss/core/cx'\nimport Note from '@/components/Note.mdx'\n\nvoid Note\n\nexport default function Page() {\n  return <div className={cx('flex')} />\n}\n`,
  'components/Note.mdx': '# Note\n',
}

/**
 * A build that prints a directive warning and a Markdown warning, with the routes given.
 */
const withOtherWarnings = (shape: KeyShape, routes = WARNED_ROUTES): Promise<Project> =>
  builtOf({
    files: MARKDOWN_FILES,
    others: [ORDER],
    phase: 'phase-production-build',
    routes,
    shape,
  })

describe('AC-layer-order-strict-34: the text of the line', () => {
  it('AC-layer-order-strict-34: it says that a warning does not stop the build on its own, and names the option that does, byte for byte', () => {
    expect(LAYER_ORDER_WARNS).toBe(WARNS_LINE)
    expect(WARNS_LINE).toContain('does not stop the build on its own')
    expect(WARNS_LINE).toContain("uncheckedLayerOrder: 'error'")
  })

  it('AC-layer-order-strict-34: control: a run that holds the line twice, early, late, on another channel or not at all is refused', () => {
    const [warning, line, other] = printing(SOME, WARNS_LINE, 'another warning').calls
    const stop = { channel: 'console.error', text: 'a reason' }

    expect(lineFault([warning!, line!])).toBeUndefined()
    expect(lineFault([other!, warning!, line!, stop])).toBeUndefined()
    expect(lineFault([other!])).toBeUndefined()
    for (const calls of [
      [warning!],
      [warning!, line!, line!],
      [line!, warning!],
      [warning!, line!, other!],
      [warning!, other!, line!],
      [stop, warning!, line!],
      [warning!, { ...line!, channel: 'console.error' }],
      [other!, line!],
      [line!],
    ]) {
      expect(lineFault(calls), JSON.stringify(calls)).toBeDefined()
    }
  })
})

describe.each(SHAPES)('%s keys', (shape) => {
  describe("AC-layer-order-strict-34: one line follows the warnings, once, with the option absent or written as 'warn'", () => {
    it.each(WARNED)(
      'AC-layer-order-strict-34: $name alone is followed by the line, and both shapes of the option give one record',
      async ({ make, warns }) => {
        const project = await make(shape)

        expect(warns).toHaveLength(1)
        for (const [name, config] of DEFAULTS) {
          expect(await runOf({ config, project }), name).toEqual(printing(...warns, WARNS_LINE))
        }
      },
    )

    it('AC-layer-order-strict-34: three reasons at once, one of them listing three routes, are followed by one line', async () => {
      const project = await THREE_REASONS.make(shape)
      for (const [name, config] of DEFAULTS) {
        const recorded = await runOf({ config, project })

        expect(linesIn(recorded), name).toBe(1)
        expect(recorded.calls.at(-1), name).toEqual({ channel: 'console.warn', text: WARNS_LINE })
        const warnings = recorded.calls.slice(0, -1).map(({ text }) => text)
        expect(warnings).toHaveLength(THREE_REASONS.warns.length)
        expect(warnings).toEqual(expect.arrayContaining([...THREE_REASONS.warns]))
        expect(recorded.outcome).toEqual({ kind: 'resolved' })
      }
    })

    it('AC-layer-order-strict-34: a warning that no list of reasons knows is followed by it too', async () => {
      const { checkBuild: sentinel } = await loadSourceVariant(SENTINEL_EDIT)
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      for (const [name, config] of DEFAULTS) {
        const recorded = await runOf({ config, project }, sentinel)

        expect(recorded, name).toEqual(printing(SENTINEL, WARNS_LINE))
      }
    })

    it('AC-layer-order-strict-34: it comes after a directive warning and a Markdown warning as well', async () => {
      const project = await withOtherWarnings(shape)
      const { calls } = await runOf({ project })
      const texts = calls.map(({ text }) => text)

      expect(texts).toHaveLength(4)
      expect(texts[0]).toContain('components/Note.mdx')
      expect(texts[1]).toContain('app/order.css')
      expect(texts.slice(2)).toEqual([SOME, WARNS_LINE])
      expect(calls.every(({ channel }) => channel === 'console.warn')).toBe(true)
    })
  })
})

const DYNAMIC_PACKAGE = {
  'package.json': JSON.stringify({
    name: 'dyn-pages',
    version: '1.0.0',
    type: 'module',
    main: 'index.js',
    dependencies: { '@navecss/core': '*' },
  }),
  'index.js':
    "import { cx } from '@navecss/core/cx'\n\nexport const value = cx.dynamic('interactive')\n",
}
const NO_USE_PAGE = 'export default function Page() {\n  return <div />\n}\n'
const INVERSION = 'withNave(): the layers on route '

/**
 * One row of where the line prints: the build, whether the run holds the line, what stops the
 * build if anything does, and what else it has to hold.
 */
interface Row {
  readonly holds?: string
  readonly id: string
  readonly lines: 0 | 1
  readonly make: (shape: KeyShape) => Promise<Made>
  readonly name: string
  readonly stops?: string
}

const ROWS: readonly Row[] = [
  {
    id: 'a',
    name: 'a route out of order beside a route that is warned about',
    lines: 1,
    holds: nextSomeLayers(['/some']),
    stops: INVERSION,
    make: async (shape) => ({
      project: await nextBuild({
        shape,
        routes: [...rowOf('a').routes, routeListing('some', [OVERRIDES_FILE, CONSUMER_FILE])],
      }),
    }),
  },
  {
    id: 'b',
    name: 'a cx() call the build cannot read beside a warned route',
    lines: 1,
    holds: SOME,
    stops: 'the build cannot tell which atoms',
    make: async (shape) => ({
      project: await builtOf({
        files: { 'app/page.tsx': PAGE_WITH_PROP },
        routes: WARNED_ROUTES,
        shape,
      }),
    }),
  },
  {
    id: 'c',
    name: 'a package the Pages Router does not bundle beside a warned route',
    lines: 1,
    holds: SOME,
    stops: 'withNave(): dyn-pages calls cx.dynamic()',
    make: async (shape) => {
      const options: NaveOptions = { keepFor: { 'dyn-pages': ['interactive'] } }
      return {
        options,
        project: await builtOf({
          files: {
            'app/page.tsx': pageCalling("'flex'"),
            'pages/legacy.tsx':
              "import { value } from 'dyn-pages'\n\nexport default function Page() {\n  return <div className={value} />\n}\n",
          },
          options,
          prepare: (project) => project.install('dyn-pages', DYNAMIC_PACKAGE),
          routes: WARNED_ROUTES,
          shape,
        }),
      }
    },
  },
  {
    id: 'd',
    name: 'every route in order',
    lines: 0,
    make: async (shape) => ({
      project: await nextBuild({ shape, routes: [goodRoute('ok')] }),
    }),
  },
  {
    id: 'e',
    name: 'a route out of order and no warning',
    lines: 0,
    stops: INVERSION,
    make: async (shape) => ({ project: await buildRow(rowOf('a'), shape) }),
  },
  {
    id: 'f',
    name: 'experimental.inlineCss on a build out of order',
    lines: 0,
    make: async (shape) => ({
      config: { isInlineCss: true },
      project: await buildRow(rowOf('a'), shape),
    }),
  },
  {
    id: 'h',
    name: 'the warning that the build read no use, alone',
    lines: 0,
    holds: READS_NO_USE,
    make: async (shape) => ({
      options: {},
      project: await builtOf({
        files: { 'app/page.tsx': NO_USE_PAGE },
        options: {},
        routes: [goodRoute('ok')],
        shape,
      }),
    }),
  },
  {
    id: 'i',
    name: 'that warning and a warned route',
    lines: 1,
    holds: READS_NO_USE,
    make: async (shape) => ({
      options: {},
      project: await builtOf({
        files: { 'app/page.tsx': NO_USE_PAGE },
        options: {},
        routes: WARNED_ROUTES,
        shape,
      }),
    }),
  },
  {
    id: 'j',
    name: 'a directive warning and a Markdown warning only',
    lines: 0,
    holds: 'components/Note.mdx',
    make: async (shape) => ({ project: await withOtherWarnings(shape, [goodRoute('ok')]) }),
  },
  {
    id: 'k',
    name: 'a file changed after the plugin read it, on a build that would have warned',
    lines: 0,
    stops: 'changed after @navecss/prune/postcss read it',
    make: async (shape) => {
      const project = await buildRow(rowOf('e'), shape)
      appendFileSync(path.join(project.dir, 'app/page.tsx'), '\n// changed\n')
      return { project }
    },
  },
  {
    id: 'l',
    name: 'no record and no atom, on a route that would be listed',
    lines: 0,
    make: async (shape) => ({ project: await withoutRecord(shape, WARNED_ROUTES, PLAIN_CSS) }),
  },
]

/**
 * Whether one of the calls prints `part`.
 */
const isIn = (calls: Recorded['calls'], part: string): boolean =>
  calls.some(({ text }) => text.includes(part))

/**
 * What the run does that the row does not say, in one line; empty when it is as the row says.
 */
function differenceOf({ holds, lines, stops }: Row, recorded: Recorded): string {
  const { calls, outcome } = recorded
  const errors = calls.filter(({ channel }) => channel === 'console.error')
  const fault = lineFault(calls)
  const isStopped = outcome.kind === 'threw'
  const wrong: readonly (readonly [boolean, string])[] = [
    [fault !== undefined, String(fault)],
    [linesIn(recorded) !== lines, `${linesIn(recorded)} lines`],
    [holds !== undefined && !isIn(calls, holds), `without ${holds}`],
    [isStopped !== (stops !== undefined), outcome.kind],
    [stops !== undefined && !isIn(errors, stops), `not stopped by ${stops}`],
  ]
  return wrong
    .filter(([isWrong]) => isWrong)
    .map(([, name]) => name)
    .join('; ')
}

describe.each(SHAPES)('%s keys', (shape) => {
  describe('AC-layer-order-strict-35: the line stays when something else stops the build, and prints nowhere else', () => {
    it.each(ROWS)('AC-layer-order-strict-35: row $id: $name: $lines', async (row) => {
      const recorded = await runOf(await row.make(shape))

      expect(differenceOf(row, recorded), JSON.stringify(recorded.calls)).toBe('')
    })

    it.each([...WARNED, THREE_REASONS])(
      "AC-layer-order-strict-35: row g: $name under 'error', experimental.inlineCss included: none",
      async ({ make }) => {
        const project = await make(shape)
        for (const config of [STRICT, { ...STRICT, isInlineCss: true }]) {
          const recorded = await runOf({ config, project })

          expect(linesIn(recorded)).toBe(0)
          expect(recorded.outcome.kind).toBe('threw')
        }
      },
    )
  })
})

const CONDITION = 'if (orderWarnings.length > 0) console.warn(LAYER_ORDER_WARNS)'
const PRINTS = 'console.warn(LAYER_ORDER_WARNS)'

/**
 * Edits that hand the function that prints the warnings something of the run it is not given: the
 * option as the config has it, or how many messages stop the build.
 */
const GIVEN: NonNullable<Edits['hook']> = [
  ['function warn(', 'const given: Record<string, unknown> = {}\n\nfunction warn('],
  [
    'const record = readRecord({ dir, distDir: recordDistDir })',
    'given.value = config.uncheckedLayerOrder\n  const record = readRecord({ dir, distDir: recordDistDir })',
  ],
  [
    '  warn(record, orderWarnings)',
    '  given.stops = messages.length\n  warn(record, orderWarnings)',
  ],
]

/**
 * A scratch copy that prints the line wrongly in one way, by what it does.
 */
const WRONG: Readonly<Record<string, Edits>> = {
  'once per warning': { hook: [[CONDITION, `for (const _ of orderWarnings) ${PRINTS}`]] },
  'once per route': {
    hook: [
      [
        CONDITION,
        String.raw`for (const _ of orderWarnings.flatMap((text) => text.match(/[:,] \/\w/gu) ?? [''])) ${PRINTS}`,
      ],
    ],
  },
  'before the warnings': {
    hook: [
      [CONDITION, ''],
      [
        'for (const warning of orderWarnings) {',
        `${CONDITION}\n  for (const warning of orderWarnings) {`,
      ],
    ],
  },
  'only with the option absent': {
    hook: [
      ...GIVEN,
      [CONDITION, `if (orderWarnings.length > 0 && given.value === undefined) ${PRINTS}`],
    ],
  },
  'only for the reasons of today': {
    ...SENTINEL_EDIT,
    hook: [[CONDITION, `if (orderWarnings.some((text) => /README: https/u.test(text))) ${PRINTS}`]],
  },
  'only when nothing stops': {
    hook: [...GIVEN, [CONDITION, `if (orderWarnings.length > 0 && given.stops === 0) ${PRINTS}`]],
  },
  'on any warning': {
    hook: [
      [
        CONDITION,
        `if (orderWarnings.length + record.markdown.length + record.directiveWarnings.length > 0) ${PRINTS}`,
      ],
    ],
  },
  'on the warning that no use was read': {
    hook: [[CONDITION, `if (orderWarnings.length > 0 || record.readsNoUse) ${PRINTS}`]],
  },
  "under 'error'": {
    hook: [
      ...GIVEN,
      [CONDITION, `if (orderWarnings.length > 0 || given.value === 'error') ${PRINTS}`],
    ],
  },
}

/**
 * What a check does wrong on a build that warns: under each shape of the default, and under
 * `'error'`.
 */
async function warnedFailures({ make, name, warns }: Warned, check: Check): Promise<string[]> {
  const project = await make('turbopack')
  const failed: string[] = []
  for (const [option, config] of DEFAULTS) {
    const { calls } = await runOf({ config, project }, check)
    const isRight = lineFault(calls) === undefined && calls.length === warns.length + 1
    if (!isRight) failed.push(`${name}, ${option}`)
  }
  const isPrinted = linesIn(await runOf({ config: STRICT, project }, check)) > 0
  return isPrinted ? [...failed, `${name}, 'error'`] : failed
}

/**
 * The rows that a check fails: the builds that warn, and the rows of where the line prints.
 */
async function failedBy(check: Check): Promise<string[]> {
  const failed: string[] = []
  for (const warned of [...WARNED, THREE_REASONS]) {
    failed.push(...(await warnedFailures(warned, check)))
  }
  for (const row of ROWS) {
    const recorded = await runOf(await row.make('turbopack'), check)
    if (differenceOf(row, recorded) !== '') failed.push(row.id)
  }
  return failed
}

describe('AC-layer-order-strict-34, AC-layer-order-strict-35: a copy that prints the line wrongly fails a row', () => {
  it('AC-layer-order-strict-34, AC-layer-order-strict-35: control: the check itself fails none', async () => {
    expect(await failedBy(checkBuild)).toEqual([])
  })

  it.each([
    ['AC-layer-order-strict-34', 'once per warning', [THREE_REASONS.name]],
    ['AC-layer-order-strict-34', 'once per route', [THREE_REASONS.name]],
    ['AC-layer-order-strict-34', 'before the warnings', ['nextSomeLayers']],
    ['AC-layer-order-strict-34', 'only with the option absent', ["nextSomeLayers, written 'warn'"]],
    ['AC-layer-order-strict-35', 'only when nothing stops', ['a', 'b', 'c']],
    ['AC-layer-order-strict-35', 'on any warning', ['j']],
    ['AC-layer-order-strict-35', 'on the warning that no use was read', ['h']],
    ['AC-layer-order-strict-35', "under 'error'", ["nextSomeLayers, 'error'"]],
  ])('%s: printed %s, it fails %j', async (_id, wrong, expected) => {
    const { checkBuild: check } = await loadSourceVariant(WRONG[wrong]!)
    const failed = await failedBy(check)
    const isFailed = (name: string): boolean =>
      failed.some((row) => row === name || row.startsWith(`${name}, `))

    expect(
      expected.filter((name) => !isFailed(name)),
      failed.join('; '),
    ).toEqual([])
  })

  it('AC-layer-order-strict-34: printed only for the reasons of today, it is missing after a warning no list of reasons knows', async () => {
    const { checkBuild: check } = await loadSourceVariant(WRONG['only for the reasons of today']!)
    const project = await nextBuild({ shape: 'turbopack', routes: [goodRoute('ok')] })

    expect(await runOf({ project }, check)).toEqual(printing(SENTINEL))
  })
})
