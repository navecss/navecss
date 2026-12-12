/**
 * AC-vite-css-target-26 and AC-vite-css-target-27 (a) and (c): a stated target below the floor
 * prints one warning in `vite build`, with Appendix A.5's bytes, through Vite's logger, once per
 * build however many environments resolve and however many builds one process runs.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import { navePlugin } from '../src/vite.ts'
import { buildOutputs, makeApp } from './helpers/vite-app.ts'
import { expectedWarning, recordingLogger, WARNING_OPENING } from './helpers/vite-floor-warning.ts'
import {
  bareConfig,
  BUILT_PLUGIN_IMPORT,
  FLOOR,
  FLOOR_APIS,
  runViteCli,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000
const LEGS = Object.entries(FLOOR_APIS)
const BELOW = ['chrome124', 'edge124', 'firefox127', 'safari17', 'ios17']

/**
 * How many times the warning's opening occurs in `text`.
 */
function openings(text: string): number {
  return text.split(WARNING_OPENING).length - 1
}

/**
 * A config file that runs the built plugin (or none) with `body` as the rest of the config.
 */
function configFile(body: string, plugin = 'navePlugin()'): string {
  return `${BUILT_PLUGIN_IMPORT}\nexport default {\n  plugins: [${plugin}],\n${body}\n}\n`
}

describe.each(LEGS)('AC-vite-css-target-26 on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp({
      ...TOKENS_APP,
      'low-postcss.config.mjs': configFile(`  build: { cssTarget: ${JSON.stringify(BELOW)} },`),
      'low-lightningcss.config.mjs': configFile(
        `  build: { cssTarget: ${JSON.stringify(BELOW)} },\n  css: { transformer: 'lightningcss' },`,
      ),
      'floor.config.mjs': configFile(`  build: { cssTarget: ${JSON.stringify(FLOOR)} },`),
      'bare-low.config.mjs': configFile(`  build: { cssTarget: ${JSON.stringify(BELOW)} },`, ''),
    })
  })
  afterAll(() => {
    app.dispose()
  })

  it.each(TRANSFORMERS)(
    'AC-vite-css-target-26: under %s the command line prints the warning once and exits 0',
    async (transformer) => {
      const run = await runViteCli(app, api, ['--config', `low-${transformer}.config.mjs`])

      expect(run.code, run.output).toBe(0)
      expect(openings(run.output)).toBe(1)
    },
    TIMEOUT,
  )

  it.each(TRANSFORMERS)(
    "AC-vite-css-target-26: under %s the logger records Appendix A.5's bytes for build.cssTarget",
    async (transformer) => {
      const { logger, warnings } = recordingLogger()
      const config = bareConfig(app.root, transformer, [navePlugin()], {
        build: { cssTarget: BELOW },
        customLogger: logger,
        logLevel: 'warn',
      })
      await buildOutputs(config, api)

      expect(warnings.filter((each) => each.startsWith(WARNING_OPENING))).toEqual([
        expectedWarning(['build.cssTarget']),
      ])
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-26: control, a plugin that calls console.warn leaves the recorder empty',
    async () => {
      const { logger, warnings } = recordingLogger()
      const calls: unknown[] = []
      const scratch = {
        name: 'scratch-console-warn',
        configResolved() {
          // The console, not Vite's logger: the recorder must not see it.
          calls.push('called')
          // eslint-disable-next-line no-console -- the control is a plugin that prints through the console
          console.warn(`${WARNING_OPENING} (scratch)`)
        },
      }
      const config = bareConfig(app.root, 'postcss', [scratch], {
        customLogger: logger,
        logLevel: 'warn',
      })
      await buildOutputs(config, api)

      expect(calls.length).toBeGreaterThan(0)
      expect(warnings).toEqual([])
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-26: control, build.cssTarget at the floor prints 0, and so does no plugin with the low target',
    async () => {
      const floor = await runViteCli(app, api, ['--config', 'floor.config.mjs'])
      const bare = await runViteCli(app, api, ['--config', 'bare-low.config.mjs'])

      expect(floor.code, floor.output).toBe(0)
      expect(openings(floor.output)).toBe(0)
      expect(bare.code, bare.output).toBe(0)
      expect(openings(bare.output)).toBe(0)
    },
    TIMEOUT,
  )
})

const TWO_ENVIRONMENTS = `
  environments: {
    client: { build: { cssTarget: ${JSON.stringify(BELOW)} } },
    ssr: {
      build: {
        cssTarget: ${JSON.stringify(BELOW)},
        outDir: 'dist-ssr',
        rolldownOptions: { input: 'src/entry-server.js' },
      },
    },
  },
  builder: {
    async buildApp(builder) {
      for (const name of ['client', 'ssr']) await builder.build(builder.environments[name])
    },
  },`

describe.each(LEGS)('AC-vite-css-target-27 (a) on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp({
      ...TOKENS_APP,
      'src/entry-server.js': 'export const server = 1\n',
      'vite.config.mjs': configFile(TWO_ENVIRONMENTS),
    })
  })
  afterAll(() => {
    app.dispose()
  })

  it(
    'AC-vite-css-target-27 (a): two environments below the floor print the warning once, naming both paths',
    async () => {
      const run = await runViteCli(app, api)

      expect(run.code, run.output).toBe(0)
      expect(openings(run.output)).toBe(1)
      expect(run.output).toContain('environments.client.build.cssTarget')
      expect(run.output).toContain('environments.ssr.build.cssTarget')
    },
    TIMEOUT,
  )
})

describe.each(LEGS)('AC-vite-css-target-27 (c) on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp({
      ...TOKENS_APP,
      'one.config.mjs': configFile(`  build: { cssTarget: ${JSON.stringify(BELOW)} },`),
      'two.config.mjs': configFile(`  build: { cssTarget: ${JSON.stringify(BELOW)} },`),
    })
  })
  afterAll(() => {
    app.dispose()
  })

  it(
    'AC-vite-css-target-27 (c): two builds in one process warn once each, two in all',
    async () => {
      const { logger, warnings } = recordingLogger()
      for (const configFileName of ['one.config.mjs', 'two.config.mjs']) {
        await api.build({
          root: app.root,
          configFile: `${app.root}/${configFileName}`,
          cacheDir: `${app.root}/.vite`,
          customLogger: logger,
          logLevel: 'warn',
          build: { write: false },
        })
      }

      const mine = warnings.filter((each) => each.startsWith(WARNING_OPENING))
      expect(mine).toHaveLength(2)
      expect(mine).toEqual([
        expectedWarning(['build.cssTarget']),
        expectedWarning(['build.cssTarget']),
      ])
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-27 (c): one navePlugin() call reused by two builds in one process warns once each, two in all',
    async () => {
      const { logger, warnings } = recordingLogger()
      const plugins = [navePlugin()]
      for (let build = 0; build < 2; build += 1) {
        await api.build({
          root: app.root,
          configFile: false,
          cacheDir: `${app.root}/.vite`,
          customLogger: logger,
          logLevel: 'warn',
          plugins,
          build: { cssTarget: BELOW, write: false },
        })
      }

      const mine = warnings.filter((each) => each.startsWith(WARNING_OPENING))
      expect(mine).toEqual([
        expectedWarning(['build.cssTarget']),
        expectedWarning(['build.cssTarget']),
      ])
    },
    TIMEOUT,
  )
})
