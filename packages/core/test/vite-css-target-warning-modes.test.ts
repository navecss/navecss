/**
 * AC-vite-css-target-28: nothing prints in the dev server or in a Vitest run, for either key,
 * while `vite build` from the identical config file prints the warning once.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { createLogger, type Logger } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import { devCss, makeApp, startDev, stopDev } from './helpers/vite-app.ts'
import { WARNING_OPENING } from './helpers/vite-floor-warning.ts'
import {
  BUILT_PLUGIN_IMPORT,
  FLOOR_APIS,
  runViteCli,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000
const LEGS = Object.entries(FLOOR_APIS)

/**
 * A config file whose targets sit below the floor under either key; `hasPlugin` is whether it
 * runs `navePlugin()`.
 */
function configText(transformer: string, hasPlugin: boolean): string {
  const lightning =
    transformer === 'lightningcss' ? ', lightningcss: { targets: { chrome: 100 << 16 } }' : ''
  return `${BUILT_PLUGIN_IMPORT}
export default {
  plugins: [${hasPlugin ? 'navePlugin()' : ''}],
  build: { target: 'es2020' },
  css: { transformer: '${transformer}'${lightning} },
  test: { css: true, environment: 'node', include: ['t.test.mjs'] },
}
`
}

const TEST_FILE = `import { writeFileSync } from 'node:fs'
import { it } from 'vitest'
import tokens from '@navecss/tokens/css?inline'

it('reads the tokens', () => {
  const count = tokens.split('light-dark(').length - 1
  writeFileSync(process.env.COUNT_FILE, JSON.stringify({ count }))
})
`

/**
 * A logger that records the text of every message at every level and prints nothing.
 */
function capturingLogger(): { lines: string[]; logger: Logger } {
  const lines: string[] = []
  const logger = createLogger('silent')
  const record = (message: string): void => {
    lines.push(message)
  }
  logger.info = record
  logger.warn = record
  logger.warnOnce = record
  logger.error = record
  return { logger, lines }
}

/**
 * Runs Vitest's own command line on `config` in the app, as a child process of its own, and
 * answers its exit code, its merged output and the `light-dark(` count its test saw.
 */
function runVitest(
  app: ScratchApp,
  config: string,
): Promise<{ code: number | null; count: number | undefined; output: string }> {
  const require = createRequire(import.meta.url)
  const bin = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs')
  const countFile = path.join(app.root, `count-${config}.json`)
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith('VITEST')),
  )
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, 'run', '--root', app.root, '--config', config], {
      cwd: app.root,
      env: { ...env, COUNT_FILE: countFile, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    const collect = (chunk: Buffer): void => {
      output += chunk.toString()
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.once('error', reject)
    child.once('close', (code) => {
      let count: number | undefined
      try {
        count = (JSON.parse(readFileSync(countFile, 'utf8')) as { count: number }).count
      } catch {
        count = undefined
      }
      resolve({ code, output, count })
    })
  })
}

/**
 * What a run without the plugin reads of the `light-dark(` calls: Lightning CSS at `chrome 100`
 * lowers them all, and the default transformer never lowers in serve mode, so it keeps some.
 */
const KEPT_WITHOUT_PLUGIN = {
  postcss: (count: number) => count > 0,
  lightningcss: (count: number) => count === 0,
}

const files: Record<string, string> = { ...TOKENS_APP, 't.test.mjs': TEST_FILE }
for (const transformer of TRANSFORMERS) {
  files[`nave-${transformer}.config.mjs`] = configText(transformer, true)
  files[`bare-${transformer}.config.mjs`] = configText(transformer, false)
}

let app: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares
  app = makeApp(files)
})
afterAll(() => {
  app.dispose()
})

describe.each(LEGS)('AC-vite-css-target-28 dev server on Vite %s', (_name, api) => {
  it.each(TRANSFORMERS)(
    'AC-vite-css-target-28: under %s the dev server prints no floor warning while it serves a module',
    async (transformer) => {
      const { logger, lines } = capturingLogger()
      const server = await startDev(
        {
          root: app.root,
          cacheDir: path.join(app.root, '.vite'),
          configFile: path.join(app.root, `nave-${transformer}.config.mjs`),
          customLogger: logger,
          logLevel: 'info',
        },
        api,
      )
      try {
        const served = await devCss(server, '/src/main.js')

        expect(Object.keys(served).length, 'the dev server served the stylesheet').toBeGreaterThan(
          0,
        )
      } finally {
        await stopDev(server)
      }

      expect(lines.filter((line) => line.includes(WARNING_OPENING))).toEqual([])
    },
    TIMEOUT,
  )

  it.each(TRANSFORMERS)(
    'AC-vite-css-target-28: control, under %s `vite build` from the same config file prints the warning once',
    async (transformer) => {
      const run = await runViteCli(app, api, ['--config', `nave-${transformer}.config.mjs`])

      expect(run.code, run.output).toBe(0)
      expect(run.output.split(WARNING_OPENING).length - 1).toBe(1)
    },
    TIMEOUT,
  )
})

describe('AC-vite-css-target-28 Vitest run', () => {
  it.each(TRANSFORMERS)(
    'AC-vite-css-target-28: under %s a Vitest run exits 0, prints no floor warning and reads the same light-dark() count as without the plugin',
    async (transformer) => {
      const withNave = await runVitest(app, `nave-${transformer}.config.mjs`)
      const without = await runVitest(app, `bare-${transformer}.config.mjs`)

      expect(without.code, without.output).toBe(0)
      expect(without.count, 'the ?inline import reaches the tokens').toBeTypeOf('number')
      expect(
        KEPT_WITHOUT_PLUGIN[transformer](without.count!),
        `${transformer} without the plugin reads ${without.count} light-dark() calls`,
      ).toBe(true)
      expect(withNave.code, withNave.output).toBe(0)
      expect(withNave.output).not.toContain(WARNING_OPENING)
      expect(withNave.count).toBe(without.count)
    },
    TIMEOUT,
  )
})
