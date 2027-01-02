/**
 * The line `withNave()` prints after the layer order warnings of a build: its text, a reading of
 * where a run printed it, and a list of texts with it taken out, so a row about the warnings reads
 * the warnings alone. It needs no test runner. Not a test file and registers no tests.
 */
import type { Call } from './layer-order-record.ts'

/**
 * The line, byte for byte, apart from the constant the package prints.
 */
export const WARNS_LINE =
  "withNave(): a layer order warning does not stop the build on its own. If you want the build to stop on one instead, set uncheckedLayerOrder: 'error' in withNave()."

/**
 * How every text of the layer order check opens under either value, an inversion apart. One that
 * opened otherwise would be left out of the comparison of the two values.
 */
export const LAYER_ORDER =
  /^withNave\(\): (?:with uncheckedLayerOrder|the layer order |this build's CSS )/u

/**
 * Whether a printed text is the line.
 */
export const isLine = (text: string): boolean => text === WARNS_LINE

/**
 * The calls as `console.warn` calls, for a run whose warnings alone were kept.
 */
export function warnCalls(warnings: readonly string[]): Call[] {
  return warnings.map((text) => ({ channel: 'console.warn', text }))
}

/**
 * What is wrong with where the calls hold the line, or `undefined`. A run that printed a warning of
 * the layer order check prints the line once, on `console.warn`, right after the last of them, with
 * no warning after it and no message that stops the build before it. Any other run never prints it.
 */
export function lineFault(calls: readonly Call[]): string | undefined {
  const isWarning = ({ channel, text }: Call): boolean =>
    channel === 'console.warn' && LAYER_ORDER.test(text)
  const lines = calls.flatMap(({ text }, index) => (isLine(text) ? [index] : []))
  const last = calls.findLastIndex((call) => isWarning(call))
  if (last === -1) return lines.length === 0 ? undefined : 'the line with no layer order warning'
  if (lines.length !== 1) return `the line ${lines.length} times after a layer order warning`
  const [at = -1] = lines
  const isPlaced =
    at === last + 1 &&
    calls[at]!.channel === 'console.warn' &&
    calls.slice(0, at).every(({ channel }) => channel !== 'console.error') &&
    calls.slice(at + 1).every(({ channel }) => channel !== 'console.warn')
  return isPlaced ? undefined : 'the line away from the end of the warnings'
}

/**
 * The calls without the line. Throws when a run of the real check holds it where it does not
 * belong, or does not hold it where it does, so every row that reads a run asserts it.
 */
export function withoutLine(calls: readonly Call[]): Call[] {
  const fault = lineFault(calls)
  if (fault !== undefined) {
    throw new Error(`${fault}:\n${calls.map(({ text }) => text).join('\n')}`)
  }
  return calls.filter(({ text }) => !isLine(text))
}
