/**
 * AC-vite-css-target-30 and AC-vite-css-target-31: the warning names the config path of each key
 * below the floor (and reads `css.lightningcss.targets` only under Lightning CSS), and it has no
 * silencer: the options type keeps its keys and every pointer the message prints resolves inside
 * the packed install.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import { navePlugin } from '../src/vite.ts'
import { packCoreTarball } from './helpers/pack-core.ts'
import { makeApp } from './helpers/vite-app.ts'
import { expectedWarning, recordingLogger, WARNING_OPENING } from './helpers/vite-floor-warning.ts'
import {
  bareConfig,
  FLOOR,
  FLOOR_APIS,
  FLOOR_LC,
  type FloorApi,
  TOKENS_APP,
  type TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000
const LEGS = Object.entries(FLOOR_APIS)
const BELOW = ['chrome124', 'edge124', 'firefox127', 'safari17', 'ios17']
const LOW_LC = { chrome: 124 << 16 }
const SSR_INPUT = {
  rolldownOptions: { input: 'src/entry-server.js' },
  outDir: 'dist-ssr',
  write: false,
}

interface Row {
  readonly label: string
  readonly transformer: (typeof TRANSFORMERS)[number]
  readonly build?: Record<string, unknown>
  readonly client?: unknown
  readonly ssr?: unknown
  readonly targets?: Record<string, number>
  /**
   * The paths the message names, in order; none when no warning is expected.
   */
  readonly named: readonly string[]
}

const ROWS: readonly Row[] = [
  ...(['postcss', 'lightningcss'] as const).flatMap((transformer) => [
    {
      label: `${transformer}: top-level build.cssTarget low`,
      transformer,
      build: { cssTarget: BELOW },
      named: ['build.cssTarget'],
    },
    {
      label: `${transformer}: only environments.ssr.build.cssTarget low`,
      transformer,
      ssr: BELOW,
      named: ['environments.ssr.build.cssTarget'],
    },
    {
      label: `${transformer}: environments.client at the floor, only ssr low`,
      transformer,
      client: FLOOR,
      ssr: BELOW,
      named: ['environments.ssr.build.cssTarget'],
    },
    {
      label: `${transformer}: build.target es2024, build.cssTarget unset`,
      transformer,
      build: { target: 'es2024' },
      named: ['build.target'],
    },
  ]),
  {
    label: 'lightningcss: css.lightningcss.targets low, build.cssTarget at the floor',
    transformer: 'lightningcss',
    build: { cssTarget: FLOOR },
    targets: LOW_LC,
    named: ['css.lightningcss.targets'],
  },
  {
    label: 'lightningcss: both low, in one message',
    transformer: 'lightningcss',
    build: { cssTarget: BELOW },
    targets: LOW_LC,
    named: ['build.cssTarget', 'css.lightningcss.targets'],
  },
  {
    label: 'postcss: css.lightningcss.targets low is unread, build.cssTarget at the floor',
    transformer: 'postcss',
    build: { cssTarget: FLOOR },
    targets: LOW_LC,
    named: [],
  },
  {
    label: 'lightningcss: control, both at the floor',
    transformer: 'lightningcss',
    build: { cssTarget: FLOOR },
    targets: FLOOR_LC,
    named: [],
  },
]

/**
 * Builds the two-environment project `row` describes and answers the floor warnings Vite's
 * logger was handed.
 */
async function warningsOf(app: ScratchApp, api: FloorApi, row: Row): Promise<string[]> {
  const { logger, warnings } = recordingLogger()
  const definedOnly = (value: unknown): { build: { cssTarget: unknown } } | undefined =>
    value === undefined ? undefined : { build: { cssTarget: value } }
  const config = bareConfig(app.root, row.transformer, [navePlugin()], {
    build: row.build,
    css: row.targets === undefined ? undefined : { lightningcss: { targets: row.targets } },
    customLogger: logger,
    environments: {
      ...(row.client !== undefined && { client: definedOnly(row.client) }),
      ssr: { build: { ...SSR_INPUT, ...(row.ssr !== undefined && { cssTarget: row.ssr }) } },
    },
    builder: {},
    logLevel: 'warn',
  } as never)
  const builder = await api.createBuilder(config)
  await builder.buildApp()
  return warnings.filter((each) => each.startsWith(WARNING_OPENING))
}

describe.each(LEGS)('AC-vite-css-target-30 on Vite %s', (_name, api) => {
  let app: ScratchApp
  beforeAll(() => {
    app = makeApp({ ...TOKENS_APP, 'src/entry-server.js': 'export const server = 1\n' })
  })
  afterAll(() => {
    app.dispose()
  })

  it(
    'AC-vite-css-target-30: guard, the project builds both environments',
    async () => {
      const built: string[] = []
      const probe = {
        name: 'probe-environments',
        buildStart(this: { environment: { name: string } }) {
          built.push(this.environment.name)
        },
      }
      const config = bareConfig(app.root, 'postcss', [probe], {
        environments: { ssr: { build: SSR_INPUT } },
        builder: {},
      })
      const builder = await api.createBuilder(config)
      await builder.buildApp()

      expect(built.toSorted((left, right) => left.localeCompare(right))).toEqual(['client', 'ssr'])
    },
    TIMEOUT,
  )

  it.each(ROWS)(
    'AC-vite-css-target-30: $label',
    async (row) => {
      const warned = await warningsOf(app, api, row)

      expect(warned).toEqual(row.named.length === 0 ? [] : [expectedWarning(row.named)])
    },
    TIMEOUT,
  )
})

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(CORE_ROOT, 'dist')

/**
 * The keys at `613b2a7b` of `NaveViteOptions` and of the `UsedAtomOptions` it extends, sorted, plus
 * `uncheckedLayerOrder`, which governs the layer order check and not this warning.
 */
const KEYS_AT_613B2A7B = [
  'atomic',
  'cxModules',
  'extend',
  'keep',
  'keepFor',
  'onUnknown',
  'uncheckedLayerOrder',
]

/**
 * The property names of every declaration of the interface `name` in `declarations`, each once.
 */
function interfaceKeys(declarations: string, name: string): string[] {
  const bodies = declarations.matchAll(
    new RegExp(String.raw`interface ${name}\b[^{]*\{([\s\S]*?)\n\}`, 'g'),
  )
  const keys = bodies.flatMap((body) =>
    body[1]!.matchAll(/^ {4}(?:readonly )?(\w+)\??:/gm).map((match) => match[1]!),
  )
  return [...new Set(keys)]
}

/**
 * Every key of the plugin's options type, read from the built declarations, sorted.
 */
function optionKeys(extraDeclaration = ''): string[] {
  const declarations = readdirSync(DIST)
    .filter((file) => file.endsWith('.d.ts'))
    .map((file) => readFileSync(path.join(DIST, file), 'utf8'))
    .join('\n')
  const text = `${extraDeclaration}\n${declarations}`
  const keys = [
    ...interfaceKeys(text, 'NaveViteOptions'),
    ...interfaceKeys(text, 'UsedAtomOptions'),
  ]
  return keys.toSorted((left, right) => left.localeCompare(right))
}

describe('AC-vite-css-target-31', () => {
  it('AC-vite-css-target-31: the options type has the keys it had at 613b2a7b, so no warn, silent, floor or ignore option exists', () => {
    expect(optionKeys()).toEqual(KEYS_AT_613B2A7B)
  })

  it('AC-vite-css-target-31: control, a scratch declaration with one added key reds the comparison', () => {
    const scratch = 'interface UsedAtomOptions {\n    warn?: boolean;\n}\n'

    expect(optionKeys(scratch)).not.toEqual(KEYS_AT_613B2A7B)
  })

  it('AC-vite-css-target-31: every file and heading the message names exists in the packed tarball', () => {
    const message = expectedWarning(['build.cssTarget'])
    const file = /node_modules\/@navecss\/core\/([\w.-]+\.md)/.exec(message)?.[1]
    const heading = /See "([^"]+)" in/.exec(message)?.[1]
    const tarball = packCoreTarball()

    expect(file).toBeDefined()
    expect(heading).toBeDefined()
    expect(tarball.files).toContain(`package/${file}`)
    expect(tarball.read(`package/${file}`).split('\n')).toContain(`### ${heading}`)
  })

  it('AC-vite-css-target-31: the message states no light-dark() claim as certain', () => {
    const message = expectedWarning(['build.cssTarget'])

    expect(message).toContain('can rewrite light-dark()')
    expect(message).not.toMatch(/\b(?:does|will) rewrite|\brewrites light-dark/)
  })
})
