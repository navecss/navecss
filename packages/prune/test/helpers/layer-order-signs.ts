/**
 * What the rows share of a build where the layer order check reads nothing from a page: a build and
 * what the check is given with it as data, the record of what the check has to print for it under
 * each value of `uncheckedLayerOrder`, and a runner that names the rows that print something else.
 * Not a test file and registers no tests.
 */
import type { HookConfig } from '../../src/hook.ts'
import type { UncheckedLayerOrder } from '../../src/layer-order.ts'
import type { NaveOptions } from '../../src/options.ts'
import type { KeyShape } from './layer-order-next.ts'
import type { Said } from './layer-order-placed.ts'
import type { Recorded } from './layer-order-record.ts'
import type { Project } from './project.ts'

import { checkBuild } from '../../src/hook.ts'
import { stopLine } from '../../src/texts.ts'
import { hookMetadata } from './build-output.ts'
import { OPTIONS, SHAPES } from './layer-order-next.ts'
import { countCompared } from './layer-order-parity.ts'
import { expectedCheck } from './layer-order-placed.ts'
import { recording, recordingChecked } from './layer-order-record.ts'

/**
 * A build and what the check says of it.
 */
export interface SignRow {
  readonly config?: HookConfig
  readonly distDir?: string
  /**
   * Whether the default prints nothing although the opt-in stops.
   */
  readonly isSilentByDefault?: boolean
  readonly make: (shape: KeyShape) => Promise<Project>
  readonly name: string
  readonly options?: NaveOptions
  /**
   * What the build prints first on `console.warn`, whatever the option, about something else.
   */
  readonly prints?: readonly string[]
  readonly says: readonly Said[]
}

export type SignRows = readonly SignRow[]

const VALUES: readonly UncheckedLayerOrder[] = ['warn', 'error']

/**
 * What a run has to print for the row under a value: the warnings on `console.warn`, then the
 * messages that stop the build on `console.error`, then the short line that counts them.
 */
export function signRecordOf(row: SignRow, value: UncheckedLayerOrder): Recorded {
  const isSilent = row.isSilentByDefault === true && value === 'warn'
  const { stops, warnings } = expectedCheck(isSilent ? [] : row.says, value)
  const message = stopLine(stops.length)
  return {
    calls: [
      ...[...(row.prints ?? []), ...warnings].map((text) => ({ channel: 'console.warn', text })),
      ...stops.map((text) => ({ channel: 'console.error', text })),
    ],
    outcome: stops.length === 0 ? { kind: 'resolved' } : { kind: 'threw', message, stack: message },
  }
}

/**
 * How a text the check printed opens, up to what it lists.
 */
function openingOf(text: string): string {
  return text
    .replace("with uncheckedLayerOrder: 'error', the build stops because ", '')
    .slice(0, 170)
}

/**
 * What `run` printed for the row's build under a value, each text by how it opens, when that is not
 * what the row says; `undefined` when it is.
 */
async function differenceOf(input: {
  readonly project: Project
  readonly row: SignRow
  readonly run: typeof checkBuild
  readonly value: UncheckedLayerOrder
}): Promise<string[] | undefined> {
  const { project, row, run, value } = input
  const { distDir, options = OPTIONS } = row
  const config = { ...row.config, uncheckedLayerOrder: value }
  const record = run === checkBuild ? recordingChecked : recording
  const recorded = await record(() => run(hookMetadata(project, distDir), options, config))
  if (JSON.stringify(recorded) === JSON.stringify(signRecordOf(row, value))) return undefined
  return recorded.calls.map(({ channel, text }) => `${channel}: ${openingOf(text)}`)
}

/**
 * The rows for which `run`, the real build check unless a scratch copy is given, prints something
 * else than they say, in either bundler's key shape: each by its name, with how each text it printed
 * opens. An empty object is every row as it says.
 */
export async function signDifferences(
  rows: SignRows,
  run: typeof checkBuild = checkBuild,
  values: readonly UncheckedLayerOrder[] = VALUES,
): Promise<Record<string, string[]>> {
  const found: Record<string, string[]> = {}
  const cases = rows.flatMap((row) => SHAPES.map((shape) => ({ row, shape })))
  for (const { row, shape } of cases) {
    const project = await row.make(shape)
    for (const value of values) {
      const difference = await differenceOf({ project, row, run, value })
      if (difference !== undefined) found[`${row.name} (${shape}, ${value})`] = difference
    }
    project.remove()
  }
  if (values.length > 1) countCompared(cases.length)
  return found
}
