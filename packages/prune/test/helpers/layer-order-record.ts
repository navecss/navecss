/**
 * What a run of the build check printed, on every channel it could print on, in order, and how it
 * ended. The line that follows the layer order warnings is taken out, so a row about the warnings
 * reads the warnings alone, unless the whole run is asked for. It needs no test runner, so the
 * script that records the base's own output uses it too. Not a test file and registers no tests.
 */
import { isLine, withoutLine } from './layer-order-line.ts'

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
const STREAMS = ['stdout', 'stderr'] as const

/**
 * Puts `stand` in the place of a method and returns what puts the method back.
 */
function replaced(
  owner: object,
  method: string,
  stand: (...args: readonly unknown[]) => unknown,
): () => void {
  const own: unknown = Reflect.get(owner, method)
  Reflect.set(owner, method, stand)
  return () => {
    Reflect.set(owner, method, own)
  }
}

/**
 * Runs `task` with every console method and both process streams recording into one ordered list,
 * and puts them back whatever the task does. What it returns is all the task printed.
 */
export async function recordingAll(task: () => Promise<void> | void): Promise<Recorded> {
  const calls: Call[] = []
  const restores = [
    ...CONSOLE_CHANNELS.map((name) =>
      replaced(console, name, (...args) => {
        calls.push({ channel: `console.${name}`, text: args.map(String).join(' ') })
      }),
    ),
    ...STREAMS.map((name) =>
      replaced(process[name], 'write', (chunk) => {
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
    for (const restore of restores) restore()
  }
  return { calls, outcome }
}

/**
 * What `recordingAll` returns, without the line that follows the layer order warnings.
 */
export async function recording(task: () => Promise<void> | void): Promise<Recorded> {
  const { calls, outcome } = await recordingAll(task)
  return { calls: calls.filter(({ text }) => !isLine(text)), outcome }
}

/**
 * What `recording` returns, for a run of the package's own check: it throws when the line is not
 * where the warnings of the run ask for it.
 */
export async function recordingChecked(task: () => Promise<void> | void): Promise<Recorded> {
  const { calls, outcome } = await recordingAll(task)
  return { calls: withoutLine(calls), outcome }
}
