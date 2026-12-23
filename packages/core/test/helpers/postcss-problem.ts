/**
 * Running the PostCSS plugin over a stylesheet and reading back what it says: the thrown report,
 * the warnings it raises and the lines it prints under Turbopack.
 */
import postcss, { type AcceptedPlugin, type CssSyntaxError, type Root } from 'postcss'
import { expect, vi } from 'vitest'

import type { NavePluginOptions } from '../../src/postcss.ts'

import { MappingsBuilder } from '../../src/directive/source-map.ts'
import { navePlugin } from '../../src/postcss.ts'

export interface RunOptions {
  readonly before?: readonly AcceptedPlugin[]
  readonly from?: string
  /**
  More `map` options, beside `prev`.
   */
  readonly map?: object
  readonly options?: NavePluginOptions
  readonly prev?: object | string
}

/**
 * The result of running the plugin, behind any plugins `run` puts ahead of it, over `css`.
 */
export function processed(
  css: string | Root,
  run: RunOptions = {},
): ReturnType<postcss.Processor['process']> {
  const { before = [], from = '/proj/compiled.css', map, options, prev } = run
  return postcss([...before, navePlugin(options)]).process(css, {
    from,
    ...(prev && { map: { inline: false, prev, ...map } }),
  })
}

/**
 * `text` with its `Available:` line shortened to its prefix.
 */
export function linesOf(text: string): string[] {
  return text.split('\n').map((line) => (line.startsWith('Available: ') ? 'Available:' : line))
}

/**
 * The error `css` fails with.
 */
export async function failure(css: string | Root, run: RunOptions = {}): Promise<CssSyntaxError> {
  try {
    await processed(css, run)
  } catch (error) {
    return error as CssSyntaxError
  }
  throw new Error('the stylesheet was expected to fail')
}

/**
 * What the plugin prints to the terminal for `css` under Turbopack with `onUnknown: 'warn'`.
 */
export async function printed(css: string | Root, run: RunOptions = {}): Promise<string[]> {
  vi.stubEnv('TURBOPACK', '1')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {
    // Kept out of the test run's own output.
  })
  const result = await processed(css, { ...run, options: { onUnknown: 'warn' } })
  expect(result.warnings()).toEqual([])
  return warn.mock.calls.map(([text]) => String(text))
}

/**
 * How PostCSS frames each warning it was given for `css` with `onUnknown: 'warn'`.
 */
export async function raised(css: string | Root, run: RunOptions = {}): Promise<string[]> {
  const result = await processed(css, { ...run, options: { onUnknown: 'warn' } })
  return result.warnings().map(String)
}

export const ONE_PROBLEM = '.x {\n  @nave flx;\n}'

/**
 * A previous map with one segment, at the name in `ONE_PROBLEM` (or after `ahead`), into `sourceIndex`.
 */
export function mapInto(
  sources: readonly unknown[],
  sourceIndex: number,
  extra: object = {},
  ahead = '.x {\n  @nave ',
): object {
  const builder = new MappingsBuilder()
  builder.advance(ahead)
  builder.mark({ line: 7, column: 2, sourceIndex })
  return { version: 3, sources, names: [], mappings: builder.toMappings(), ...extra }
}

/**
 * `map` as the comment that hands it over inline.
 */
export function inlineMap(map: object): string {
  const json = Buffer.from(JSON.stringify(map)).toString('base64')
  return `\n/*# sourceMappingURL=data:application/json;base64,${json} */`
}

export const FLX = '@nave: unknown atom "flx". Did you mean "flex"?'
export const NOTE =
  '(position in /proj/compiled.css as processed; the source map names no file for it)'
// eslint-disable-next-line unicorn/no-null -- the source map format writes an unnamed source as null
export const UNNAMED = null

/**
 * `a.css` with the rules of `b.css` inlined after its own, each file read with its own Input, as
 * `postcss-import` does it.
 */
export function inlined(a: string, b: string, entry = '/proj/a.css'): Root {
  const root = postcss.parse(a, { from: entry })
  root.append(postcss.parse(b, { from: '/proj/b.css' }).nodes)
  return root
}
