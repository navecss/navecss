/**
 * What the real-build rows of `uncheckedLayerOrder` share: the shapes of the option in a
 * `next.config`, a build that keeps stdout and stderr apart, the lines of a build's output that
 * hold a layer order text, and the apps those rows build. Not a test file and registers no tests.
 * It reaches no browser, so the rows of `test/build` may import it.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { isLine, LAYER_ORDER, lineFault, warnCalls } from './layer-order-line.ts'
import { nextCommand, nextEnvironment } from './next-process.ts'

export type Shape = 'absent' | 'default' | 'opt-in'

const OPTION: Record<Exclude<Shape, 'absent'>, string> = {
  default: "{ uncheckedLayerOrder: 'warn' }",
  'opt-in': "{ uncheckedLayerOrder: 'error' }",
}

/**
 * A `next.config.mjs` that wraps `inner` (the config's source text) with `withNave()` and the
 * option in the given shape.
 */
export function configOf(shape: Shape, inner = '{}'): string {
  const second = shape === 'absent' ? '' : `, ${OPTION[shape]}`
  return `import { withNave } from '@navecss/prune'\n\nexport default withNave(${inner}${second})\n`
}

export const INLINE_CSS = '{ experimental: { inlineCss: true } }'

/**
 * How a build or a server ended, with the two streams kept apart.
 */
export interface Split {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
  readonly stderr: string
  readonly stdout: string
}

/**
 * Removes the colour codes of a terminal.
 */
export function plain(text: string): string {
  // eslint-disable-next-line no-control-regex -- the escape character is what a colour code starts with
  return text.replaceAll(/\u{1B}\[[\d;]*m/gu, '')
}

/**
 * Runs `next` with `args` in the app's directory to its exit, keeping stdout and stderr apart.
 */
export function runSplit(app: NextApp, args: readonly string[]): Promise<Split> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, nextCommand(args, app.nextRoot), {
      cwd: app.dir,
      env: nextEnvironment(),
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.once('error', reject)
    child.once('close', (code, signal) =>
      resolve({ code, signal, stderr: plain(stderr), stdout: plain(stdout) }),
    )
  })
}

/**
 * `next build` on the cell's bundler.
 */
export function buildSplit(app: NextApp, cell: Cell): Promise<Split> {
  return runSplit(app, ['build', ...cell.flags])
}

/**
 * The line that ends a build the check stopped, with its count.
 */
export const STOP_LINE = /Nave stopped the build: (\d+) problems?, listed above\./u

const ORDER_LINE =
  /withNave\(\): (?:the layer|this build's CSS holds Nave's atoms|with uncheckedLayerOrder)/u

/**
 * The lines of one stream that hold a layer order text or the stop line, in order.
 */
export function orderLines(stream: string): string[] {
  return stream.split('\n').filter((line) => ORDER_LINE.test(line) || STOP_LINE.test(line))
}

/**
 * The lines of one stream that hold a layer order text, without the stop line.
 */
export function textLines(stream: string): string[] {
  return orderLines(stream).filter((line) => !STOP_LINE.test(line))
}

/**
 * How many lines of `stream` hold `text`.
 */
export function linesHolding(stream: string, text: string): number {
  return stream.split('\n').filter((line) => line.includes(text)).length
}

/**
 * What is wrong with where a build under the default printed the line that follows the layer order
 * warnings, or `undefined`: with a warning, once in the whole output, on stderr, right after the
 * last of them; with none, nowhere.
 */
export function lineFaultOf(run: Split): string | undefined {
  if (run.stdout.split('\n').some((text) => isLine(text))) return 'the line on stdout'
  const printed = run.stderr.split('\n').filter((text) => LAYER_ORDER.test(text) || isLine(text))
  return lineFault(warnCalls(printed))
}

/**
 * The count the stop line gives, or `undefined` when the stream has no stop line.
 */
export function stopCount(stream: string): number | undefined {
  const count = STOP_LINE.exec(stream)?.[1]
  return count === undefined ? undefined : Number(count)
}

/**
 * Both streams, for a failure message.
 */
export function both(run: Split): string {
  return `exit ${run.code}${run.signal === null ? '' : ` (${run.signal})`}\n--- stdout\n${run.stdout}\n--- stderr\n${run.stderr}`
}

/**
 * The Next.js version the app runs on.
 */
export function versionOf(app: NextApp): string {
  const text = readFileSync(path.join(app.nextRoot, 'package.json'), 'utf8')
  return (JSON.parse(text) as { version: string }).version
}

/**
 * Whether the build ran past loading its config: Next.js says so before it compiles anything.
 */
export function isCompiling(run: Split): boolean {
  return /Creating an optimized production build|Compiled successfully|Compiling/u.test(
    `${run.stdout}\n${run.stderr}`,
  )
}
