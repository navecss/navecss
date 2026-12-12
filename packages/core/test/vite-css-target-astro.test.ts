/**
 * AC-vite-css-target-05 and the Astro half (b) of AC-vite-css-target-27: Astro passes
 * `build.target: 'esnext'` itself, so the plugin leaves its environments alone, and the floor
 * warning prints once per `astro build` although Vite resolves the config seven times. The project
 * is `AC-astro-01`'s, its `astro.config.mjs` the README's fence with the fence's `build` line
 * removed (the line is there before the docs change and gone after, and the row is about a project
 * that states no target) and a `configResolved` probe plugin added.
 */
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import { afterAll, describe, expect, it } from 'vitest'

import type { AstroApp } from './helpers/astro-app.ts'

import { configText, makeAstroApp } from './helpers/astro-app.ts'
import { buildAstro, filesUnder } from './helpers/astro-build.ts'
import { BROWSER_KEEP } from './helpers/astro-checks.ts'
import { WARNING_OPENING } from './helpers/vite-floor-warning.ts'
import { FLOOR, lightDarkCount } from './helpers/vite-floor.ts'

const CORE_ROOT = path.resolve(import.meta.dirname, '..')
const SECOND = 240_000

const apps: AstroApp[] = []

afterAll(() => {
  for (const app of apps) app.dispose()
})

/**
 * A plain Vite plugin that appends what every `configResolved` call saw to `file`.
 */
const PROBE = String.raw`import { appendFileSync } from 'node:fs'

export const probe = (file) => ({
  name: 'configresolved-probe',
  configResolved(config) {
    const settings = (build) => ({ cssTarget: build.cssTarget, target: build.target })
    const environments = Object.fromEntries(
      Object.entries(config.environments).map(([name, options]) => [name, settings(options.build)]),
    )
    const line = { command: config.command, environments, top: settings(config.build) }
    appendFileSync(file, JSON.stringify(line) + '\n')
  },
})
`

/**
 * M3 as plugin source: a `configEnvironment` hook ordered `post`, guarded on `build.cssTarget`
 * alone, so it ignores the `build.target` Astro states.
 */
const M3 = `const m3 = {
  name: 'mutant-m3',
  configEnvironment: {
    order: 'post',
    handler: (_name, options) =>
      options.build?.cssTarget === undefined
        ? { build: { cssTarget: ${JSON.stringify(FLOOR)} } }
        : undefined,
  },
}
`

/**
 * A plugin that warns through Vite's logger on every `configResolved`, with no once-guard.
 */
const UNGUARDED = `const unguarded = {
  name: 'unguarded-warning',
  configResolved(config) {
    config.logger.warn('${WARNING_OPENING} scratch')
  },
}
`

interface Variant {
  /**
   * Source of one declaration, placed before `export default`.
   */
  readonly declaration?: string
  /**
   * The name of the plugin that declaration defines, listed beside the Nave plugin.
   */
  readonly extra?: string
  /**
   * Whether `navePlugin()` is in the config.
   */
  readonly nave?: boolean
  /**
   * One key added to the fence's `vite` object, as text.
   */
  readonly vite?: string
}

interface Probed {
  readonly app: AstroApp
  readonly records: ProbeLine[]
}

interface ProbeLine {
  readonly command: string
  readonly environments: Record<string, { cssTarget: unknown; target: unknown }>
  readonly top: { cssTarget: unknown; target: unknown }
}

/**
 * `text` with `from` replaced by `to`; throws when `from` is not there.
 */
function swap(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`the config has no ${JSON.stringify(from)}`)
  return text.replace(from, () => to)
}

/**
 * Writes the project: the README's Astro fence with the options a build needs, no `build` line,
 * the probe, and what `variant` adds or removes.
 */
function project(variant: Variant): { app: AstroApp; log: string } {
  const app = makeAstroApp({ options: BROWSER_KEEP })
  apps.push(app)
  const log = path.join(app.root, 'probe.log')
  const fence = configText(app.settings).replace(/^ *build: \{ cssTarget: \[[^\]]*\] \},\n/m, '')
  const nave = variant.nave === false ? '' : `navePlugin(${BROWSER_KEEP})`
  const list = [`probe(${JSON.stringify(log)})`, variant.extra, nave].filter(Boolean).join(', ')
  let text = swap(fence, `navePlugin(${BROWSER_KEEP})`, list)
  text = swap(
    text,
    'import { navePlugin }',
    "import { probe } from './probe.mjs'\nimport { navePlugin }",
  )
  text = swap(text, 'export default', `${variant.declaration ?? ''}export default`)
  if (variant.vite !== undefined)
    text = swap(text, '  vite: {\n', `  vite: {\n    ${variant.vite},\n`)
  writeFileSync(path.join(app.root, 'probe.mjs'), PROBE)
  writeFileSync(path.join(app.root, 'astro.config.mjs'), text)
  return { app, log }
}

/**
 * What every `configResolved` call of the build saw.
 */
function recordsOf(log: string): ProbeLine[] {
  return readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as ProbeLine)
}

/**
 * The CSS the build wrote: the stylesheet files, and the whole text of each page.
 */
function cssOf(app: AstroApp): { all: string; files: string } {
  const dist = path.join(app.root, 'dist')
  const files = filesUnder(dist).filter((file) => /\.(?:css|html)$/.test(file))
  const read = (file: string): string => readFileSync(path.join(dist, file), 'utf8')
  return {
    files: files
      .filter((file) => file.endsWith('.css'))
      .map((file) => read(file))
      .join('\n'),
    all: files.map((file) => read(file)).join('\n'),
  }
}

/**
 * Builds the project in this process and reads the probe's records and the CSS.
 */
async function built(variant: Variant): Promise<Probed & { css: ReturnType<typeof cssOf> }> {
  const { app, log } = project(variant)
  const result = await buildAstro(app)
  expect(result.error).toBeUndefined()
  return { app, records: recordsOf(log), css: cssOf(app) }
}

/**
 * What a record says about each environment and the top level, with no hook's state in it.
 */
function resolvedTargets(records: readonly ProbeLine[]): unknown[] {
  return records.map((record) => [record.command, record.environments, record.top])
}

/**
 * The records of the `vite build` resolves only.
 */
const buildRecords = (records: readonly ProbeLine[]): ProbeLine[] =>
  records.filter((record) => record.command === 'build')

/**
 * The records of the dev server `astro build` runs for its content sync.
 */
const serveRecords = (records: readonly ProbeLine[]): ProbeLine[] =>
  records.filter((record) => record.command === 'serve')

describe('AC-vite-css-target-05 — Astro, which passes build.target esnext itself, is left alone', () => {
  it(
    'AC-vite-css-target-05: every environment of the build resolves the same targets with the plugin as without it, the sync server gets the floor, and every light-dark() is kept',
    async () => {
      const withPlugin = await built({})
      const without = await built({ nave: false })

      const firstBuild = withPlugin.records.find((record) => record.command === 'build')!
      const environments = Object.values(firstBuild.environments)
      expect(environments.length).toBeGreaterThan(1)
      for (const environment of environments) expect(environment.target).toBe('esnext')
      expect(resolvedTargets(buildRecords(withPlugin.records))).toEqual(
        resolvedTargets(buildRecords(without.records)),
      )

      // The server `astro build` runs for its content sync states no target, so the plugin fills
      // its CSS target with the floor and leaves Vite's own default `build.target` as it was.
      const [served] = serveRecords(withPlugin.records)
      const [servedWithout] = serveRecords(without.records)
      expect(served, 'control: the build reached the sync server').toBeDefined()
      expect(servedWithout).toBeDefined()
      expect(
        Object.keys(served!.environments).toSorted((left, right) => left.localeCompare(right)),
      ).toEqual(['astro', 'client', 'ssr'])
      for (const [name, environment] of Object.entries(served!.environments)) {
        expect(environment.cssTarget).toEqual(FLOOR)
        expect(environment.target).toEqual(servedWithout!.environments[name]!.target)
      }

      const kept = lightDarkCount(without.css.all)
      expect(kept, 'control: Astro keeps them with no plugin').toBeGreaterThan(0)
      expect(lightDarkCount(withPlugin.css.all)).toBe(kept)
    },
    SECOND,
  )

  it(
    'AC-vite-css-target-05: control, M3 (the guard on build.cssTarget alone) gives every environment the floor, which a guard that reads build.target does not',
    async () => {
      const plugin = await built({})
      const m3 = await built({ declaration: M3, extra: 'm3' })

      const firstBuild = m3.records.find((record) => record.command === 'build')!
      for (const environment of Object.values(firstBuild.environments)) {
        expect(environment.cssTarget).toEqual(FLOOR)
        expect(environment.target).toBe('esnext')
      }
      expect(resolvedTargets(m3.records)).not.toEqual(resolvedTargets(plugin.records))
      // Measured: the floor keeps every light-dark() that esnext keeps, so the count does not fall
      // under M3; what the floor changes in Astro's CSS is its prefixed duplicates.
      expect(m3.css.files).not.toBe(plugin.css.files)
    },
    SECOND,
  )
})

/**
 * Runs `astro build` from the project's root, as a command line does, at Astro's own log level.
 */
function astroCli(app: AstroApp): Promise<{ code: number | null; output: string }> {
  const bin = path.join(CORE_ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs')
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, 'build'], {
      cwd: app.root,
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    const streams = [child.stdout, child.stderr]
    for (const stream of streams)
      stream.on('data', (chunk: Buffer) => {
        output += chunk.toString()
      })
    child.once('error', reject)
    child.once('close', (code) => {
      resolve({ code, output: stripVTControlCharacters(output) })
    })
  })
}

const occurrences = (text: string, needle: string): number => text.split(needle).length - 1

/**
 * Whether this Node meets the `engines.node` floor (`>=X.Y.Z`) of the installed Astro, whose
 * command line refuses to run below it. The in-process rows above build on any Node; these spawn
 * that command line, so they run only where Astro itself supports the Node.
 */
function isNodeSupportedByAstro(): boolean {
  const manifest = JSON.parse(
    readFileSync(path.join(CORE_ROOT, 'node_modules', 'astro', 'package.json'), 'utf8'),
  ) as { engines: { node: string } }
  const floor = /^>=(\d+)\.(\d+)\.(\d+)$/.exec(manifest.engines.node)
  if (!floor) throw new Error(`Astro's engines.node is not a >= floor: ${manifest.engines.node}`)
  const running = process.versions.node.split('.').map(Number)
  const wanted = floor.slice(1).map(Number)
  const index = wanted.findIndex((part, at) => running[at] !== part)
  return index === -1 || running[index]! > wanted[index]!
}

describe.runIf(isNodeSupportedByAstro())(
  'AC-vite-css-target-27 (b) — the warning prints once per astro build, at Astro’s default log level',
  () => {
    it(
      'AC-vite-css-target-27: a stated cssTarget below the floor prints once although configResolved fired several times',
      async () => {
        const { app, log } = project({ vite: "build: { cssTarget: ['chrome124'] }" })
        const { code, output } = await astroCli(app)
        expect(code, output).toBe(0)
        expect(recordsOf(log).length, 'the once-guard is needed').toBeGreaterThanOrEqual(2)
        expect(occurrences(output, WARNING_OPENING)).toBe(1)
      },
      SECOND,
    )

    it(
      'AC-vite-css-target-27: control, a scratch plugin with no once-guard prints once per configResolved call',
      async () => {
        const { app, log } = project({
          declaration: UNGUARDED,
          extra: 'unguarded',
          vite: "build: { cssTarget: ['chrome124'] }",
        })
        const { code, output } = await astroCli(app)
        expect(code, output).toBe(0)
        const calls = recordsOf(log).length
        expect(calls).toBeGreaterThanOrEqual(2)
        expect(occurrences(output, `${WARNING_OPENING} scratch`)).toBe(calls)
      },
      SECOND,
    )

    it(
      'AC-vite-css-target-27: residual, recorded and not promised: with logLevel error stated the warning prints 0 times',
      async () => {
        // A project that silences warnings sees none. A change to this is a decision, not a fix.
        const { app } = project({
          vite: "logLevel: 'error',\n    build: { cssTarget: ['chrome124'] }",
        })
        const { code, output } = await astroCli(app)
        expect(code, output).toBe(0)
        expect(occurrences(output, WARNING_OPENING)).toBe(0)
      },
      SECOND,
    )
  },
)
