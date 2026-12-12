/**
 * AC-vite-css-target-08, -10 (Tier A), -11 and -12: under `css.transformer: 'lightningcss'` with
 * neither floor key set, the plugin's two keys keep `light-dark()` in build and in dev, and the
 * directive behaves as it does under the default transformer, on both Vites.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import { navePlugin } from '../src/vite.ts'
import { occurrences, orderProject } from './helpers/order-warning-vite.ts'
import { buildOutputs, devCss, makeApp, startDev, stopDev } from './helpers/vite-app.ts'
import {
  bareConfig,
  FLOOR,
  FLOOR_APIS,
  FLOOR_LC,
  type FloorApi,
  lightDarkCount,
  OLD,
  OLD_LC,
  refConfig,
  runViteCli,
  TOKENS_APP,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000
const LEGS = Object.entries(FLOOR_APIS)

/**
 * The text of a config's keys that state a target in both spellings, under Lightning CSS.
 */
function statedKeys(
  cssTarget: readonly string[],
  targets: Readonly<Record<string, number>>,
): string {
  return `
  build: { cssTarget: ${JSON.stringify(cssTarget)} },
  css: { transformer: 'lightningcss', lightningcss: { targets: ${JSON.stringify(targets)} } },`
}

const NEITHER = "\n  css: { transformer: 'lightningcss' },"
const NEITHER_DEFAULT_TRANSFORMER = '\n'
const OLD_KEYS = statedKeys(OLD, OLD_LC)
const FLOOR_KEYS = statedKeys(FLOOR, FLOOR_LC)

/**
 * The CSS every module of a dev server served for the tokens app, joined.
 */
async function devText(config: Parameters<typeof startDev>[0], api: FloorApi): Promise<string> {
  const server = await startDev(config, api)
  try {
    return Object.values(await devCss(server, '/src/main.js')).join('\n')
  } finally {
    await stopDev(server)
  }
}

describe.each(LEGS)('AC-vite-css-target-08 on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp(TOKENS_APP)
  })
  afterAll(() => {
    app.dispose()
  })

  it(
    'AC-vite-css-target-08: the plugin alone keeps as many light-dark() in build and in dev as both keys stated by hand',
    async () => {
      const reference = await buildOutputs(refConfig(app.root, 'lightningcss'), api)
      const kept = lightDarkCount(reference.css)
      const keptDev = lightDarkCount(await devText(refConfig(app.root, 'lightningcss'), api))
      expect(kept, 'KEPT guard').toBeGreaterThan(0)
      expect(keptDev, 'dev KEPT guard').toBeGreaterThan(0)

      const config = bareConfig(app.root, 'lightningcss', [navePlugin({ atomic: 'all' })])
      const plugin = await buildOutputs(config, api)
      const built = lightDarkCount(plugin.css)
      const served = lightDarkCount(await devText(config, api))

      expect(built).toBe(kept)
      expect(served).toBe(keptDev)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-08: control, no plugin with only build.cssTarget stated keeps 0 in build and 0 in dev',
    async () => {
      const config = bareConfig(app.root, 'lightningcss', [], { build: { cssTarget: FLOOR } })

      const built = await buildOutputs(config, api)

      expect(lightDarkCount(built.css)).toBe(0)
      expect(lightDarkCount(await devText(config, api))).toBe(0)
    },
    TIMEOUT,
  )
})

const DIRECTIVE_AFTER_NESTING = '.a { &:hover { color: red; } display: grid; @nave block; }\n'
const STATED_OLD = { build: { cssTarget: OLD }, css: { lightningcss: { targets: OLD_LC } } }
const NESTED_APP = {
  'index.html': TOKENS_APP['index.html']!,
  'src/main.js': "import './app.css'\n",
  'src/app.css': DIRECTIVE_AFTER_NESTING,
}

/**
 * The built text of the nested-directive rule with whitespace removed, so the order of its
 * declarations reads the same whichever way the minifier spaces them.
 */
async function builtRule(
  app: ScratchApp,
  api: FloorApi,
  transformer: 'lightningcss' | 'postcss',
  extra: Parameters<typeof bareConfig>[3] = {},
): Promise<string> {
  const built = await buildOutputs(bareConfig(app.root, transformer, [navePlugin()], extra), api)
  return built.css.replaceAll(/\s+/g, '')
}

/**
 * Whether `css` holds `display:block` written after `display:grid`.
 */
function isBlockAfterGrid(css: string): boolean {
  const grid = css.indexOf('display:grid')
  return grid !== -1 && css.includes('display:block', grid)
}

describe.each(LEGS)('AC-vite-css-target-10 (Tier A) on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp(NESTED_APP)
  })
  afterAll(() => {
    app.dispose()
  })

  it(
    'AC-vite-css-target-10: with neither key set the nested block is kept and display: block is written after display: grid',
    async () => {
      const css = await builtRule(app, api, 'lightningcss')
      const lowered = await builtRule(app, api, 'lightningcss', STATED_OLD)

      expect(css).toContain('&:hover{color:red}')
      expect(isBlockAfterGrid(css)).toBe(true)
      expect(css).not.toBe(lowered)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-10: parity, the default transformer writes display: block after display: grid too',
    async () => {
      expect(isBlockAfterGrid(await builtRule(app, api, 'postcss'))).toBe(true)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-10: control, with OLD and OLD_LC stated the rule is flattened and holds no display: block',
    async () => {
      const lowered = await builtRule(app, api, 'lightningcss', STATED_OLD)

      expect(lowered).toContain('display:grid')
      expect(lowered).not.toContain('display:block')
    },
    TIMEOUT,
  )
})

const apps: ScratchApp[] = []
afterEach(() => {
  for (const app of apps) app.dispose()
  apps.length = 0
})

/**
 * Builds `css` as `a.css` from a config file on `api`'s command line, with the config's `keys`.
 */
async function cliBuild(
  api: FloorApi,
  css: string,
  keys: string,
): Promise<{ code: number | null; output: string }> {
  const app = orderProject({ sheets: { 'src/a.css': css }, keys })
  apps.push(app)
  return runViteCli(app, api)
}

const FOCUS_AFTER_DIRECTIVE = '.f3 { @nave focusRing; &:focus { outline: none } }\n'
const FOCUS_ORDER = 'the &:focus block comes after'

describe.each(LEGS)('AC-vite-css-target-11 on Vite %s', (_name, api) => {
  it(
    'AC-vite-css-target-11: with neither key set the order warning for rule content after a directive prints once',
    async () => {
      const run = await cliBuild(api, FOCUS_AFTER_DIRECTIVE, NEITHER)

      expect(run.code, run.output).toBe(0)
      expect(occurrences(run.output, '@nave: ')).toBe(1)
      expect(run.output).toContain(FOCUS_ORDER)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-11: parity, the default transformer prints the same warning once',
    async () => {
      const run = await cliBuild(api, FOCUS_AFTER_DIRECTIVE, NEITHER_DEFAULT_TRANSFORMER)

      expect(run.code, run.output).toBe(0)
      expect(occurrences(run.output, '@nave: ')).toBe(1)
      expect(run.output).toContain(FOCUS_ORDER)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-11: control, OLD and OLD_LC stated print 0 and FLOOR and FLOOR_LC stated print 1',
    async () => {
      const old = await cliBuild(api, FOCUS_AFTER_DIRECTIVE, OLD_KEYS)
      const floor = await cliBuild(api, FOCUS_AFTER_DIRECTIVE, FLOOR_KEYS)

      expect(old.code, old.output).toBe(0)
      expect(occurrences(old.output, '@nave: ')).toBe(0)
      expect(floor.code, floor.output).toBe(0)
      expect(occurrences(floor.output, '@nave: ')).toBe(1)
    },
    TIMEOUT,
  )
})

const DIRECTIVE_IN_GROUP_RULE = '.g { @media (min-width: 600px) { @nave flex; } }\n'
const WORKAROUND = '& { @nave'

describe.each(LEGS)('AC-vite-css-target-12 on Vite %s', (_name, api) => {
  it(
    'AC-vite-css-target-12: with neither key set the build fails naming the & { @nave ...; } workaround',
    async () => {
      const run = await cliBuild(api, DIRECTIVE_IN_GROUP_RULE, NEITHER)

      expect(run.code).not.toBe(0)
      expect(run.output).toContain(WORKAROUND)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-12: parity, the default transformer names the workaround',
    async () => {
      const run = await cliBuild(api, DIRECTIVE_IN_GROUP_RULE, NEITHER_DEFAULT_TRANSFORMER)

      expect(run.code).not.toBe(0)
      expect(run.output).toContain(WORKAROUND)
    },
    TIMEOUT,
  )

  it(
    'AC-vite-css-target-12: control, OLD and OLD_LC stated still fail and print no workaround',
    async () => {
      const run = await cliBuild(api, DIRECTIVE_IN_GROUP_RULE, OLD_KEYS)

      expect(run.code).not.toBe(0)
      expect(run.output).not.toContain(WORKAROUND)
    },
    TIMEOUT,
  )
})
