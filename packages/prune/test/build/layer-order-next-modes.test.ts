/* eslint-disable no-console -- a cell that rejects an option is recorded in the test output, never skipped quietly */
/**
 * The builds and servers where the layer order check does not run, on real Next.js: with
 * `experimental.inlineCss` (AC-layer-order-guard-36), under `next dev`, and in a build with core's
 * own PostCSS plugin and no `withNave()` (AC-layer-order-guard-39, Next half).
 */
import { describe, expect, it } from 'vitest'

import { guardedBuild } from '../helpers/layer-order-next-apps-builds.ts'
import {
  CORE_POSTCSS,
  hasCheckOutput,
  PLAIN_CONFIG,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { endedBy, isStopBuild } from '../helpers/next-stop.ts'
import { configOf } from '../helpers/order-remover.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const INLINE_CSS_CONFIG = [
  "import { withNave } from '@navecss/prune'",
  '',
  'export default withNave({ experimental: { inlineCss: true } })',
  '',
].join('\n')

/**
 * A PostCSS plugin, a package written into the app's `node_modules`, that adds a rule for a built-in atom the plugin never
 * recorded to every stylesheet, inside `@layer atomic`: the atoms check's own mismatch, which the
 * build must still report.
 */
const STRAY_PLUGIN = [
  'const stray = () => ({',
  "  postcssPlugin: 'stray-atom',",
  '  Once(root, { AtRule, Declaration, Rule }) {',
  "    const layer = new AtRule({ name: 'layer', params: 'atomic' })",
  "    const rule = new Rule({ selector: '.nave-block' })",
  "    rule.append(new Declaration({ prop: 'display', value: 'block' }))",
  '    layer.append(rule)',
  '    root.append(layer)',
  '  },',
  '})',
  'stray.postcss = true',
  'module.exports = stray',
  '',
].join('\n')

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-36: with experimental.inlineCss no order check runs${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-36: ${cell.name}: bad fails without the option and builds with it, printing nothing from the check`,
        async () => {
          // The control: the fixture reaches the case.
          const without = await guardedBuild(cell, 'bad')
          expect(isStopBuild(without, cell), `${endedBy(without)}\n${without.output}`).toBe(true)

          const app = createUnorderedApp(INLINE_CSS_CONFIG, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(app, 'bad')
            const run = await app.next(['build', ...cell.flags])
            if (run.code !== 0) {
              // A cell that rejects the option is recorded, never skipped quietly.
              console.warn(
                `AC-layer-order-guard-36 ${cell.name}: next build with experimental.inlineCss exited ${run.code}:\n${run.output}`,
              )
            }
            expect(run.code, run.output).toBe(0)
            expect(hasCheckOutput(run.output), run.output).toBe(false)
            expect(run.output).not.toMatch(/out of Nave's order/u)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-36: ${cell.name}: the build's other checks still run with the option (a stray built-in atom fails it)`,
        async () => {
          const app = createUnorderedApp(INLINE_CSS_CONFIG, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(app, 'good')
            app.write({
              'node_modules/nave-stray-atom/index.js': STRAY_PLUGIN,
              'node_modules/nave-stray-atom/package.json':
                '{ "name": "nave-stray-atom", "main": "index.js" }',
              'postcss.config.mjs': configOf([
                '@navecss/prune/postcss',
                'order-remover',
                'nave-stray-atom',
              ]),
            })
            const run = await app.next(['build', ...cell.flags])
            expect(run.code, run.output).not.toBe(0)
            expect(run.output).toContain('does not match the atoms this build keeps')
            expect(run.output).toContain('a rule for block')
            expect(hasCheckOutput(run.output)).toBe(false)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-39: next dev and a build with neither check print nothing from the order check${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-39: ${cell.name}: next dev serving bad prints nothing from the check`,
        async () => {
          const app = createUnorderedApp(undefined, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(app, 'bad')
            const server = await app.dev(cell.flags)
            const page = await server.get('/')
            expect(page.status).toBe(200)
            expect(hasCheckOutput(server.output()), server.output()).toBe(false)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-39: ${cell.name}: a build of bad with core's PostCSS plugin and no withNave() exits 0, and withNave() fails the same app`,
        async () => {
          const app = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(app, 'bad')
            app.write({ 'postcss.config.mjs': CORE_POSTCSS })
            const run = await app.next(['build', ...cell.flags])
            expect(run.code, run.output).toBe(0)
            expect(hasCheckOutput(run.output), run.output).toBe(false)
          } finally {
            await app.remove()
          }
          // The control: the same app with withNave() fails.
          const guarded = await guardedBuild(cell, 'bad')
          expect(isStopBuild(guarded, cell), `${endedBy(guarded)}\n${guarded.output}`).toBe(true)
        },
        TIMEOUT,
      )
    }
  },
)
