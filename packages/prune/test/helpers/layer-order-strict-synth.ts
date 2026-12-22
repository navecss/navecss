/* eslint-disable max-lines, max-lines-per-function, max-params, unicorn/consistent-boolean-name, unicorn/no-array-callback-reference, unicorn/no-unreadable-for-of-expression -- table-driven and mutant checks that read better whole */
/**
 * What the opt-in `uncheckedLayerOrder: 'error'` rows on synthetic builds share: a recorder that
 * keeps every channel the check could print on, in order, the rows of the whole-reading table as
 * data, and the runner that drives the build check on a synthetic build. Not a test file and
 * registers no tests.
 */
import { expect, vi } from 'vitest'

import type { HookConfig } from '../../src/hook.ts'
import type { NaveOptions } from '../../src/options.ts'
import type { BuildSpec, KeyShape, RouteSpec } from './layer-order-next.ts'
import type { Project } from './project.ts'

import { checkBuild } from '../../src/hook.ts'
import {
  nextExternalImportStop,
  nextMissingFileStop,
  nextOtherEntryStop,
  nextSomeLayersStop,
} from '../../src/layer-order-stops.ts'
import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
} from '../../src/layer-order-texts.ts'
import { stopLine } from '../../src/texts.ts'
import { hookMetadata } from './build-output.ts'
import {
  BOUNDARY_FILE,
  CONSUMER_FILE,
  deleteSheet,
  FIRST_FILE,
  FONTS_URL,
  goodRoute,
  LATE_FILE,
  LAYERS_FILE,
  nextBuild,
  OPTIONS,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  TOKENS_FILE,
  withEntry,
} from './layer-order-next.ts'

export const STRICT: HookConfig = { uncheckedLayerOrder: 'error' }
export const DEFAULT_WRITTEN: HookConfig = { uncheckedLayerOrder: 'warn' }

/**
 * The three ways of leaving the option at its default, as the build check is given them.
 */
export const DEFAULT_SHAPES: readonly (readonly [string, HookConfig])[] = [
  ['absent', {}],
  // A JavaScript config can write the key with no value; the type does not allow it.
  ['absent key', { uncheckedLayerOrder: undefined } as unknown as HookConfig],
  ['written default', DEFAULT_WRITTEN],
]

export const EXTERNAL_FILE = 'static/chunks/external.css'
export const GOOD_FIRST_FILE = 'static/chunks/good-first.css'
export const GOOD_FIRST_TEXT =
  '@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;\n'
const EXTERNAL_TEXT = `@import url('${FONTS_URL}');\n@layer overrides {\n  .x {\n    color: red;\n  }\n}\n`
export const PLAIN_EXTERNAL_TEXT = `@import url('${FONTS_URL}');\n.m {\n  color: red;\n}\n`

/**
 * One call the check made to a channel it could print on.
 */
export interface Call {
  readonly channel: string
  readonly text: string
}

/**
 * What a run printed, in order, and how it ended.
 */
export interface Recorded {
  readonly calls: readonly Call[]
  readonly outcome:
    | { readonly kind: 'resolved' }
    | { readonly kind: 'threw'; readonly message: string; readonly stack: string }
}

const CONSOLE_CHANNELS = ['log', 'info', 'debug', 'warn', 'error'] as const

/**
 * Runs `task` with every console method and both process streams recording into one ordered list,
 * and puts them back whatever the task does.
 */
export async function recording(task: () => Promise<void> | void): Promise<Recorded> {
  const calls: Call[] = []
  const spies = [
    ...CONSOLE_CHANNELS.map((name) =>
      vi.spyOn(console, name).mockImplementation((...args: unknown[]) => {
        calls.push({ channel: `console.${name}`, text: args.map(String).join(' ') })
      }),
    ),
    ...(['stdout', 'stderr'] as const).map((name) =>
      vi.spyOn(process[name], 'write').mockImplementation((chunk: unknown) => {
        calls.push({ channel: `process.${name}.write`, text: String(chunk) })
        return true
      }),
    ),
  ]
  let outcome: Recorded['outcome'] = { kind: 'resolved' }
  try {
    await task()
  } catch (error_) {
    const error = error_ as Error
    outcome = { kind: 'threw', message: error.message, stack: error.stack ?? '' }
  } finally {
    for (const spy of spies) spy.mockRestore()
  }
  return { calls, outcome }
}

/**
 * The texts the run printed on one channel, in order.
 */
export function on(recorded: Recorded, channel: string): string[] {
  return recorded.calls.filter((call) => call.channel === channel).map((call) => call.text)
}

export const errorsOf = (recorded: Recorded): string[] => on(recorded, 'console.error')
export const warningsOf = (recorded: Recorded): string[] => on(recorded, 'console.warn')

/**
 * The record of a run with nothing printed that resolved.
 */
export const EMPTY: Recorded = { calls: [], outcome: { kind: 'resolved' } }

/**
 * Runs the build check (the real one unless `run` is given) on the project and records it.
 */
export async function runRecorded(
  project: Project,
  config: HookConfig = {},
  run: typeof checkBuild = checkBuild,
  options: NaveOptions = OPTIONS,
  distDir = '.next',
): Promise<Recorded> {
  return await recording(() => run(hookMetadata(project, distDir), options, config))
}

/**
 * The record of a run that stops the build with exactly these messages and a stop line of `count`:
 * the messages on `console.error` in order, nothing else printed, the short line thrown.
 */
export function stoppedWith(messages: readonly string[], count = messages.length): Recorded {
  return {
    calls: messages.map((text) => ({ channel: 'console.error', text })),
    outcome: { kind: 'threw', message: stopLine(count), stack: stopLine(count) },
  }
}

/**
 * The record of a run that goes on and prints exactly these warnings.
 */
export function warnedWith(warnings: readonly string[]): Recorded {
  return {
    calls: warnings.map((text) => ({ channel: 'console.warn', text })),
    outcome: { kind: 'resolved' },
  }
}

export const DIST = '.next'

/**
 * A route of row b's shape: the file Next.js lists first, then an inversion.
 */
export const LOST = (dir: string): RouteSpec =>
  routeListing(dir, [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE])

/**
 * The inversion text the whole-reading table's row a names for a route.
 */
export function inversionOf(route: string, stylesheet = OVERRIDES_FILE): string {
  return nextInversion({
    route,
    stylesheet,
    layer: 'overrides',
    layout: 'app/layout',
    conditions: [],
  })
}

/**
 * One row of the whole-reading table: the build it doctors, and what the check prints for it under
 * the default and under the opt-in.
 */
export interface Row {
  readonly id: string
  readonly routes: readonly RouteSpec[]
  readonly sheets?: BuildSpec['sheets']
  readonly prepare?: (project: Project) => void
  /**
   * What the default prints on `console.warn`, in order.
   */
  readonly warns: readonly string[]
  /**
   * What the default and the opt-in print on `console.error`, in order, as inversions.
   */
  readonly inversions: readonly string[]
  /**
   * What the opt-in prints on `console.error` after the inversions.
   */
  readonly stops: readonly string[]
  /**
   * Whether the order of `stops` is the check's own and not a fact worth pinning.
   */
  readonly isUnordered?: boolean
}

const good = (): RouteSpec => goodRoute('ok')
const dropFirst = (project: Project): void => deleteSheet(project, FIRST_FILE)
const SHOP_MISSING = `/shop (${FIRST_FILE})`
// The check lists routes in the path order of their manifest files.
const THREE = ['one', 'three', 'two'].map((dir) => `/${dir} (${FIRST_FILE})`)

/**
 * The rows of the whole-reading table a to m, with m2 and m3, as the opt-in sees them. Every row
 * has one good route beside the doctored ones.
 */
export function rows(): Row[] {
  const table: Row[] = [
    {
      id: 'a',
      routes: [good(), routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])],
      warns: [],
      inversions: [inversionOf('/shop')],
      stops: [],
    },
    {
      id: 'b',
      routes: [good(), routeListing('shop', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE])],
      prepare: dropFirst,
      warns: [nextMissingFile([SHOP_MISSING], DIST)],
      inversions: [],
      stops: [nextMissingFileStop([SHOP_MISSING], DIST)],
    },
    {
      id: 'c',
      routes: [good(), routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE, LATE_FILE])],
      prepare: (project) => deleteSheet(project, LATE_FILE),
      warns: [],
      inversions: [inversionOf('/shop')],
      stops: [],
    },
    {
      id: 'e',
      routes: [good(), routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE])],
      warns: [nextSomeLayers(['/shop'])],
      inversions: [],
      stops: [nextSomeLayersStop(['/shop'])],
    },
    {
      id: 'f',
      routes: [good(), routeListing('shop', [PLAIN_FILE])],
      warns: [],
      inversions: [],
      stops: [],
    },
    {
      id: 'f2',
      routes: [
        good(),
        ['loading', 'error', 'template', 'not-found', '@modal/page'].reduce(
          (route, name) => withEntry(route, name, []),
          routeListing('shop', []),
        ),
      ],
      warns: [],
      inversions: [],
      stops: [],
    },
    {
      id: 'g',
      routes: [good(), routeListing('shop', [GOOD_FIRST_FILE, PLAIN_FILE])],
      prepare: (project) => deleteSheet(project, GOOD_FIRST_FILE),
      warns: [nextMissingFile([`/shop (${GOOD_FIRST_FILE})`], DIST)],
      inversions: [],
      stops: [nextMissingFileStop([`/shop (${GOOD_FIRST_FILE})`], DIST)],
    },
    {
      id: 'h',
      routes: [good(), routeListing('shop', [GOOD_FIRST_FILE, PLAIN_FILE])],
      warns: [],
      inversions: [],
      stops: [],
    },
    {
      id: 'i',
      routes: [good(), ...['one', 'two', 'three'].map(LOST)],
      prepare: dropFirst,
      warns: [nextMissingFile(THREE, DIST)],
      inversions: [],
      stops: [nextMissingFileStop(THREE, DIST)],
    },
    {
      id: 'j',
      routes: [
        good(),
        LOST('lost'),
        LOST('gone'),
        routeListing('some', [OVERRIDES_FILE, CONSUMER_FILE]),
      ],
      prepare: dropFirst,
      isUnordered: true,
      warns: [
        nextSomeLayers(['/some']),
        nextMissingFile([`/gone (${FIRST_FILE})`, `/lost (${FIRST_FILE})`], DIST),
      ],
      inversions: [],
      stops: [
        nextSomeLayersStop(['/some']),
        nextMissingFileStop([`/gone (${FIRST_FILE})`, `/lost (${FIRST_FILE})`], DIST),
      ],
    },
    {
      id: 'k',
      routes: [good(), routeListing('shop', [TOKENS_FILE])],
      warns: [],
      inversions: [],
      stops: [],
    },
    {
      id: 'l',
      routes: [good(), routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE])],
      sheets: { [EXTERNAL_FILE]: EXTERNAL_TEXT },
      warns: [nextExternalImport([`/shop (${FONTS_URL})`])],
      inversions: [],
      stops: [nextExternalImportStop([`/shop (${FONTS_URL})`])],
    },
    {
      id: 'm',
      routes: [good(), routeListing('shop', [EXTERNAL_FILE])],
      sheets: { [EXTERNAL_FILE]: PLAIN_EXTERNAL_TEXT },
      warns: [nextExternalImport([`/shop (${FONTS_URL})`])],
      inversions: [],
      stops: [nextExternalImportStop([`/shop (${FONTS_URL})`])],
    },
    {
      id: 'm2',
      routes: [good(), routeListing('shop', [FIRST_FILE])],
      prepare: dropFirst,
      warns: [nextMissingFile([SHOP_MISSING], DIST)],
      inversions: [],
      stops: [nextMissingFileStop([SHOP_MISSING], DIST)],
    },
    {
      id: 'm3 missing',
      routes: [good(), routeListing('shop', [PLAIN_FILE, FIRST_FILE])],
      prepare: dropFirst,
      warns: [nextMissingFile([SHOP_MISSING], DIST)],
      inversions: [],
      stops: [nextMissingFileStop([SHOP_MISSING], DIST)],
    },
    {
      id: 'm3 external',
      routes: [good(), routeListing('shop', [PLAIN_FILE, EXTERNAL_FILE])],
      sheets: { [EXTERNAL_FILE]: PLAIN_EXTERNAL_TEXT },
      warns: [nextExternalImport([`/shop (${FONTS_URL})`])],
      inversions: [],
      stops: [nextExternalImportStop([`/shop (${FONTS_URL})`])],
    },
  ]
  const kinds = [
    ['template', 'template'],
    ['loading', 'loading'],
    ['error', 'error'],
    ['not-found', 'not-found'],
    ['a parallel-route slot', '@modal/page'],
  ] as const
  for (const [kind, name] of kinds) {
    const label = `/shop (app/shop/${name})`
    table.push({
      id: `d ${kind}`,
      routes: [
        good(),
        withEntry(routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]), name, [BOUNDARY_FILE]),
      ],
      warns: [nextOtherEntry([label])],
      inversions: [],
      stops: [nextOtherEntryStop([label])],
    })
  }
  return table
}

/**
 * The row of that id.
 */
export function rowOf(id: string): Row {
  return rows().find((row) => row.id === id)!
}

/**
 * Builds the row on a shape and returns the project.
 */
export async function buildRow(row: Row, shape: KeyShape): Promise<Project> {
  const project = await nextBuild({
    shape,
    routes: row.routes,
    sheets: { [GOOD_FIRST_FILE]: GOOD_FIRST_TEXT, ...row.sheets },
  })
  row.prepare?.(project)
  return project
}

/**
 * What the opt-in must print for the row, as a record.
 */
export function strictRecordOf(row: Row): Recorded {
  const messages = [...row.inversions, ...row.stops]
  if (messages.length === 0) return EMPTY
  return stoppedWith(messages)
}

/**
 * What the default must print for the row, as a record.
 */
export function defaultRecordOf(row: Row): Recorded {
  if (row.inversions.length > 0) return stoppedWith(row.inversions)
  return row.warns.length === 0 ? EMPTY : warnedWith(row.warns)
}

/**
 * Whether two lists hold the same texts, whatever their order.
 */
export function sameTexts(actual: readonly string[], expected: readonly string[]): boolean {
  return (
    actual.length === expected.length &&
    expected.every((text) => actual.includes(text)) &&
    actual.every((text) => expected.includes(text))
  )
}

/**
 * Expects the run to have printed what `expected` says: the same calls in the same order, or, for
 * an unordered row, the same texts on each channel and the same outcome.
 */
export function expectRecord(actual: Recorded, expected: Recorded, isUnordered = false): void {
  if (!isUnordered) {
    expect(actual).toEqual(expected)
    return
  }
  expect(actual.outcome).toEqual(expected.outcome)
  for (const channel of new Set([...actual.calls, ...expected.calls].map((call) => call.channel))) {
    const found = on(actual, channel)
    const wanted = on(expected, channel)
    expect(found, channel).toHaveLength(wanted.length)
    expect(sameTexts(found, wanted), `${channel}: ${found.join(' | ')}`).toBe(true)
  }
}
