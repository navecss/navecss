/**
 * The layer order check at the level of a whole build: the one warning for a format the check
 * cannot read, the condition clause of a stop, and `experimental.inlineCss`, which turns the check
 * off.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'
import type { BuildSpec, KeyShape, RouteSpec } from './helpers/layer-order-next.ts'
import type { Project } from './helpers/project.ts'
import type { Variant } from './layer-order-next-variant.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { nextInversion, nextUnreadableManifest } from '../src/layer-order-texts.ts'
import { checkLayerOrder } from '../src/layer-order.ts'
import { writeBuildCss } from './helpers/build-output.ts'
import {
  FONTS_URL,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OPTIONS,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  runOrderCheck,
  SHAPES,
  SILENT,
  writeBuildFile,
  writeManifest,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { builtOf } from './helpers/layer-order-strict-synth-builds.ts'
import { pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'
import { settle } from './helpers/wrapper-config.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()
registerParity()

afterAll(removeVariants)

const ONE_PROBLEM = 'Nave stopped the build: 1 problem, listed above.'
const BUILD_LEVEL = /the layer order could not be read for Next\.js (\S+):/u
const PER_REASON_FIXES = [
  "the first import of each one's root layout",
  "the first import of each route's root layout",
  '<link rel="stylesheet"',
  'Run next build again',
]
const FONTS = FONTS_URL
const EXTERNAL_FILE = 'static/chunks/external.css'

/**
 * A manifest of the doctored copy: every route's entries emptied, or renamed.
 */
type Doctoring = 'emptied' | 'renamed'

function doctoredEntries(shape: KeyShape, how: Doctoring, route: RouteSpec): unknown {
  if (how === 'emptied') return {}
  return Object.fromEntries(
    Object.entries(route.entries).map(([entry, files]) => [
      shape === 'webpack' ? `/not/the/project/${entry}` : `[project]/renamed/${entry}`,
      files.map((file) => ({ path: file, inlined: false })),
    ]),
  )
}

async function doctor(spec: BuildSpec, how: Doctoring): Promise<Project> {
  const project = await nextBuild(spec)
  for (const route of spec.routes) {
    writeManifest(project, spec, route, doctoredEntries(spec.shape, how, route))
  }
  return project
}

const twoGood = (): RouteSpec[] => [goodRoute('one'), goodRoute('two')]

describe('AC-layer-order-guard-28: format drift prints one build-level warning', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    const routes = twoGood

    it('AC-layer-order-guard-28: control, the real build prints nothing from the check', async () => {
      const project = await nextBuild({ shape, routes: routes() })

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })

    it.each([
      ['emptied', '16.2.0', [], 'one warning'],
      ['renamed', '16.5.1', ['one', 'two'], 'the warning that names each page’s file, then one'],
    ] as const)(
      'AC-layer-order-guard-28: entries %s on %s give, with %j named as unread, exactly %s with the version of next the project resolves',
      async (how, version, unread, _printed) => {
        const project = await doctor({ shape, routes: routes(), version }, how)
        const printed = await runOrderCheck(project)
        const files = unread.map((dir) => `server/app/${dir}/page_client-reference-manifest.js`)

        expect(printed.error).toBeUndefined()
        expect(printed.errors).toEqual([])
        expect(printed.warnings.slice(0, -1)).toEqual(
          files.length === 0 ? [] : [nextUnreadableManifest(files, '.next', version)],
        )
        const warning = printed.warnings.at(-1) ?? ''
        expect(BUILD_LEVEL.exec(warning)?.[1]).toBe(version)
        expect(warning.split(version)).toHaveLength(2)
        expect(warning).not.toMatch(/\/one|\/two|App Router routes?:/u)
        expect(warning).toMatch(
          /Until a release of @navecss\/prune reads this version, nothing checks the order/u,
        )
        for (const fix of PER_REASON_FIXES) expect(warning).not.toContain(fix)
      },
    )

    it('AC-layer-order-guard-28: the version is the one the project resolves, not a fixed one', async () => {
      const first = await runOrderCheck(
        await doctor({ shape, routes: routes(), version: '17.0.1' }, 'emptied'),
      )
      const second = await runOrderCheck(
        await doctor({ shape, routes: routes(), version: '15.9.9' }, 'emptied'),
      )

      expect(BUILD_LEVEL.exec(first.warnings[0] ?? '')?.[1]).toBe('17.0.1')
      expect(BUILD_LEVEL.exec(second.warnings[0] ?? '')?.[1]).toBe('15.9.9')
    })

    it('AC-layer-order-guard-28: control, an app with no Nave CSS in the build prints nothing even with every manifest emptied', async () => {
      const project = await doctor({ shape, routes: routes() }, 'emptied')
      writeBuildCss(project, '.plain {\n  color: blue;\n}\n')

      expect(checkLayerOrder(project.dir, '.next')).toEqual({ stops: [], warnings: [] })
    })

    it('AC-layer-order-guard-28: control, the one-route external @import app prints the external warning and not this one', async () => {
      const project = await nextBuild({
        shape,
        routes: [routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE])],
        sheets: {
          [EXTERNAL_FILE]: `@import url('${FONTS}');\n@layer overrides {\n  .x {\n    color: red;\n  }\n}\n`,
        },
      })
      const printed = await runOrderCheck(project)

      expect(printed.error).toBeUndefined()
      expect(printed.warnings).toHaveLength(1)
      expect(printed.warnings[0]).toContain(`/shop (${FONTS})`)
      expect(printed.warnings[0]).not.toMatch(BUILD_LEVEL)
    })

    it('AC-layer-order-guard-28: control, a mixed app (one route registering all seven, one registering none) prints nothing', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('one'), routeListing('two', [PLAIN_FILE])],
      })

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })

    it('AC-layer-order-guard-28: control, one route read emptied and the other whole prints nothing', async () => {
      const spec: BuildSpec = { shape, routes: routes() }
      const project = await nextBuild(spec)
      writeManifest(project, spec, routes()[1]!, {})

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })

    it('AC-layer-order-guard-28: control, a build with no App Router route prints nothing', async () => {
      const files = { 'pages/index.tsx': pageCalling("'flex'") }
      const project = await builtOf({ files, routes: [], shape })

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })
  })
})

describe('AC-layer-order-guard-28: the version when no next resolves', () => {
  it('AC-layer-order-guard-28: the warning still prints once', async () => {
    const project = await doctor(
      { shape: 'turbopack', routes: [goodRoute('one')], version: false },
      'emptied',
    )
    const printed = await runOrderCheck(project)

    expect(printed.warnings).toHaveLength(1)
    expect(printed.warnings[0]).toMatch(BUILD_LEVEL)
  })
})

describe('AC-layer-order-guard-28: F-silent and F-routes red the row', () => {
  it('AC-layer-order-guard-28: F-silent (no build-level warning) prints nothing on the doctored build', async () => {
    const mutant = await loadVariant({
      'layer-order': [
        ['if (isUnread) warnings.push(nextUnreadableVersion(version))', 'void isUnread'],
      ],
    })
    const project = await doctor({ shape: 'turbopack', routes: [goodRoute('one')] }, 'emptied')
    const printed = await runOrderCheck(project, {}, mutant.checkBuild)

    expect(printed.warnings).toEqual([])
  })

  it('AC-layer-order-guard-28: F-routes (a build-level warning that lists routes) names a route', async () => {
    const mutant = await loadVariant({
      'layer-order': [
        [
          'if (isUnread) warnings.push(nextUnreadableVersion(version))',
          "if (isUnread) warnings.push(`${nextUnreadableVersion(version)} Routes: ${routes.map((route) => route.route).join(', ')}`)",
        ],
      ],
    })
    const project = await doctor({ shape: 'turbopack', routes: [goodRoute('one')] }, 'emptied')
    const printed = await runOrderCheck(project, {}, mutant.checkBuild)

    expect(printed.warnings).toHaveLength(1)
    expect(printed.warnings[0]).toContain('/one')
  })
})

/**
 * The rows of AC-layer-order-guard-40 that a Next.js route can carry: the offender's text, and the
 * conditions the stop prints for it as written.
 */
const ROWS: readonly {
  readonly conditions: string[]
  readonly css: string
  readonly row: string
}[] = [
  {
    row: 'a',
    css: '@media (min-width: 600px) { @layer overrides {} }',
    conditions: ['@media (min-width: 600px)'],
  },
  {
    row: 'b',
    css: '@supports (display: grid) { @layer overrides {} }',
    conditions: ['@supports (display: grid)'],
  },
  {
    row: 'c',
    css: '@container (min-width: 0px) { @layer overrides {} }',
    conditions: ['@container (min-width: 0px)'],
  },
  {
    row: 'e',
    css: '@media screen { @supports (display: grid) { @layer overrides {} } }',
    conditions: ['@media screen', '@supports (display: grid)'],
  },
  { row: 'f', css: '@layer overrides {}', conditions: [] },
  { row: 'g', css: '.a { @layer overrides {} }', conditions: [] },
  { row: 'h', css: '@import url(x.css) layer(overrides) print;', conditions: ['print'] },
]

const OFFENDER = 'static/chunks/offender.css'
const SLOTS = { route: '/shop', stylesheet: OFFENDER, layer: 'overrides', layout: 'app/layout' }
const CONDITIONAL = ROWS.filter((candidate) => candidate.conditions.length > 0)
const UNCONDITIONAL = ROWS.filter((candidate) => candidate.conditions.length === 0)

async function stopFor(shape: KeyShape, css: string): Promise<string> {
  const project = await nextBuild({
    shape,
    routes: [goodRoute(), routeListing('shop', [OFFENDER, LAYERS_FILE])],
    sheets: { [OFFENDER]: css },
  })
  const printed = await runOrderCheck(project)
  expect(printed.error?.message).toBe(ONE_PROBLEM)
  expect(printed.errors).toHaveLength(1)
  return printed.errors[0] ?? ''
}

describe('AC-layer-order-guard-40: the stop prints the condition clause only when one is present', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it.each(CONDITIONAL)(
      'AC-layer-order-guard-40: row $row prints the clause with the condition as written',
      async ({ css, conditions }) => {
        const text = await stopFor(shape, css)

        expect(text).toBe(nextInversion({ ...SLOTS, conditions }))
        expect(text).toContain(`registered under ${conditions.join(' and ')}`)
      },
    )

    it.each(UNCONDITIONAL)(
      'AC-layer-order-guard-40: row $row prints no clause and equals the message built without one',
      async ({ css }) => {
        const text = await stopFor(shape, css)

        expect(text).toBe(nextInversion({ ...SLOTS, conditions: [] }))
        expect(text).not.toContain('registered under')
      },
    )

    it('AC-layer-order-guard-40: row e prints the outermost condition first', async () => {
      const text = await stopFor(shape, ROWS.find((row) => row.row === 'e')!.css)

      expect(text.indexOf('@media screen')).toBeGreaterThan(-1)
      expect(text.indexOf('@media screen')).toBeLessThan(text.indexOf('@supports (display: grid)'))
    })

    it('AC-layer-order-guard-40: row d, a link with a media value, has no manifest form, so only the text of its condition is read', () => {
      const text = nextInversion({
        route: '/shop',
        stylesheet: OFFENDER,
        layer: 'overrides',
        layout: 'app/layout',
        conditions: ['print'],
      })

      expect(text).toContain('registered under print')
    })
  })
})

/**
 * The first message that stops the build, as the scratch copy prints it, for a route whose first
 * stylesheet is `css`.
 */
async function stopsFor(mutant: Variant, css: string): Promise<string> {
  const project = await nextBuild({
    shape: 'turbopack',
    routes: [goodRoute(), routeListing('shop', [OFFENDER, LAYERS_FILE])],
    sheets: { [OFFENDER]: css },
  })
  return mutant.checkLayerOrder(project.dir, '.next').stops[0] ?? ''
}

describe('AC-layer-order-guard-40: M-always and M-never on the rows the build reads', () => {
  it.each(UNCONDITIONAL)(
    'AC-layer-order-guard-40: M-always (a clause on every inversion) reds row $row',
    async ({ css }) => {
      const mutant = await loadVariant({
        'layer-order-texts': [
          ["if (conditions.length === 0) return ''", "if (conditions.length === -1) return ''"],
        ],
      })
      const text = await stopsFor(mutant, css)

      expect(text).toContain('registered under')
      expect(text).not.toBe(nextInversion({ ...SLOTS, conditions: [] }))
    },
  )

  it.each(CONDITIONAL)(
    'AC-layer-order-guard-40: M-never (no clause on any inversion) reds row $row',
    async ({ css, conditions }) => {
      const mutant = await loadVariant({
        'layer-order-texts': [
          ["if (conditions.length === 0) return ''", "if (conditions.length >= 0) return ''"],
        ],
      })
      const text = await stopsFor(mutant, css)

      expect(text).not.toContain('registered under')
      expect(text).not.toBe(nextInversion({ ...SLOTS, conditions }))
    },
  )
})

type Hook = (metadata: { distDir: string; projectDir: string }) => Promise<void>

/**
 * The hook `withNave(config)` installs.
 */
async function hookOf(config: object): Promise<Hook> {
  const resolved = (await settle(withNave(config, OPTIONS))) as unknown as {
    compiler?: { runAfterProductionCompile?: Hook }
  }
  const hook = resolved.compiler?.runAfterProductionCompile
  expect(typeof hook).toBe('function')
  return hook!
}

const invertedRoutes = (): RouteSpec[] => [
  goodRoute(),
  routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
]

/**
 * Runs the wrapped config's hook on the project and returns what it threw and printed.
 */
async function runWrapped(project: Project, config: object): Promise<Printed> {
  const hook = await hookOf(config)
  return await runOrderCheck(project, {}, async (metadata) => {
    await hook(metadata)
  })
}

describe('AC-layer-order-guard-36: with experimental.inlineCss the order check does not run', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    let saved: string | undefined

    beforeEach(() => {
      saved = process.env[HANDOFF_VARIABLE]
    })

    afterEach(() => {
      if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
      else process.env[HANDOFF_VARIABLE] = saved
    })

    const inverted = invertedRoutes

    it('AC-layer-order-guard-36: control, the same inverted build without the option stops', async () => {
      const project = await nextBuild({ shape, routes: inverted() })
      const printed = await runWrapped(project, {})

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors[0]).toContain('/shop')
    })

    it('AC-layer-order-guard-36: control, inlineCss set to false still stops', async () => {
      const project = await nextBuild({ shape, routes: inverted() })
      const printed = await runWrapped(project, { experimental: { inlineCss: false } })

      expect(printed.error?.message).toBe(ONE_PROBLEM)
    })

    it('AC-layer-order-guard-36: with the option the inverted build does not stop and prints nothing from the check', async () => {
      const project = await nextBuild({ shape, routes: inverted() })
      const printed = await runWrapped(project, { experimental: { inlineCss: true } })

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-36: with the option a build whose lists cannot be read prints no build-level warning', async () => {
      const project = await doctor({ shape, routes: [goodRoute('one')] }, 'emptied')
      const printed = await runWrapped(project, { experimental: { inlineCss: true } })

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-36: with the option the build is still checked for the other problems', async () => {
      const project = await nextBuild({ shape, routes: inverted() })
      writeBuildFile(
        project,
        'static/css/stray.css',
        '@layer atomic {\n  .nave-block {\n    display: block;\n  }\n}\n',
      )
      const printed = await runWrapped(project, { experimental: { inlineCss: true } })

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(printed.errors).toHaveLength(1)
      expect(printed.errors[0]).toContain('block')
      expect(printed.errors[0]).not.toContain('are out of Nave')
    })

    it('AC-layer-order-guard-36: F-inline (a hook that reads the manifests under inlineCss) stops the build the real hook lets pass', async () => {
      const mutant = await loadVariant({
        hook: [
          [
            "if (isInlineCss && value === 'warn') return { stops: [], warnings: [] }",
            "if (isInlineCss && value === 'warn') return checkLayerOrder(dir, distDir)",
          ],
        ],
      })
      const project = await nextBuild({ shape, routes: inverted() })
      const printed = await runOrderCheck(project, { isInlineCss: true }, mutant.checkBuild)
      const real = await runOrderCheck(project, { isInlineCss: true })

      expect(printed.error?.message).toBe(ONE_PROBLEM)
      expect(real).toEqual(SILENT)
    })
  })
})
