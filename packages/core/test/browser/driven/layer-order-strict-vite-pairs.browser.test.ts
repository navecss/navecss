/**
 * AC-layer-order-strict-23 (the option and `onUnknown` decide separately, and the `@nave` order
 * warning stays a warning under every pair), run as real `vite build` commands on both Vites with
 * the default transformer, and AC-layer-order-strict-25 (the option changes nothing in the Vite
 * dev server): a real server on a port, the page requested, and everything the process printed
 * while it ran kept.
 */
/* eslint-disable vitest/no-conditional-expect, unicorn/consistent-boolean-name -- each pair asserts what that pair decides */
import { describe, expect, it } from 'vitest'

import type { PageApp } from '../../helpers/layer-order-vite.ts'

import { viteSomeLayers, viteSomeLayersError } from '../../../src/vite-layer-order-messages.ts'
import { navePlugin } from '../../../src/vite.ts'
import { countIn, runCli } from '../../helpers/layer-order-strict-vite-cli.ts'
import { bad, somePages } from '../../helpers/layer-order-vite-pages.ts'
import { makePageApp, MINIFIED } from '../../helpers/layer-order-vite.ts'
import { warningTextsOf } from '../../helpers/order-warning-vite.ts'
import { stopDev, VITE_APIS } from '../../helpers/vite-app.ts'
import { devConfig, listenDev, warningLogger } from '../../helpers/vite-browser.ts'

const PAGE = 'index.html'
const ORDER_RULE = '.c { @nave hideDesktopUp flex; }\n'
const UNKNOWN_RULE = '.q { @nave notAnAtomAtAll; }\n'
const [ORDER_WARNING] = warningTextsOf(ORDER_RULE) as [string]

/**
 * AC-46 row a's page with a stylesheet holding a `@nave` directive that prints the order warning,
 * and, for `withUnknown`, a second holding a `@nave` naming an atom that does not exist.
 */
function appOf(withUnknown: boolean): PageApp {
  const row = somePages.a()
  const imports = `import './order.css'\n${withUnknown ? "import './unknown.css'\n" : ''}`
  return {
    ...row,
    files: {
      ...row.files,
      'src/main.ts': `${imports}${row.files['src/main.ts']!}`,
      'src/order.css': ORDER_RULE,
      ...(withUnknown && { 'src/unknown.css': UNKNOWN_RULE }),
    },
  }
}

const ON_UNKNOWN = ['error', 'warn', 'ignore'] as const
const OPTIONS = ['absent', 'warn', 'error'] as const

/**
 * The argument of `navePlugin(...)`, as text.
 */
const argumentOf = (onUnknown: string, option: string): string =>
  `{ onUnknown: '${onUnknown}'${option === 'absent' ? '' : `, uncheckedLayerOrder: '${option}'`} }`

const COMBOS_DEFAULT_TRANSFORMER = MINIFIED.filter((combo) => combo.transformer === 'postcss')

describe.each(COMBOS_DEFAULT_TRANSFORMER)(
  'AC-layer-order-strict-23: nine pairs of onUnknown and the option ($vite)',
  (combo) => {
    const pairs = ON_UNKNOWN.flatMap((onUnknown) =>
      OPTIONS.map((option) => ({ onUnknown, option })),
    )

    it.each(pairs)(
      'AC-layer-order-strict-23: app P, onUnknown $onUnknown with the option $option: the @nave order warning prints once as a warning, and the layer order case follows the option',
      async ({ onUnknown, option }) => {
        const run = await runCli(appOf(false), combo, { plugin: argumentOf(onUnknown, option) })

        expect(countIn(run.output, ORDER_WARNING)).toBe(1)
        if (option === 'error') {
          expect(run.code).not.toBe(0)
          expect(
            countIn(run.stderr, viteSomeLayersError({ entry: 'src/main.ts', page: PAGE })),
          ).toBe(1)
          expect(run.output).not.toContain(viteSomeLayers({ entry: 'src/main.ts', page: PAGE }))
        } else {
          expect(run.code, run.output).toBe(0)
          expect(countIn(run.output, viteSomeLayers({ entry: 'src/main.ts', page: PAGE }))).toBe(1)
        }
      },
    )

    it.each(pairs)(
      'AC-layer-order-strict-23: app Q, onUnknown $onUnknown with the option $option: the unknown atom does what onUnknown says, whatever the option',
      async ({ onUnknown, option }) => {
        const run = await runCli(appOf(true), combo, { plugin: argumentOf(onUnknown, option) })
        const isNamed = run.output.includes('notAnAtomAtAll')

        expect(isNamed).toBe(onUnknown !== 'ignore')
        if (onUnknown === 'error') {
          expect(run.code).not.toBe(0)
          return
        }
        expect(run.code === 0).toBe(option !== 'error')
        const warned = countIn(run.output, viteSomeLayers({ entry: 'src/main.ts', page: PAGE }))
        const failed = countIn(
          run.output,
          viteSomeLayersError({ entry: 'src/main.ts', page: PAGE }),
        )

        expect([warned, failed]).toEqual(option === 'error' ? [0, 1] : [1, 0])
      },
    )
  },
)

/**
 * Runs `work` with everything the process writes to its output streams kept.
 */
async function printedDuring(work: () => Promise<void>): Promise<string> {
  const out = process.stdout.write.bind(process.stdout)
  const err = process.stderr.write.bind(process.stderr)
  let text = ''
  const keep = ((chunk: string | Uint8Array): boolean => {
    text += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
    return true
  }) as typeof process.stdout.write
  process.stdout.write = keep
  process.stderr.write = keep
  try {
    await work()
  } finally {
    process.stdout.write = out
    process.stderr.write = err
  }
  return text
}

describe('AC-layer-order-strict-25: the Vite dev server is served the same under both values', () => {
  const FIXTURES: readonly (readonly [string, () => PageApp])[] = [
    ['AC-46 row a’s page', () => somePages.a()],
    ['the inverted page', () => bad()],
  ]

  it.each(
    FIXTURES.flatMap(([name, make]) =>
      (['warn', 'error'] as const).map((value) => ({ name, make, value })),
    ),
  )(
    'AC-layer-order-strict-25: $name, option $value: served with status 200, the server keeps running, and nothing of the check is printed',
    async ({ make, value }) => {
      const scratch = makePageApp(make())
      const { logger, warned } = warningLogger()
      let running: Awaited<ReturnType<typeof listenDev>>['server'] | undefined
      try {
        const printed = await printedDuring(async () => {
          const { server, url } = await listenDev(
            {
              ...devConfig(scratch.root, [navePlugin({ uncheckedLayerOrder: value })]),
              customLogger: logger,
            },
            VITE_APIS['newest 8.x'],
          )
          running = server
          const response = await fetch(`${url}index.html`)
          const module = await fetch(`${url}src/main.ts`)

          expect(response.status).toBe(200)
          expect(module.status).toBe(200)
          expect(server.httpServer?.listening).toBe(true)
        })

        const everything = `${printed}\n${warned.join('\n')}`

        expect(everything).not.toContain('the layer order')
        expect(everything).not.toContain('are out of Nave')
        expect(everything).not.toContain('uncheckedLayerOrder')
        expect(everything).not.toContain('Nave stopped the build')
        expect(running?.httpServer?.listening).toBe(true)
      } finally {
        if (running !== undefined) await stopDev(running)
        scratch.dispose()
      }
    },
  )
})
