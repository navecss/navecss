/**
 * AC-vite-css-target-29: the warning's comparison, at the boundary: ES years, engines, `false`,
 * `esnext`, an engine the floor does not name, a `build.target` alone, and a resolved-config stub
 * handed to the plugin's hook.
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
  lightDarkCount,
  refConfig,
  runViteCli,
  TOKENS_APP,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000
const LEGS = Object.entries(FLOOR_APIS)

interface Row {
  readonly label: string
  readonly cssTarget?: unknown
  readonly target?: string
  readonly warnings: number
}

const YEARS = Array.from({ length: 10 }, (_, index) => `es${2015 + index}`)

const ROWS: readonly Row[] = [
  ...YEARS.map((year) => ({ label: `build.cssTarget ${year}`, cssTarget: year, warnings: 1 })),
  { label: 'build.cssTarget es2025', cssTarget: 'es2025', warnings: 0 },
  { label: 'build.cssTarget esnext', cssTarget: 'esnext', warnings: 0 },
  { label: 'build.cssTarget false', cssTarget: false, warnings: 0 },
  { label: 'build.cssTarget FLOOR (control)', cssTarget: FLOOR, warnings: 0 },
  {
    label: 'build.cssTarget with safari raised to 18.2',
    cssTarget: ['chrome125', 'edge125', 'firefox128', 'safari18.2', 'ios18'],
    warnings: 0,
  },
  {
    label: 'build.cssTarget with safari 17.6 (the minor is compared)',
    cssTarget: ['chrome125', 'edge125', 'firefox128', 'safari17.6', 'ios18'],
    warnings: 1,
  },
  {
    label: 'build.cssTarget with chrome and edge 124',
    cssTarget: ['chrome124', 'edge124', 'firefox128', 'safari18', 'ios18'],
    warnings: 1,
  },
  { label: 'build.cssTarget opera60 (an unnamed engine)', cssTarget: ['opera60'], warnings: 0 },
  {
    label: 'build.cssTarget opera60 and chrome100 (an unnamed engine masks nothing)',
    cssTarget: ['opera60', 'chrome100'],
    warnings: 1,
  },
  { label: 'build.target es2024, build.cssTarget unset', target: 'es2024', warnings: 1 },
  { label: 'build.target es2025, build.cssTarget unset', target: 'es2025', warnings: 0 },
]

/**
 * The config file of one row: the built plugin and the row's stated keys.
 */
function rowConfig(row: Row): string {
  const keys = [
    row.cssTarget === undefined ? '' : `cssTarget: ${JSON.stringify(row.cssTarget)},`,
    row.target === undefined ? '' : `target: ${JSON.stringify(row.target)},`,
  ].join(' ')
  return `${BUILT_PLUGIN_IMPORT}\nexport default {\n  plugins: [navePlugin()],\n  build: { ${keys} },\n}\n`
}

/**
 * How many times the warning's opening occurs in `text`.
 */
function openings(text: string): number {
  return text.split(WARNING_OPENING).length - 1
}

const files: Record<string, string> = { ...TOKENS_APP }
for (const [index, row] of ROWS.entries()) files[`row-${index}.config.mjs`] = rowConfig(row)

describe.each(LEGS)('AC-vite-css-target-29 on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp(files)
  })
  afterAll(() => {
    app.dispose()
  })

  it.each(ROWS.map((row, index) => ({ ...row, index })))(
    'AC-vite-css-target-29: $label prints $warnings warning(s)',
    async ({ index, warnings }) => {
      const run = await runViteCli(app, api, ['--config', `row-${index}.config.mjs`])

      expect(run.code, run.output).toBe(0)
      expect(openings(run.output)).toBe(warnings)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-29: at chrome124 the colour survives and the message says "can rewrite", never that it does',
    async () => {
      const reference = await buildOutputs(refConfig(app.root, 'postcss'), api)
      const { logger, warnings } = recordingLogger()
      const cssTarget = ['chrome124', 'edge124', 'firefox128', 'safari18', 'ios18']
      const config = bareConfig(app.root, 'postcss', [navePlugin({ atomic: 'all' })], {
        build: { cssTarget },
        customLogger: logger,
        logLevel: 'warn',
      })
      const built = await buildOutputs(config, api)
      const mine = warnings.filter((each) => each.startsWith(WARNING_OPENING))

      expect(lightDarkCount(reference.css), 'KEPT guard').toBeGreaterThan(0)
      expect(lightDarkCount(built.css)).toBe(lightDarkCount(reference.css))
      expect(mine).toHaveLength(1)
      expect(mine[0]).toContain('can rewrite')
      expect(mine[0]).not.toContain('does rewrite')
      expect(mine[0]).not.toContain('rewrites light-dark()')
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-29: build.target es2024 lowers every light-dark() and warns; es2025 keeps them and does not',
    async () => {
      const reference = await buildOutputs(refConfig(app.root, 'postcss'), api)
      const kept = lightDarkCount(reference.css)
      const counts: Record<string, { calls: number; warned: string[] }> = {}
      for (const target of ['es2024', 'es2025']) {
        const { logger, warnings } = recordingLogger()
        const config = bareConfig(app.root, 'postcss', [navePlugin({ atomic: 'all' })], {
          build: { target },
          customLogger: logger,
          logLevel: 'warn',
        })
        const built = await buildOutputs(config, api)
        counts[target] = {
          calls: lightDarkCount(built.css),
          warned: warnings.filter((each) => each.startsWith(WARNING_OPENING)),
        }
      }

      expect(kept, 'KEPT guard').toBeGreaterThan(0)
      expect(counts.es2024!.calls).toBe(0)
      expect(counts.es2024!.warned).toEqual([expectedWarning(['build.target'])])
      expect(counts.es2025!.calls).toBe(kept)
      expect(counts.es2025!.warned).toEqual([])
    },
    TIMEOUT,
  )
})

/**
 * Calls the `configResolved` hook of every plugin object `navePlugin()` returns with `config`,
 * and answers the floor warnings a recording logger saw. This couples the test to the plugin's
 * hook shape: it tolerates the check living on either plugin object, and no other shape.
 */
function warningsFromHook(config: Record<string, unknown>): string[] {
  const { logger, warnings } = recordingLogger()
  const resolved = { command: 'build', root: process.cwd(), logger, ...config }
  const plugins = navePlugin({ atomic: 'all' })
  for (const plugin of plugins) {
    ;(plugin as { configResolved?: (config: unknown) => void }).configResolved?.(resolved)
  }
  return warnings.filter((each) => each.startsWith(WARNING_OPENING))
}

/**
 * The stub's one `navePlugin()` call resolved `times` times by a host that hands no config
 * object, in `command`.
 */
function warningsFromReusedCall(command: string, times: number): string[] {
  const { logger, warnings } = recordingLogger()
  const resolved = {
    command,
    root: process.cwd(),
    logger,
    build: { cssTarget: ['ie11'] },
    environments: { client: { build: { cssTarget: ['ie11'] } } },
    css: {},
  }
  const plugins = navePlugin({ atomic: 'all' })
  for (let time = 0; time < times; time += 1) {
    for (const plugin of plugins) {
      ;(plugin as { configResolved?: (config: unknown) => void }).configResolved?.(resolved)
    }
  }
  return warnings.filter((each) => each.startsWith(WARNING_OPENING))
}

describe('AC-vite-css-target-29 through the hook with a resolved-config stub', () => {
  it('AC-vite-css-target-29: ie11 is always below the floor and warns once', () => {
    const warned = warningsFromHook({
      build: { cssTarget: ['ie11'] },
      environments: { client: { build: { cssTarget: ['ie11'] } } },
      css: {},
    })

    expect(warned).toHaveLength(1)
  })

  it('AC-vite-css-target-29: a Lightning CSS target of ie 11 warns once under lightningcss', () => {
    const warned = warningsFromHook({
      build: { cssTarget: FLOOR },
      environments: { client: { build: { cssTarget: FLOOR } } },
      css: { transformer: 'lightningcss', lightningcss: { targets: { ie: 11 << 16 } } },
    })

    expect(warned).toHaveLength(1)
  })

  it('AC-vite-css-target-29: control, the same stubs at the floor warn 0', () => {
    const atFloor = {
      build: { cssTarget: FLOOR },
      environments: { client: { build: { cssTarget: FLOOR } } },
    }

    expect(warningsFromHook({ ...atFloor, css: {} })).toEqual([])
    expect(
      warningsFromHook({
        ...atFloor,
        css: { transformer: 'lightningcss', lightningcss: { targets: { chrome: 125 << 16 } } },
      }),
    ).toEqual([])
  })

  it('AC-vite-css-target-27: a host that hands no config object gets one warning from one call, however often it resolves', () => {
    expect(warningsFromReusedCall('build', 1)).toHaveLength(1)
    expect(warningsFromReusedCall('build', 3)).toHaveLength(1)
  })

  it('AC-vite-css-target-28: a serve-mode resolve below the floor prints nothing, and the same stub in build does', () => {
    expect(warningsFromReusedCall('serve', 2)).toEqual([])
    expect(warningsFromReusedCall('build', 1)).toHaveLength(1)
  })
})
