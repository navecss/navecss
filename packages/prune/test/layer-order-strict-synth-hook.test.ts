/* eslint-disable unicorn/consistent-function-scoping -- table-driven and mutant checks that read better whole */
/**
 * The build check under `uncheckedLayerOrder: 'error'` on the paths where the check reads nothing
 * from a page: a build that wrote no manifest file of the project's own while its App
 * Router has a page, a build with no record from the PostCSS plugin and no atom, and
 * `experimental.inlineCss`. Each is run on a synthetic build with every channel recorded, in both
 * bundlers' key shapes.
 */
import { renameSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { HookConfig } from '../src/hook.ts'
import type { Project } from './helpers/project.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import {
  NEXT_INLINE_CSS_STOP,
  nextNoManifestStop,
  nextSomeLayersStop,
} from '../src/layer-order-stops.ts'
import { nextNoManifest } from '../src/layer-order-texts.ts'
import { NO_RECORD, stopLine } from '../src/texts.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  SHAPES,
  writeBuildFile,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { noPageManifestRows } from './helpers/layer-order-signs-copies.ts'
import { signDifferences, signRecordOf } from './helpers/layer-order-signs.ts'
import {
  BUILT_INS,
  builtOf,
  NEXT_VERSION,
  NO_MANIFEST,
  PLAIN_CSS,
  projectOf,
  withoutRecord,
} from './helpers/layer-order-strict-synth-builds.ts'
import {
  EMPTY,
  errorsOf,
  inversionOf,
  recording,
  runRecorded,
  stoppedWith,
  STRICT,
  warnedWith,
  warningsOf,
} from './helpers/layer-order-strict-synth.ts'
import { pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'
import { ATOMIC_CSS } from './helpers/project.ts'
import { settle } from './helpers/wrapper-config.ts'

registerIsolation()
registerParity()

const FILES = {
  a: undefined,
  b: { 'src/app/page.tsx': pageCalling("'flex'"), 'src/app/layout.tsx': 'export default 1\n' },
  c: {
    'app/layout.tsx': 'export default 1\n',
    'app/api/route.ts': 'export const GET = 1\n',
    'src/app/page.tsx': pageCalling("'flex'"),
  },
  d: { 'pages/index.tsx': pageCalling("'flex'") },
  e: { 'app/shop/page.tsx': pageCalling("'flex'"), 'app/layout.tsx': 'export default 1\n' },
  f: { 'app/page.mdx': '# Home\n' },
  g: { 'app/_lib/page.tsx': pageCalling("'flex'"), 'app/layout.tsx': 'export default 1\n' },
} as const

const ROWS: readonly {
  readonly config: HookConfig
  readonly id: keyof typeof FILES
  readonly isStopped: boolean
}[] = [
  { id: 'a', config: {}, isStopped: true },
  { id: 'b', config: {}, isStopped: true },
  { id: 'c', config: {}, isStopped: false },
  { id: 'd', config: {}, isStopped: false },
  { id: 'e', config: {}, isStopped: true },
  { id: 'f', config: { pageExtensions: ['mdx'] }, isStopped: true },
  { id: 'g', config: {}, isStopped: false },
]

/**
 * A copy of a real-shaped build whose project holds the row's files: its own routes, and Next.js's
 * own `_not-found` and `_global-error`, each with a manifest.
 */
async function copyOf(id: keyof typeof FILES, shape: 'turbopack' | 'webpack'): Promise<Project> {
  const routes = [goodRoute('ok'), ...BUILT_INS()]
  const files = FILES[id]
  return files === undefined
    ? await nextBuild({ shape, routes })
    : await projectOf(files, shape, routes)
}

describe.each(SHAPES)('%s keys', (shape) => {
  describe('AC-layer-order-strict-16: a build that wrote no manifest file of the project’s own while its App Router has a page stops', () => {
    it('AC-layer-order-strict-16: the real build resolves with nothing printed', async () => {
      const project = await copyOf('a', shape)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })

    describe.each(NO_MANIFEST)('%s', (_doctoring, doctor) => {
      it.each(ROWS)(
        'AC-layer-order-strict-16: row $id, with the opt-in the copy ends as the row says, and with the default it warns when the build left a record',
        async ({ id, config, isStopped }) => {
          const project = await copyOf(id, shape)
          doctor(project)
          const recorded = await runRecorded(project, { ...STRICT, ...config })

          expect(recorded).toEqual(
            isStopped ? stoppedWith([nextNoManifestStop(NEXT_VERSION)]) : EMPTY,
          )
          expect(errorsOf(recorded).join('')).not.toMatch(/\d+ App Router routes?:/u)
          // Only row a's build has a record and atoms: without either, the default runs no check.
          const byDefault = id === 'a' ? warnedWith([nextNoManifest(NEXT_VERSION)]) : EMPTY
          expect(await runRecorded(project, config)).toEqual(byDefault)
          expect(await runRecorded(project, { ...config, uncheckedLayerOrder: 'warn' })).toEqual(
            byDefault,
          )
        },
      )

      it('AC-layer-order-strict-16: with a build directory the config names, the same copy stops with the same text', async () => {
        const project = await copyOf('a', shape)
        doctor(project)
        renameSync(path.join(project.dir, '.next'), path.join(project.dir, 'out'))
        const recorded = await runRecorded(
          project,
          { ...STRICT, recordDistDir: 'out' },
          undefined,
          undefined,
          'out',
        )

        expect(recorded).toEqual(stoppedWith([nextNoManifestStop(NEXT_VERSION)]))
      })
    })

    it('AC-layer-order-strict-16: default control, with a record each copy with a page warns once and each other prints nothing, with atoms and with none', async () => {
      const rows = Object.values(noPageManifestRows()).flat()
      const warned = rows.filter(
        (row) => signRecordOf(row, 'warn').calls.at(-1)?.text === nextNoManifest(NEXT_VERSION),
      )

      expect(warned.length).toBeGreaterThan(0)
      expect(await signDifferences(rows, undefined, ['warn'])).toEqual({})
    })

    it('AC-layer-order-strict-16: the stop is printed whether or not the CSS holds atoms', async () => {
      const [withAtoms, withoutAtoms] = [
        await nextBuild({ shape, routes: [goodRoute('ok')] }),
        await withoutRecord(shape, [goodRoute('ok')], PLAIN_CSS),
      ]
      for (const project of [withAtoms, withoutAtoms]) {
        NO_MANIFEST[0]![1](project)
        expect(await runRecorded(project, STRICT)).toEqual(
          stoppedWith([nextNoManifestStop(NEXT_VERSION)]),
        )
      }
    })
  })

  describe('AC-layer-order-strict-17: with no record from the PostCSS plugin and no atom, the check runs and what it prints stops the build', () => {
    it('AC-layer-order-strict-17: row a, a route registering only the consumer and overrides layers stops on it, counting 1', async () => {
      const project = await withoutRecord(
        shape,
        [routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])],
        PLAIN_CSS,
      )

      expect(await runRecorded(project, STRICT)).toEqual(
        stoppedWith([nextSomeLayersStop(['/shop'])]),
      )
      expect(await runRecorded(project, {})).toEqual(EMPTY)
      expect(await runRecorded(project, { uncheckedLayerOrder: 'warn' })).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-17: row b, a route inverted ahead of the seven-name statement stops with the inversion text', async () => {
      const project = await withoutRecord(
        shape,
        [routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])],
        PLAIN_CSS,
      )

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([inversionOf('/shop')]))
      expect(await runRecorded(project, {})).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-17: row c, no CSS at all resolves with nothing printed under both values', async () => {
      const project = await withoutRecord(
        shape,
        [routeListing('shop', []), routeListing('plain', [PLAIN_FILE])],
        PLAIN_CSS,
      )

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-17: row d, atoms in the CSS and no record stop with the no-record text under both values', async () => {
      const project = await withoutRecord(shape, [goodRoute('ok')], ATOMIC_CSS)

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([NO_RECORD]))
      expect(await runRecorded(project, {})).toEqual(stoppedWith([NO_RECORD]))
    })
  })

  describe('AC-layer-order-strict-18: experimental.inlineCss with the opt-in stops from the build check, never from the call', () => {
    const inverted = (): ReturnType<typeof goodRoute>[] => [
      goodRoute('ok'),
      routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
    ]

    it('AC-layer-order-strict-18: good and bad stop with the inline text alone, once, naming no route, counting 1', async () => {
      for (const routes of [[goodRoute('ok')], inverted()]) {
        const project = await nextBuild({ shape, routes })
        const recorded = await runRecorded(project, { ...STRICT, isInlineCss: true })

        expect(recorded).toEqual(stoppedWith([NEXT_INLINE_CSS_STOP]))
        expect(NEXT_INLINE_CSS_STOP).toContain('experimental.inlineCss')
        expect(NEXT_INLINE_CSS_STOP).toContain("uncheckedLayerOrder: 'error'")
        expect(NEXT_INLINE_CSS_STOP).not.toMatch(/\d+ App Router routes?:/u)
      }
    })

    it('AC-layer-order-strict-18: under the default both pass with nothing printed from the order check', async () => {
      for (const routes of [[goodRoute('ok')], inverted()]) {
        const project = await nextBuild({ shape, routes })

        expect(await runRecorded(project, { isInlineCss: true })).toEqual(EMPTY)
        expect(
          await runRecorded(project, { isInlineCss: true, uncheckedLayerOrder: 'warn' }),
        ).toEqual(EMPTY)
      }
    })

    it('AC-layer-order-strict-18: with the flag false, good resolves with nothing printed and bad stops on the inversion alone', async () => {
      const good = await nextBuild({ shape, routes: [goodRoute('ok')] })
      const bad = await nextBuild({ shape, routes: inverted() })

      expect(await runRecorded(good, { ...STRICT, isInlineCss: false })).toEqual(EMPTY)
      expect(await runRecorded(bad, { ...STRICT, isInlineCss: false })).toEqual(
        stoppedWith([inversionOf('/shop')]),
      )
    })

    it('AC-layer-order-strict-18: a Pages Router app, with no manifest of its own, resolves with nothing printed', async () => {
      const project = await projectOf({ 'pages/index.tsx': pageCalling("'flex'") }, shape, [])

      expect(await runRecorded(project, { ...STRICT, isInlineCss: true })).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-18: a stop that joins the same list prints beside it and the stop line counts 2', async () => {
      const project = await builtOf({
        files: {
          'app/page.tsx':
            "import { row } from './list/Row'\n\nexport default function Page() {\n  return <div data-row={row('a')} />\n}\n",
          'app/list/Row.tsx':
            "import { cx } from '@navecss/core/cx'\n\nexport function row(...classes: string[]) {\n  return cx(...classes)\n}\n",
        },
        routes: [goodRoute('ok')],
        shape,
      })
      const recorded = await runRecorded(project, { ...STRICT, isInlineCss: true })

      expect(errorsOf(recorded)).toHaveLength(2)
      expect(errorsOf(recorded)[0]).toMatch(/^1 problem in 1 file: /u)
      expect(errorsOf(recorded)[1]).toBe(NEXT_INLINE_CSS_STOP)
      expect(warningsOf(recorded)).toEqual([])
      expect(recorded.outcome).toMatchObject({ message: stopLine(2) })
    })

    it('AC-layer-order-strict-18: a setup that stops first prints the setup message alone, as today', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      writeBuildFile(
        project,
        'static/css/stray.css',
        '@layer atomic {\n  .nave-block {\n    display: block;\n  }\n}\n',
      )
      const strict = await runRecorded(project, { ...STRICT, isInlineCss: true })
      const defaults = await runRecorded(project, { isInlineCss: true })

      expect(errorsOf(strict)).toHaveLength(1)
      expect(errorsOf(strict)[0]).not.toBe(NEXT_INLINE_CSS_STOP)
      expect(errorsOf(strict)[0]).toContain('block')
      expect(strict).toEqual(defaults)
    })
  })
})

describe('AC-layer-order-strict-18: withNave() called with the flag and the opt-in never throws or prints', () => {
  let saved: string | undefined

  beforeEach(() => {
    saved = process.env[HANDOFF_VARIABLE]
  })

  afterEach(() => {
    if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = saved
  })

  const OPTIONS = { uncheckedLayerOrder: 'error' } as const
  const FLAG = { experimental: { inlineCss: true } }

  it('AC-layer-order-strict-18: an object config returns and prints nothing', async () => {
    const recorded = await recording(() => {
      withNave(FLAG, OPTIONS)
    })

    expect(recorded).toEqual(EMPTY)
  })

  it.each(['phase-development-server', 'phase-production-build'])(
    'AC-layer-order-strict-18: a function config called for %s returns and prints nothing',
    async (phase) => {
      const recorded = await recording(async () => {
        const wrapped = withNave(() => FLAG, OPTIONS) as unknown as (phase: string) => unknown
        await settle(await Promise.resolve(wrapped(phase)))
      })

      expect(recorded).toEqual(EMPTY)
    },
  )

  it('AC-layer-order-strict-18: control, the project handed an unrelated config still resolves its hook', async () => {
    const wrapped = (await settle(withNave(FLAG, OPTIONS))) as {
      compiler?: { runAfterProductionCompile?: unknown }
    }

    expect(typeof wrapped.compiler?.runAfterProductionCompile).toBe('function')
  })
})
