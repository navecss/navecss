/* eslint-disable unicorn/consistent-boolean-name, unicorn/consistent-function-scoping, vitest/no-conditional-expect -- table-driven and mutant checks that read better whole */
/**
 * Under `uncheckedLayerOrder: 'error'` every warning the check prints becomes a stop by
 * construction, once and counted once, beside the warnings that stay warnings; and the option and
 * `onUnknown` decide separately. A scratch copy of the check adds one warning no text function
 * returns, to show the stop is made from what the check prints and not from a list.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { Sheet } from './helpers/plugin-run.ts'
import type { Project } from './helpers/project.ts'
import type { Variant } from './layer-order-next-variant.ts'

import { nextSomeLayersStop } from '../src/layer-order-stops.ts'
import { nextSomeLayers } from '../src/layer-order-texts.ts'
import { READS_NO_USE, stopLine } from '../src/texts.ts'
import { listen } from './helpers/hook-run.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  OVERRIDES_FILE,
  routeListing,
  SHAPES,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { builtOf, handlerApp } from './helpers/layer-order-strict-synth-builds.ts'
import {
  buildRow,
  errorsOf,
  rows,
  runRecorded,
  stoppedWith,
  STRICT,
  warningsOf,
} from './helpers/layer-order-strict-synth.ts'
import { pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()
registerParity()

afterAll(removeVariants)

const SENTINEL = 'withNave(): the layer order was not checked on SENTINEL-ROUTE.'
const SENTINEL_STOP =
  "withNave(): with uncheckedLayerOrder: 'error', the build stops because the layer order was not checked on SENTINEL-ROUTE."

/**
 * The check with one warning no text function returns and no stop twin, added to what it returns.
 */
const SENTINEL_VARIANT = {
  'layer-order': [
    [
      'const warnings = warningsOf(listed, distDir)',
      `const warnings = [...warningsOf(listed, distDir), ${JSON.stringify(SENTINEL)}]`,
    ],
  ],
} as const

/**
 * How many times `text` is one of the texts the run printed, on any channel.
 */
function timesPrinted(texts: readonly string[], text: string): number {
  return texts.filter((printed) => printed === text).length
}

describe.each(SHAPES)('%s keys', (shape) => {
  describe('AC-layer-order-strict-15: a warning and its stop never both print, and neither prints twice', () => {
    it.each(rows().filter((row) => row.stops.length > 0))(
      'AC-layer-order-strict-15: row $id prints each stop once under the opt-in and none of its warnings, and no stop under the default',
      async (row) => {
        const project = await buildRow(row, shape)
        const strict = await runRecorded(project, STRICT)
        const defaults = await runRecorded(project, {})
        const strictTexts = strict.calls.map((call) => call.text)
        const defaultTexts = defaults.calls.map((call) => call.text)

        for (const warning of row.warns) expect(timesPrinted(strictTexts, warning)).toBe(0)
        for (const stop of row.stops) {
          expect(timesPrinted(strictTexts, stop)).toBe(1)
          expect(timesPrinted(defaultTexts, stop)).toBe(0)
        }
        for (const warning of row.warns) expect(timesPrinted(defaultTexts, warning)).toBe(1)
        expect(warningsOf(strict)).toEqual([])
        expect(defaultTexts.join('\n')).not.toContain('uncheckedLayerOrder')
      },
    )

    it('AC-layer-order-strict-15: the stop line counts one per message whatever the number of routes a message lists', async () => {
      const one = await runRecorded(
        await buildRow(
          rows().find((row) => row.id === 'i')!,
          shape,
        ),
        STRICT,
      )
      const two = await runRecorded(
        await buildRow(
          rows().find((row) => row.id === 'j')!,
          shape,
        ),
        STRICT,
      )

      expect(one.outcome).toMatchObject({ message: stopLine(1) })
      expect(errorsOf(one)[0]).toContain('3 App Router routes: ')
      expect(two.outcome).toMatchObject({ message: stopLine(2) })
    })
  })

  describe('AC-layer-order-strict-15: a warning added later is a stop under the opt-in, as the construction rule makes it', () => {
    let sentinel: Variant

    beforeAll(async () => {
      sentinel = await loadVariant(SENTINEL_VARIANT)
    })

    it('AC-layer-order-strict-15: the sentinel prints through console.error before the stop line, once, and the stop line counts it', async () => {
      const row = rows().find((candidate) => candidate.id === 'e')!
      const project = await buildRow({ ...row, routes: [goodRoute('ok')] }, shape)
      const recorded = await runRecorded(project, STRICT, sentinel.checkBuild)

      expect(errorsOf(recorded)).toEqual([SENTINEL_STOP])
      expect(warningsOf(recorded)).toEqual([])
      expect(recorded.outcome).toMatchObject({ message: stopLine(1) })
    })

    it('AC-layer-order-strict-15: beside another stop the sentinel is one more message, and the stop line counts 2', async () => {
      const row = rows().find((candidate) => candidate.id === 'e')!
      const project = await buildRow(row, shape)
      const recorded = await runRecorded(project, STRICT, sentinel.checkBuild)

      expect(errorsOf(recorded)).toHaveLength(2)
      expect(errorsOf(recorded)).toContain(nextSomeLayersStop(['/shop']))
      expect(errorsOf(recorded)).toContain(SENTINEL_STOP)
      expect(recorded.outcome).toMatchObject({ message: stopLine(2) })
    })

    it('AC-layer-order-strict-15: on the handler app, where the build-level case is left out, a warning added later still stops the build', async () => {
      const project = await handlerApp(shape)
      const recorded = await runRecorded(project, STRICT, sentinel.checkBuild)

      expect(recorded).toEqual(stoppedWith([SENTINEL_STOP]))
    })

    it('AC-layer-order-strict-15: under the default the sentinel is the warning, as it is returned, and the stop names no option', async () => {
      const project = await buildRow(
        rows().find((candidate) => candidate.id === 'f')!,
        shape,
      )
      const recorded = await runRecorded(project, {}, sentinel.checkBuild)

      expect(warningsOf(recorded)).toEqual([SENTINEL])
      expect(errorsOf(recorded)).toEqual([])
      expect(recorded.outcome).toEqual({ kind: 'resolved' })
    })

    it('AC-layer-order-strict-15: the check itself returns the sentinel as a stop and holds no warning under the opt-in', async () => {
      const project = await buildRow(
        rows().find((candidate) => candidate.id === 'f')!,
        shape,
      )
      const checked = sentinel.checkLayerOrder(project.dir, '.next', 'error')

      expect(checked.warnings).toEqual([])
      expect(checked.stops).toEqual([SENTINEL_STOP])
    })
  })

  describe('AC-layer-order-strict-15: the other warnings still print, and the one that reads no use does not beside a stop', () => {
    const SOME_ROUTES = [goodRoute('ok'), routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])]
    const NO_USE = 'export default function Page() {\n  return <div />\n}\n'

    it('AC-layer-order-strict-15: the warning that the build read no use of an atom prints under the default and not beside a stop', async () => {
      const project = await builtOf({
        files: { 'app/page.tsx': NO_USE },
        options: {},
        routes: SOME_ROUTES,
        shape,
      })
      const strict = await runRecorded(project, STRICT, undefined, {})
      const defaults = await runRecorded(project, {}, undefined, {})

      expect(warningsOf(defaults)).toEqual([READS_NO_USE, nextSomeLayers(['/shop'])])
      expect(errorsOf(strict)).toEqual([nextSomeLayersStop(['/shop'])])
      expect(warningsOf(strict)).toEqual([])
      expect(strict.outcome).toMatchObject({ message: stopLine(1) })
    })

    it('AC-layer-order-strict-15: the directive and Markdown warnings print through console.warn before the stop texts', async () => {
      const order: Sheet = {
        css: '.card {\n  @nave hideDesktopUp;\n  display: flex;\n}\n',
        file: 'app/order.css',
      }
      const project = await builtOf({
        files: {
          'app/page.tsx': `import { cx } from '@navecss/core/cx'\nimport Note from '@/components/Note.mdx'\n\nvoid Note\n\nexport default function Page() {\n  return <div className={cx('flex')} />\n}\n`,
          'components/Note.mdx': '# Note\n',
        },
        others: [order],
        phase: 'phase-production-build',
        routes: SOME_ROUTES,
        shape,
      })
      const recorded = await runRecorded(project, STRICT)

      expect(recorded.calls.map((call) => call.channel)).toEqual([
        'console.warn',
        'console.warn',
        'console.error',
      ])
      expect(warningsOf(recorded).join('\n')).toContain('components/Note.mdx')
      expect(warningsOf(recorded).join('\n')).toContain('app/order.css')
      expect(errorsOf(recorded)).toEqual([nextSomeLayersStop(['/shop'])])
      expect(recorded.outcome).toMatchObject({ message: stopLine(1) })
    })
  })
})

describe('AC-layer-order-strict-23: the option and onUnknown decide separately, the order warning of a directive stays a warning', () => {
  const ORDER: Sheet = {
    css: '.card {\n  @nave hideDesktopUp;\n  display: flex;\n}\n',
    file: 'app/order.css',
  }
  const UNKNOWN: Sheet = {
    css: '/* styles */\n.card {\n  @nave interactve;\n}\n',
    file: 'app/globals.css',
  }
  const ROUTES = [goodRoute('ok'), routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])]
  const ON_UNKNOWN = ['error', 'warn', 'ignore'] as const
  const OPTION = [
    ['absent', {}],
    ['warn', { uncheckedLayerOrder: 'warn' }],
    ['error', { uncheckedLayerOrder: 'error' }],
  ] as const
  const PAIRS = ON_UNKNOWN.flatMap((onUnknown) =>
    OPTION.map(([name, config]) => [onUnknown, name, config] as const),
  )

  /**
   * Builds the app with the plugin's own printing silenced.
   */
  async function build(
    onUnknown: (typeof ON_UNKNOWN)[number],
    others: readonly Sheet[],
    shape: 'turbopack' | 'webpack',
  ): Promise<Project> {
    listen()
    return await builtOf({
      files: { 'app/page.tsx': pageCalling("'flex'") },
      options: { onUnknown },
      others,
      phase: 'phase-production-build',
      routes: ROUTES,
      shape,
    })
  }

  describe.each(SHAPES)('%s keys', (shape) => {
    it.each(PAIRS)(
      'AC-layer-order-strict-23: app P, onUnknown %s and the option %s, prints the order warning once as a warning and the layer order case as the option says',
      async (onUnknown, name, config) => {
        const project = await build(onUnknown, [ORDER], shape)
        const recorded = await runRecorded(project, config, undefined, { onUnknown })
        const warnings = warningsOf(recorded)
        const errors = errorsOf(recorded)

        expect(warnings.filter((text) => text.includes('app/order.css'))).toHaveLength(1)
        expect(errors.join('\n')).not.toContain('app/order.css')
        if (name === 'error') {
          expect(errors).toEqual([nextSomeLayersStop(['/shop'])])
          expect(warnings.filter((text) => text.includes('/shop'))).toEqual([])
          expect(recorded.outcome).toMatchObject({ message: stopLine(1) })
        } else {
          expect(errors).toEqual([])
          expect(warnings).toContain(nextSomeLayers(['/shop']))
          expect(recorded.outcome).toEqual({ kind: 'resolved' })
        }
      },
    )

    it.each(PAIRS)(
      'AC-layer-order-strict-23: app Q, onUnknown %s and the option %s, lets the unknown atom do what onUnknown says whatever the option says',
      async (onUnknown, name, config) => {
        const project = await build(onUnknown, [ORDER, UNKNOWN], shape)
        const recorded = await runRecorded(project, config, undefined, { onUnknown })
        const warnings = warningsOf(recorded)
        const errors = errorsOf(recorded)
        const unknownIn = (texts: readonly string[]): boolean =>
          texts.some((text) => text.includes('unknown atom "interactve"'))

        expect(unknownIn(errors)).toBe(onUnknown === 'error')
        expect(unknownIn(warnings)).toBe(onUnknown === 'warn')
        const isStrict = name === 'error'
        expect(errors.includes(nextSomeLayersStop(['/shop']))).toBe(isStrict)
        expect(warnings.includes(nextSomeLayers(['/shop']))).toBe(!isStrict)
        expect(warnings.filter((text) => text.includes('app/order.css'))).toHaveLength(1)
        const isStopped = onUnknown === 'error' || isStrict
        expect(recorded.outcome.kind).toBe(isStopped ? 'threw' : 'resolved')
        if (isStopped) {
          expect(recorded.outcome).toMatchObject({ message: stopLine(errors.length) })
        }
      },
    )

    it('AC-layer-order-strict-23: control, the same app with no layer order case and no unknown atom prints only the order warning', async () => {
      listen()
      const project = await builtOf({
        files: { 'app/page.tsx': pageCalling("'flex'") },
        others: [ORDER],
        phase: 'phase-production-build',
        routes: [goodRoute('ok')],
        shape,
      })
      const recorded = await runRecorded(project, STRICT)

      expect(recorded.outcome).toEqual({ kind: 'resolved' })
      expect(errorsOf(recorded)).toEqual([])
      expect(warningsOf(recorded)).toHaveLength(1)
    })
  })
})
